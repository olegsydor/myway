from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.layout import Layout
from app.models.layout_node_position import LayoutNodePosition
from app.models.node import Node
from app.schemas.node import PlacementHint
from app.services.entitlements import check_node_growth


async def create_node(
    session: AsyncSession,
    *,
    user_id: int,
    node_type_id: int,
    display_name: str,
    description: str | None = None,
    properties: dict | None = None,
    placement: PlacementHint | None = None,
) -> Node:
    await check_node_growth(session, user_id)
    node = Node(
        user_id=user_id,
        node_type_id=node_type_id,
        display_name=display_name,
        description=description,
        properties=properties or {},
    )

    session.add(node)
    await session.flush()
    # check_node_growth holds the owner lock shared with workspace writes.
    position = LayoutNodePosition
    bounds = await session.execute(
        select(Layout.id, func.max(position.x), func.min(position.y))
        .outerjoin(position, (position.layout_id == Layout.id) & (position.user_id == user_id))
        .where(Layout.user_id == user_id)
        .group_by(Layout.id)
    )
    for layout_id, right, top in bounds:
        if placement and placement.layout_id == layout_id:
            right = placement.rightmost_x if right is None else max(right, placement.rightmost_x)
        # Stored XY is relative to the 140 x 59 anchor. Allow 229 for a full card + gap.
        session.add(position(user_id=user_id, layout_id=layout_id, node_id=node.id,
                             x=-70 if right is None else right + 300,
                             y=-29.5 if top is None else top))
    await session.commit()
    await session.refresh(node)

    return node


async def get_node_by_id(
    session: AsyncSession,
    *,
    user_id: int,
    node_id: int,
) -> Node | None:
    result = await session.execute(
        select(Node).where(
            Node.id == node_id,
            Node.user_id == user_id,
        )
    )

    return result.scalar_one_or_none()


async def update_node(
    session: AsyncSession,
    *,
    node: Node,
    data: dict,
) -> Node:
    for field, value in data.items():
        setattr(node, field, value)

    await session.commit()
    await session.refresh(node)

    return node


async def get_nodes(
    session: AsyncSession,
    *,
    user_id: int,
) -> list[Node]:
    result = await session.execute(
        select(Node)
        .where(Node.user_id == user_id)
        .order_by(Node.id)
    )

    return list(result.scalars().all())

async def delete_node(
    session: AsyncSession,
    *,
    node: Node,
) -> None:
    await session.delete(node)
    await session.commit()
