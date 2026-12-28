import assert from "node:assert/strict"
import { test } from "node:test"
import { arrangeSelection, moveCloser } from "../src/react-flow/arrangement.ts"

function card(id:number,x:number,y:number,width=160,height=50) {
  return {id:String(id), position:{x,y},height,hidden:id===3,
    data:{originalId:id,width,label:"Спогад",nodeType:"story",description:null,attributes:{}}}
}
const cards = [card(1,0,0),card(2,200,100,200,60),card(3,600,400,180,70),card(4,100,100)]
const ids = new Set(["1","2","3"])
const points = (list:typeof cards)=>list.map(n=>n.position)
test("align uses the bounding center, with no changes outside the exact selection",()=>{
  const row = arrangeSelection(cards,ids,"Align horizontally").nodes
  assert.deepEqual(points(row),[{x:0,y:205},{x:200,y:205},{x:600,y:205},cards[3].position])
  const column = arrangeSelection(cards,ids,"Align vertically").nodes
  assert.deepEqual(points(column),[{x:305,y:0},{x:305,y:100},{x:305,y:400},cards[3].position])
})
test("distribute fixes outer cards and equalizes edge gaps for both axes",()=>{
  const horizontal = arrangeSelection(cards,ids,"Distribute horizontally").nodes
  assert.deepEqual(horizontal[1].position,{x:295,y:100})
  const vertical = arrangeSelection(cards,ids,"Distribute vertically").nodes
  assert.deepEqual(vertical[1].position,{x:200,y:195})
  for (const list of [horizontal,vertical]) for(const i of [0,2,3]) assert.equal(list[i],cards[i])
})
test("negative space preserves the same workspace",()=>{
  const tight = [card(1,0,0),card(2,10,10),card(3,20,20)]
  for(const axis of ["Distribute horizontally","Distribute vertically"] as const) {
    const result = arrangeSelection(tight,ids,axis)
    assert.equal(result.nodes,tight)
    assert.equal(result.message,"Move the outer items farther apart.")
  }
})
test("row, column and grid include hidden cards, preserve center, order and unrelated objects",()=>{
  for(const action of ["Row","Column","Grid"] as const) {
    const result=arrangeSelection(cards,ids,action).nodes
    assert.equal(result[3],cards[3])
    const selected=result.slice(0,3)
    assert.equal(Math.min(...selected.map(n=>n.position.x-n.data.width/2))+Math.max(...selected.map(n=>n.position.x+n.data.width/2)),610)
    assert.equal(Math.min(...selected.map(n=>n.position.y-n.height/2))+Math.max(...selected.map(n=>n.position.y+n.height/2)),410)
    assert.deepEqual(arrangeSelection(result,ids,action).nodes,result)
  }
})
test("Move closer tries only the five clearances in order and never moves From or blockers",()=>{
  const pair=[card(1,0,0),card(2,900,0)]
  for(const y of [0,-74,74,-148,148]) {
    const moved=moveCloser(pair,1,2).nodes
    assert.deepEqual(moved[1].position,{x:184,y})
    for(const [i,node] of pair.entries()) if(i!==1) assert.equal(moved[i],node)
    assert.equal(moveCloser(moved,1,2).nodes,moved)
    pair.push(card(pair.length+1,184,y))
  }
  assert.equal(moveCloser(pair,1,2).nodes,pair)
  assert.equal(moveCloser([card(1,0,0),card(2,100,0)],1,2).message,"Already nearby.")
})

test("edge alignment uses the original bounds, including a wider card past the extreme center",()=>{
  const source = [card(1,200,10,100),card(2,240,25,240),card(3,460,90,120),card(4,-800,0)]
  const left = arrangeSelection(source,ids,"Align left").nodes
  const right = arrangeSelection(source,new Set(["3","1","2"]),"Align right").nodes
  assert.deepEqual(points(left),[{x:170,y:10},{x:240,y:25},{x:180,y:90},source[3].position])
  assert.deepEqual(points(right),[{x:470,y:10},{x:400,y:25},{x:460,y:90},source[3].position])
  assert.equal(left[1],source[1])
  assert.equal(right[2],source[2])
  assert.equal(left[3],source[3])
  const mirror = source.map(n=>({...n,position:{...n.position,x:-n.position.x}}))
  assert.deepEqual(arrangeSelection(mirror,ids,"Align right").nodes.map(n=>n.position.x),[-170,-240,-180,800])
})

test("tied edges, half widths and empty operations preserve exact anchors and history inputs",()=>{
  for (const action of ["Align left","Align right"] as const) {
    const sign = action==="Align left" ? 1 : -1
    const source = [card(1,50.5*sign,0,101),card(2,80*sign,10,160),card(3,200*sign,20,113)]
    for (const selection of [new Set<string>(),new Set(["2"])])
      assert.equal(arrangeSelection(source,selection,action).nodes,source)
    const result = arrangeSelection(source,ids,action).nodes
    assert.equal(result[0],source[0])
    assert.equal(result[1],source[1])
    assert.deepEqual(result[2].position,{x:56.5*sign,y:20})
    assert.equal(arrangeSelection(result,ids,action).nodes,result)
  }
})
