import test from 'node:test'
import assert from 'node:assert/strict'
import { draft, fields, readDetails, detailRows, matches, validateConnection, typeLabel } from '../src/shared/graphEditor.ts'

const attributes = { off: false, nil: null, count: 42, text: '42', flag: 'false', cities: ['Київ'], nested: { list: [false, 42] } }
const nodes = [1,2,3].map(id => ({ id, type: 'story', label: 'Дім', description: null, attributes }))
const edges = [1,2].map(id => ({ id, source:id, target:id+1, type:'works_on', description:null, attributes }))
const graph = { nodes, edges, user_id:1, meta:{nodes_count:3,edges_count:2} }
for (const record of [nodes[0], edges[0]]) {
  const connection = 'source' in record
  test((connection ? 'Connection' : 'Item') + ' PATCH preserves typed Details and historical type', () => {
    const data = draft(graph, connection, record)
    if (connection) data.description = 'Нове'
    else data.name = 'Нове'
    assert.deepEqual(fields(data, [], record).patch, connection ? {description:'Нове'} : {display_name:'Нове'})
    data.rows.push({key:'new',value:'42'})
    assert.deepEqual(fields(data, [], record).patch.properties, {...attributes, new:'42'})
    data.rows.shift()
    data.rows[0].key = 'renamed'
    const {off, nil, ...rest} = attributes
    assert.equal(off, false)
    assert.deepEqual(fields(data, [], record).patch.properties, {...rest, renamed:nil, new:'42'})
  })
}
test('invalid keys and invalid typed edits cannot overwrite data', () => {
  for (const key of [' ', 'text', ' flag ']) {
    const rows = detailRows(attributes)
    rows[0].key = key
    assert.throws(() => readDetails(rows, attributes))
  }
  for (const key of ['off','nil','count','cities','nested']) {
    const rows = detailRows(attributes)
    rows.find(r=>r.key===key)!.value = 'bad'
    assert.throws(() => readDetails(rows, attributes))
  }
  assert.deepEqual(readDetails([], attributes), {})
})
test('validate graph on create and edit by ID, allowing parallel connections', () => {
  const data = draft(graph, true, edges[0])
  assert.doesNotThrow(()=>validateConnection(data, graph, 1))
  for (const id of [undefined, 2]) {
    assert.throws(()=>validateConnection(data, graph, id), /already/)
    assert.throws(()=>validateConnection({...data,to:data.from},graph,id), /itself/)
    assert.throws(()=>validateConnection({...data,from:data.to,to:data.from},graph,id), /cycle/)
    assert.doesNotThrow(()=>validateConnection({...data,type:'met'},graph,id))
  }
  assert.equal(typeLabel(data.type),'Works on')
})
test('autocomplete keeps namesakes and all 51 matching IDs', () => {
  const many = Array.from({length:51}, (_,id)=>({...nodes[0], id}))
  assert.equal(matches(many,'чужий').length,0)
  assert.equal(matches([...many,{...nodes[0],label:'Сад'}],'сад').length,1)
  assert.equal(new Set(matches(many,'дім').map(n=>n.id)).size,51)
})

test('endpoint PATCH uses ID even for namesakes and omits every unchanged field', () => {
  const edge = edges[0]
  const data = draft(graph, true, edge)
  const other = { text: nodes[2].label, id: nodes[2].id }
  assert.deepEqual(fields(data, [], edge).patch, {})
  assert.deepEqual(fields({...data, from:other}, [], edge).patch, {source_node_id:3})
  assert.deepEqual(fields({...data, to:other}, [], edge).patch, {target_node_id:3})
  assert.doesNotThrow(()=>validateConnection({...data, from:data.to, to:data.from},graph,edge.id))
})
