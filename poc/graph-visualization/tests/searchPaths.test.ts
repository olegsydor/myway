import assert from 'node:assert/strict'
import { test } from 'node:test'
import { denseConnections, findDirectedPath, findPathsToStart, findUnconnectedNodeIds, rootPathList } from '../src/shared/graphAlgorithms.ts'
import { filterMap } from '../src/shared/mapFilters.ts'
import { searchGraph } from '../src/shared/graphSearch.ts'
import type { GraphResponse } from '../src/shared/types.ts'

function sample(count:number, links:number[][]=[]):GraphResponse {
  return {
    user_id:1, meta:{nodes_count:count,edges_count:links.length},
    nodes:Array.from({length:count},(_,i)=>({id:i+1,label:'Сад',type:i===2?'place':'person',description:null,attributes:{}})),
    edges:links.map(([id,source,target])=>({id,source,target,type:id===1?'worked_at':'met',description:null,attributes:{}})),
  }
}

test('live data, exact IDs, nested keys and values, names with ties, legacy types and endpoints',()=>{
  for (const size of [0,1,16,17]) {
    const graph = sample(size)
    graph.nodes.reverse()
    assert.deepEqual(searchGraph(graph,' '),[])
    assert.deepEqual(searchGraph(graph,'сад').map(r=>r.id),Array.from({length:size},(_,i)=>i+1))
  }
  const graph=sample(17,[[1,1,2]])
  for (const record of [graph.nodes[0],graph.edges[0]]) {
    record.attributes={history:[{свідки:['Марія',42,false]}]}
    record.description='Свято'
  }
  for(const term of ['1','СВІДКИ','марія','42','false','свято'])
    assert.deepEqual(searchGraph(graph,term).map(r=>r.kind),['node','edge'])
  for (const term of ['worked_at','Worked at']) assert.equal(searchGraph(graph,term)[0].kind,'edge')
  assert.deepEqual(searchGraph(graph,'Сад').at(-1)?.matchedIn,['endpoint'])
  graph.edges=[]
  graph.nodes.shift()
  assert.deepEqual(searchGraph(graph,'1'),[])
})

test('both endpoints and type constrain visibility, never isolation',()=>{
  const graph=sample(4,[[1,1,2],[2,1,2],[3,2,3]])
  const result=filterMap(graph,{item:'person',connection:'met'})
  assert.deepEqual([...result.hiddenEdges],[1,3])
  assert.equal(result.summary,'3 of 4 items · 1 of 3 connections')
  assert.deepEqual(findUnconnectedNodeIds(graph),[4])
})

test('shortest directed route breaks ties by exact connection ID, including parallel edges',()=>{
  const graph=sample(4,[[6,1,2],[5,1,3],[2,3,4],[1,1,3],[3,2,4]])
  assert.deepEqual(findDirectedPath(graph,1,4),{nodeIds:[1,3,4],edgeIds:[1,2]})
  assert.equal(findDirectedPath(graph,4,1),null)
  assert.deepEqual(findDirectedPath(graph,4,4),{nodeIds:[4],edgeIds:[]})
  assert.deepEqual(rootPathList(graph,4).paths.map(p=>p.edgeIds),[[1,2],[5,2],[6,3]])
  assert.deepEqual(findPathsToStart(graph,4)?.edgeIds,[1,2,3,5,6])
  assert.deepEqual(rootPathList(graph,1).paths,[{nodeIds:[1],edgeIds:[]}])
})

for(const count of [23,24,25]) test(count+' roots, common tail, uncapped union',()=>{
  const graph=sample(count+2,[[100,2,1],...Array.from({length:count},(_,i)=>[i+1,i+3,2])])
  const {paths,more}=rootPathList(graph,1)
  assert.equal(more,count===25)
  assert.equal(paths.length,Math.min(24,count))
  assert.deepEqual(paths[0],{nodeIds:[3,2,1],edgeIds:[1,100]})
  const union=findPathsToStart(graph,1)!
  assert.equal(union.nodeIds.length,count+2)
  assert.ok(union.edgeIds.includes(count))
})

test('bounded listing of exponentially many paths and stack-safe deep chains',()=>{
  const links=Array.from({length:5000},(_,i)=>[i+1,i+1,i+2])
  const graph=sample(5001,[...links,...links.slice(0,40).map(([id,a,b])=>[id+6000,a,b])])
  const result=rootPathList(graph,5001)
  assert.equal(result.more,true)
  assert.equal(result.paths.length,24)
  assert.equal(result.paths[0].nodeIds.length,5001)
})

test('dense source is stable, including zero, one and parallel links',()=>{
  assert.deepEqual(denseConnections(sample(0)),[])
  assert.equal(denseConnections(sample(2,[[3,1,2]])).length,1)
  assert.deepEqual(denseConnections(sample(4,[[4,2,3],[3,1,4],[2,2,4],[1,1,4]])).map(e=>e.id),[1,3])
})
