"""CP4: exercise the real routers, migrations and two sessions on disposable PostgreSQL."""
import asyncio
import json

import pytest
from sqlalchemy import text

from tests.test_auth_lifecycle import real_clients, signup
from tests.test_standard_graph_types import support_current_auth, upgrade_dictionary_fixture
from tests.test_standard_graph_types import HEAD as BEFORE_CP4, migrated_database, migrate, export_snapshot, create_graph


@pytest.mark.asyncio
async def test_vocabulary_is_additive_even_on_populated_database(monkeypatch):
    async with migrated_database(BEFORE_CP4) as engine:
        async with engine.begin() as db:
            await db.execute(text("INSERT INTO node_types(code,name) VALUES ('pet','Pet')"))
            await db.execute(text("INSERT INTO edge_types(id,code,name) VALUES (12,'met','Met')"))
        async with real_clients(engine, monkeypatch) as (client, _, _, delivered):
            await signup(client, 'vocabulary@example.com', delivered)

            async def dictionary():
                return [{r['code']: r['id'] for r in (await client.get(path)).json()}
                        for path in ('/node-types', '/edge-types')]

            nodes, edges = await dictionary()
            await create_graph(client, nodes['pet'], edges['met'])
            graph = (await client.get('/graph')).json()
            await upgrade_dictionary_fixture(engine)
            current = await dictionary()
            assert nodes.items() <= current[0].items()
            for code in ("met", "family", "located_in"):
                assert edges[code] == current[1][code]
            assert len(current[0]) == 9 and len(current[1]) == 15
            edge = graph['edges'][0]
            assert (await client.patch(f"/edges/{edge['id']}", json={
                'edge_type_id': current[1]['connected_to']})).status_code == 200
            saved = (await client.get('/graph')).json()
            migrate(engine, 'downgrade', BEFORE_CP4)
            await support_current_auth(engine)
            assert (await client.get('/graph')).json() == saved
            await upgrade_dictionary_fixture(engine)
            assert await dictionary() == current


@pytest.mark.asyncio
async def test_details_portability_placement_and_ownership(monkeypatch):
    values = dict(off=False, nil=None, count=42, text='42', flag='false',
                  cities=['Київ', 'Львів'], nested={'ключ': [None, False, 42]})

    def exact(actual, expected):
        assert json.dumps(actual, sort_keys=True) == json.dumps(expected, sort_keys=True)

    async with migrated_database('head') as engine:
        async with real_clients(engine, monkeypatch) as (a, b, _, delivered):
            await signup(a, 'author@example.com', delivered)
            await signup(b, 'reader@example.com', delivered)
            types = {r['code']: r['id'] for r in (await a.get('/node-types')).json()}
            links = {r['code']: r['id'] for r in (await a.get('/edge-types')).json()}
            layouts = [(await a.post('/layouts', json={'name': name, 'positions': []})).json()['id']
                       for name in ('Main', 'Other')]
            item = dict(node_type_id=types['story'], display_name='А', properties=values)
            first = (await a.post('/nodes', json=item)).json()['id']
            for lid, x in zip(layouts, [10, 820]):
                assert (await a.get(f'/layouts/{lid}')).json()['positions'] == [
                    dict(node_id=first, x=-70, y=-29.5)]
                assert (await a.put(f'/layouts/{lid}/workspace', headers={"X-Layout-Version": (await a.get(f'/layouts/{lid}')).json()["updated_at"]}, json={
                    'positions': [dict(node_id=first, x=x, y=30)], 'annotations': []})).status_code == 200
            second = (await a.post('/nodes', json=dict(item, display_name='Б', properties={},
                placement=dict(layout_id=layouts[0], rightmost_x=640)))).json()['id']
            for lid, x, new_x in zip(layouts, [10, 820], [940, 1120]):
                assert (await a.get(f'/layouts/{lid}')).json()['positions'] == [
                    dict(node_id=first, x=x, y=30), dict(node_id=second, x=new_x, y=30)]
                assert (await b.get(f'/layouts/{lid}')).status_code == 404
            edge = (await a.post('/edges', json=dict(edge_type_id=links['worked_at'],
                source_node_id=first, target_node_id=second, properties=values))).json()['id']
            changed = {**values, 'new': '42'}
            for path, patch in [(f'/nodes/{first}', {'display_name': 'Згадка'}),
                                (f'/edges/{edge}', {'description': 'Нотатка'})]:
                assert (await b.get(path)).status_code == 404
                assert (await b.patch(path, json=patch)).status_code == 404
                exact((await a.patch(path, json=patch)).json()['properties'], values)
                exact((await a.patch(path, json={'properties': changed})).json()['properties'], changed)

            async def verify(client):
                graph = (await client.get('/graph')).json()
                snapshot = await export_snapshot(client)
                for data, field, title in [(graph, 'attributes', 'label'), (snapshot, 'properties', 'display_name')]:
                    by_name = {n[title]: n for n in data['nodes']}
                    link, = data['edges']
                    assert link['type'] == 'worked_at'
                    assert link.get('source', link.get('source_node_id')) == by_name['Згадка']['id']
                    assert link.get('target', link.get('target_node_id')) == by_name['Б']['id']
                    exact(by_name['Згадка'][field], changed)
                    exact(link[field], changed)
                return snapshot

            snapshot = await verify(a)
            assert (await b.post('/import', json=snapshot)).status_code == 201
            await verify(b)
            assert (await b.post('/restore/preview', json=snapshot)).status_code == 200
            assert (await b.post('/restore?confirmed=true', json=snapshot)).status_code == 200
            await verify(b)
            await verify(a)


