import assert from 'node:assert/strict'
import test from 'node:test'
import { areaMembers, translateAreaItems } from '../src/react-flow/annotationMove.ts'
import { layoutPoint } from '../src/react-flow/mapGeometry.ts'
import type { ShapeAnnotation } from '../src/shared/annotations.ts'

const area:ShapeAnnotation = {kind:'rectangle',id:'r',x:0,y:0,width:400,height:200,color:'blue',fill:'none',border:'thin'}
const card = (id:string,x:number,y:number,width=160) => ({id,position:layoutPoint(x,y),data:{width}})

test('CP3 anchor and original width determine containment even at a touching edge',()=>{
  const nodes = [card('left',80,25),card('right',320,175),card('wide',320,100,161),card('bottom',100,176)]
  assert.deepEqual([...areaMembers(area,nodes).keys()],['left','right'])
})
test('ellipse accepts inner tangency but rejects a corner outside its arc',()=>{
  const nodes = [card('touch',240,155),card('over',240.001,155),card('corner',320,175)]
  assert.deepEqual([...areaMembers({...area,kind:'ellipse'},nodes).keys()],['touch'])
})
test('one drag freezes origins, leaves passers-by alone and recalculates the next membership',()=>{
  const nodes = [card('a',120,80),card('b',250,80),card('c',630,80)]
  const origins = areaMembers(area,nodes)
  const preview = translateAreaItems(nodes,origins,220,10)
  const end = translateAreaItems(preview,origins,400,20)
  assert.deepEqual(end,[card('a',520,100),card('b',650,100),nodes[2]])
  assert.equal(end[2],nodes[2])
  assert.equal(translateAreaItems(nodes,origins,0,0),nodes)
  assert.equal(areaMembers({...area,x:400,y:20},end).size,3)
})
test('hidden, compact and offscreen cards enter once regardless of scale',()=>{
  for (const zoom of [.08,.4,1]) {
    const far = {...card('far',9000,80),hidden:true,zoom,measured:{width:12,height:12}}
    const nodes = [far,far,card('near',150,60),card('partial',9999,70)]
    assert.deepEqual([...areaMembers({...area,width:10000},nodes).keys()],['far','near'])
  }
})
