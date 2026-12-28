from datetime import datetime
from collections.abc import Iterable

from sqlalchemy import delete, func, insert, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import LayoutAnnotation, Layout, LayoutNodePosition, Node
from app.schemas.layout import LayoutCreate, LayoutDetail, LayoutRead, LayoutUpdate, Position, PositionSnapshot, WorkspaceSnapshot
from app.services.entitlements import check_annotation_growth, check_layout_creation, lock_owner


class LayoutError(Exception):
    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail
        super().__init__(detail)


async def get_layout(session: AsyncSession, user_id: int, layout_id: int) -> Layout:
    layout = (await session.execute(select(Layout).where(
        Layout.user_id == user_id, Layout.id == layout_id,
    ))).scalar_one_or_none()
    if layout is None:
        raise LayoutError(404, "Layout not found")
    return layout


async def list_layouts(session: AsyncSession, user_id: int) -> list[Layout]:
    return list((await session.execute(select(Layout).where(
        Layout.user_id == user_id,
    ).order_by(Layout.id))).scalars())


async def layout_detail(session: AsyncSession, user_id: int, layout_id: int) -> LayoutDetail:
    layout = await get_layout(session, user_id, layout_id)
    positions = (await session.execute(select(LayoutNodePosition).where(
        LayoutNodePosition.user_id == user_id,
        LayoutNodePosition.layout_id == layout_id,
    ).order_by(LayoutNodePosition.node_id))).scalars()
    annotations = (await session.execute(select(LayoutAnnotation).where(
        LayoutAnnotation.user_id == user_id, LayoutAnnotation.layout_id == layout_id,
    ).order_by(LayoutAnnotation.order_index))).scalars()
    return build_layout_detail(layout, positions, annotations)


def build_layout_detail(
    layout: Layout,
    positions: Iterable[LayoutNodePosition],
    annotations: Iterable[LayoutAnnotation],
) -> LayoutDetail:
    return LayoutDetail(
        **LayoutRead.model_validate(layout).model_dump(),
        positions=[Position.model_validate(position) for position in positions],
        annotations=[dict(id=row.annotation_id, **{
            key: getattr(row, key) for key in (
                ("kind", "x", "y", "color", "width", "height", "fill", "border", "name", "description")
                if row.kind in ("rectangle", "ellipse") else ("kind", "x", "y", "color", "text", "size")
            )
        }) for row in annotations],
    )


async def validate_snapshot(session: AsyncSession, user_id: int, data: PositionSnapshot) -> None:
    # Lock existing graph nodes against deletion until this save commits.
    node_ids = set((await session.execute(select(Node.id).where(
        Node.user_id == user_id,
    ).with_for_update(read=True))).scalars())
    if node_ids != {position.node_id for position in data.positions}:
        raise LayoutError(409, "Snapshot must contain every current graph node exactly once")


async def write_positions(session: AsyncSession, user_id: int, layout_id: int, data: PositionSnapshot) -> None:
    await session.execute(delete(LayoutNodePosition).where(
        LayoutNodePosition.user_id == user_id,
        LayoutNodePosition.layout_id == layout_id,
    ))
    if data.positions:
        await session.execute(insert(LayoutNodePosition), [
            dict(user_id=user_id, layout_id=layout_id, **position.model_dump())
            for position in data.positions
        ])


async def write_annotations(session: AsyncSession, user_id: int, layout_id: int, data: WorkspaceSnapshot) -> None:
    await session.execute(delete(LayoutAnnotation).where(
        LayoutAnnotation.user_id == user_id, LayoutAnnotation.layout_id == layout_id,
    ))
    # Individual inserts preserve nullable columns across mixed annotation kinds.
    for index, annotation in enumerate(data.annotations):
        values = annotation.model_dump()
        values["annotation_id"] = values.pop("id")
        await session.execute(insert(LayoutAnnotation).values(
            user_id=user_id, layout_id=layout_id, order_index=index, **values,
        ))


