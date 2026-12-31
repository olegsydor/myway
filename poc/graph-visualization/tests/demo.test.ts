import test from 'node:test'
import assert from 'node:assert/strict'
import {createDemoStore} from '../src/demo/store.ts'

test('tab-local creation, connection rules, edits, deletion and replacement', async ()=>{
  let store=createDemoStore()
  const write=(url:string,body:object={},method='POST')=>store('/api/'+url,{method,body:JSON.stringify(body)})
  const read=(url:string)=>store('/api/'+url).json()
  for (const display_name of ['Lviv','Marta','Kyiv']) write('nodes',{node_type_id:2,display_name,properties:{},description:null})
  const link=(a:number,b:number,t=1)=>write('edges',{source_node_id:a,target_node_id:b,edge_type_id:t,properties:{},description:null})
  link(1,2)
  link(2,3)
  assert.throws(()=>link(3,1),/cycle/)
  assert.throws(()=>link(1,1),/itself/)
  assert.throws(()=>link(1,2))
  assert.throws(()=>write('nodes/1',{},'DELETE'),/connections/)
  link(1,2,2)
  write('edges/3',{description:'New'},'PATCH')
  write('nodes/1',{display_name:'A'},'PATCH')
  assert.equal((await read('graph')).edges[2].description,'New')
  assert.equal((await read('graph')).nodes[0].label,'A')
  for (const id of [1,3]) write('edges/'+id,{},'DELETE')
  write('nodes/1',{},'DELETE')
  assert.equal((await read('layouts/1')).positions.length,2)
  const other=store
  store=createDemoStore()
  assert.deepEqual((await read('graph')).meta,{nodes_count:0,edges_count:0})
  assert.equal((await other('/api/graph').json()).nodes.length,2)
  assert.throws(()=>store('/api/auth/me'))
})

import {sampleMap} from '../src/demo/sample.ts'
import {rootPathList,findDirectedPath} from '../src/shared/graphAlgorithms.ts'
import {connectionCodes,itemCodes,draft,validateConnection} from '../src/shared/graphEditor.ts'
test('Both routes to the blue door begin at school and Find path takes the shorter one',()=>{
  const {graph,layouts}=sampleMap()
  for (const node of graph.nodes) assert.ok(itemCodes.includes(node.type))
  for (const e of graph.edges) {
    assert.ok(connectionCodes.includes(e.type))
    validateConnection(draft(graph,true,e),graph,e.id)
  }
  assert.deepEqual(rootPathList(graph,8).paths.map(p=>p.nodeIds),[[1,2,3,4,5,6,7,8],[1,2,9,10,11,12,8]])
  assert.deepEqual(findDirectedPath(graph,1,8)?.nodeIds,[1,2,9,10,11,12,8])
  assert.equal(findDirectedPath(graph,8,1),null)
  assert.deepEqual(graph.nodes.filter(n=>!graph.edges.some(e=>e.source===n.id||e.target===n.id)).map(n=>n.label),['Pickle'])
  assert.equal(layouts.length,2)
  for (const layout of layouts) assert.deepEqual(layout.positions.map(p=>p.node_id),graph.nodes.map(n=>n.id))
  layouts[0]!.positions.length=0
  assert.equal(sampleMap().layouts[0]!.positions.length,27)
})

test('layout copies, save, switching and new placement stay independent',async()=>{
  const request=createDemoStore(sampleMap())
  const read=(id:number)=>request('/api/layouts/'+id).json()
  const main=await read(1), other=await read(2)
  const write=(path:string,method:string,data:object,version=main.updated_at)=>request('/api/'+path,{
    method,body:JSON.stringify(data),headers:{'X-Layout-Version':version},
  })
  main.positions[0].x=1200
  assert.notEqual((await read(1)).positions[0].x,1200)
  write('layouts/1/workspace','PUT',{positions:main.positions,annotations:[]})
  assert.equal((await read(1)).positions[0].x,1200)
  assert.deepEqual(await read(2),other)
  write('layouts','POST',{name:'Copy',positions:other.positions,annotations:other.annotations})
  write('nodes','POST',{node_type_id:1,display_name:'New',description:null,properties:{},placement:{layout_id:1,rightmost_x:3000}})
  for(const id of [1,2,3]) assert.equal((await read(id)).positions.length,28)
  assert.equal((await read(1)).positions.at(-1).x,3300)
  const copy=await read(3)
  assert.equal(copy.positions.at(-1).x,(await read(2)).positions.at(-1).x)
  write('layouts/3','DELETE',{},copy.updated_at)
  assert.equal((await request('/api/layouts').json()).length,2)
  for(const path of ['auth/me','auth/entitlements','export','import','restore']) assert.throws(()=>request('/api/'+path))
})