@pytest.mark.asyncio
async def test_current_dictionary_export_and_parallel_writes(monkeypatch):
    async with migrated_database("head") as engine:
        async with real_clients(engine, monkeypatch) as (a, b, _, delivered):
            await signup(a, 'archive@example.com', delivered)
            await signup(b, 'destination@example.com', delivered)
            types = (await a.get('/node-types')).json()
            links = (await a.get('/edge-types')).json()
            ids = [(await a.post('/nodes', json={'node_type_id': row['id'],
                    'display_name': row['name']})).json()['id'] for row in types]

            async def connect(source, target, link):
                return await a.post('/edges', json=dict(source_node_id=source, target_node_id=target,
                                                        edge_type_id=link['id']))

            for link in links:
                assert (await connect(ids[0], ids[1], link)).status_code == 201
            old = await export_snapshot(a)
            expected_items = "person place organization skill event project hobby story pet"
            expected_links = ("connected_to family met introduced_me_to met_through told_me_about inspired_me "
                              "worked_at worked_on took_part_in learned studied_at lived_in located_in led_to")
            for rows, codes in ((types, expected_items), (links, expected_links)):
                assert [(r["code"], r["name"]) for r in rows] == [
                    (code, code.replace("_", " ").capitalize()) for code in codes.split()
                ]
            invalid = {**old, "edges": [{**old["edges"][0], "type": "knows"}]}
            refused = await b.post("/import", json=invalid)
            assert refused.status_code == 422 and refused.json()["detail"] == "Unknown edge type"
            assert (await export_snapshot(b))["nodes"] == []
            assert (await b.post('/import', json=old)).status_code == 201
            imported = await export_snapshot(b)
            assert [x["type"] for x in imported["edges"]] == [x["type"] for x in old["edges"]]
            for route in ("/restore/preview", "/restore?confirmed=true"):
                response = await b.post(route, json=invalid)
                assert response.status_code == 422 and response.json()["detail"] == "Unknown edge type"
            assert (await export_snapshot(b))["edges"] == imported["edges"]
            for link in imported['edges']:
                response = await b.patch(f"/edges/{link['id']}", json={'description': 'Архів'})
                assert response.status_code == 200
            after = await export_snapshot(b)
            assert (await b.post('/restore/preview', json=after)).status_code == 200
            assert (await b.post('/restore?confirmed=true', json=after)).status_code == 200
            final = await export_snapshot(b)
            names = {node['id']: node['type'] for node in final['nodes']}
            assert set(names.values()) == {row['code'] for row in types}
            assert {link['type'] for link in final['edges']} == {row['code'] for row in links}
            for link in final['edges']:
                assert link['description'] == 'Архів'
                assert names[link['source_node_id']] == types[0]['code']
                assert names[link['target_node_id']] == types[1]['code']
            results = await asyncio.gather(connect(ids[2], ids[3], links[0]),
                                           connect(ids[3], ids[2], links[0]))
            assert sorted(r.status_code for r in results) == [201, 409]


@pytest.mark.asyncio
async def test_layout_version_serializes_writers_and_preserves_tenant_boundary(monkeypatch):
    async with migrated_database('head') as engine:
        async with real_clients(engine, monkeypatch) as (a, b, _, delivered):
            await signup(a, 'tabs@example.com', delivered)
            await signup(b, 'other@example.com', delivered)
            layout = (await a.post('/layouts', json={'name': 'Main', 'positions': []})).json()
            url = f"/layouts/{layout['id']}"
            headers = {'X-Layout-Version': layout['updated_at']}
            data = {'positions': [], 'annotations': []}
            assert (await b.put(url + '/workspace', headers=headers, json=data)).status_code == 404
            writes = await asyncio.gather(*(
                a.put(url + '/workspace', headers=headers, json=data) for _ in range(2)
            ))
            assert sorted(r.status_code for r in writes) == [200, 412]
            assert (await a.patch(url, headers=headers, json={'name': 'Old'})).status_code == 412
            assert (await a.put(url + '/workspace', headers=headers, json=data)).status_code == 412
            assert (await a.get(url)).json() == next(r.json() for r in writes if r.status_code == 200)


@pytest.mark.asyncio
async def test_dictionary_rejects_unexpected_code_and_label():
    async with migrated_database("head") as engine:
        migrate(engine, "downgrade", "a26a02e4b901")
        for field, value in (("code", "nonstandard"), ("name", "Unexpected")):
            async with engine.begin() as db:
                await db.execute(text(f"UPDATE node_types SET {field}=:value WHERE code='person'"), {"value": value})
            with pytest.raises(AssertionError, match="Unexpected node_types"):
                migrate(engine, "upgrade", "head")
            async with engine.begin() as db:
                assert await db.scalar(text("SELECT count(*) FROM edge_types")) == 24
                assert await db.scalar(text("SELECT version_num FROM alembic_version")) == "a26a02e4b901"
                await db.execute(text(f"UPDATE node_types SET code='person',name='Person' WHERE {field}=:value"),
                                 {"value": value})