async def make_default(session: AsyncSession, user_id: int, layout: Layout) -> None:
    # Flush the previous default removal before assigning the new default.
    await session.execute(update(Layout).where(
        Layout.user_id == user_id, Layout.is_default.is_(True), Layout.id != layout.id,
    ).values(is_default=False, updated_at=func.clock_timestamp()))
    layout.is_default = True


async def create_layout(session: AsyncSession, user_id: int, data: LayoutCreate) -> LayoutDetail:
    await lock_owner(session, user_id)
    await check_layout_creation(session, user_id, len(data.annotations))
    await validate_snapshot(session, user_id, data)
    existing = await list_layouts(session, user_id)
    # Insert without default first, then transfer default status if requested.
    if data.is_initial and (existing or data.name != "Main"):
        raise LayoutError(409, "Initial layout must be the first layout and named Main")
    layout = Layout(user_id=user_id, name=data.name, is_initial=data.is_initial, is_default=False)
    session.add(layout)
    await session.flush()
    if not existing or data.is_default:
        await make_default(session, user_id, layout)
    await write_positions(session, user_id, layout.id, data)
    await write_annotations(session, user_id, layout.id, data)
    await session.flush()
    # Materialize the accepted snapshot before commit: subsequent reads must not
    # turn an already-committed write into an apparent failed request.
    await session.refresh(layout)
    result = await layout_detail(session, user_id, layout.id)
    await session.commit()
    return result


async def checked_layout(
    session: AsyncSession, user_id: int, layout_id: int, expected: datetime | None,
) -> Layout:
    # The caller holds the same owner lock through commit. Older API clients
    # omit the header. The map supplies it on every existing-layout mutation.
    layout = await get_layout(session, user_id, layout_id)
    if expected is not None and layout.updated_at != expected:
        raise LayoutError(412, "This layout changed in another tab.")
    return layout


async def replace_positions(session: AsyncSession, user_id: int, layout_id: int, data: PositionSnapshot,
    expected: datetime | None = None,
) -> LayoutDetail:
    await lock_owner(session, user_id)
    layout = await checked_layout(session, user_id, layout_id, expected)
    await validate_snapshot(session, user_id, data)
    await write_positions(session, user_id, layout_id, data)
    layout.updated_at = func.clock_timestamp()
    await session.flush()
    await session.refresh(layout)
    result = await layout_detail(session, user_id, layout_id)
    await session.commit()
    return result


async def replace_workspace(session: AsyncSession, user_id: int, layout_id: int, data: WorkspaceSnapshot,
    expected: datetime | None = None,
) -> LayoutDetail:
    await lock_owner(session, user_id)
    layout = await checked_layout(session, user_id, layout_id, expected)
    await check_annotation_growth(session, user_id, len(data.annotations), layout_id)
    await validate_snapshot(session, user_id, data)
    await write_positions(session, user_id, layout_id, data)
    await write_annotations(session, user_id, layout_id, data)
    layout.updated_at = func.clock_timestamp()
    await session.flush()
    await session.refresh(layout)
    result = await layout_detail(session, user_id, layout_id)
    await session.commit()
    return result


async def update_layout(session: AsyncSession, user_id: int, layout_id: int, data: LayoutUpdate,
    expected: datetime | None = None,
) -> LayoutRead:
    await lock_owner(session, user_id)
    layout = await checked_layout(session, user_id, layout_id, expected)
    if data.name is not None:
        if layout.name != data.name:
            layout.is_initial = False
        layout.name = data.name
    if data.is_default is True:
        await make_default(session, user_id, layout)
    layout.updated_at = func.clock_timestamp()
    await session.flush()
    await session.refresh(layout)
    result = LayoutRead.model_validate(layout)
    await session.commit()
    return result


async def delete_layout(session: AsyncSession, user_id: int, layout_id: int,
    expected: datetime | None = None,
) -> None:
    await lock_owner(session, user_id)
    layout = await checked_layout(session, user_id, layout_id, expected)
    if layout.is_default:
        raise LayoutError(409, "Default layout cannot be deleted; set another default first")
    if len(await list_layouts(session, user_id)) == 1:
        raise LayoutError(409, "The only layout cannot be deleted")
    await session.delete(layout)
    await session.commit()
