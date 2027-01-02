import type { ReactFlowNode } from "./adapter"

export const patterns = ["Row","Column","Grid"] as const
export const alignments = [
  ["Align horizontally","Line up the centers in one row."],
  ["Align vertically","Line up the centers in one column."],
  ["Align left","Align the left edges of the selected items with the leftmost edge."],
  ["Align right","Align the right edges of the selected items with the rightmost edge."],
] as const
export type Arrangement = typeof patterns[number] | typeof alignments[number][0] |
  "Distribute horizontally" | "Distribute vertically"
type Axis = "x" | "y"
type Card = Pick<ReactFlowNode,"id"|"position"|"height"|"data">
const size = (n:Card, axis:Axis) => axis==="x" ? n.data.width : n.height ?? 50
// Stored points share the CP3 anchor, so center differences are XY differences.
function center(cards:Card[], axis:Axis) {
  return (Math.min(...cards.map(n=>n.position[axis]-size(n,axis)/2)) +
    Math.max(...cards.map(n=>n.position[axis]+size(n,axis)/2)))/2
}

export function arrangeSelection<T extends Card>(nodes:T[], ids:ReadonlySet<string>, action:Arrangement) {
  const cards = nodes.filter(n=>ids.has(n.id))
  const distribute = action.startsWith("Distribute")
  if (cards.length < (distribute ? 3 : 2)) return {nodes}
  if (action === "Align left" || action === "Align right") {
    const left = action === "Align left"
    const offset = (n:Card) => (left ? -1 : 1) * size(n,"x") / 2
    const edges = cards.map(n => n.position.x + offset(n))
    const boundary = left ? Math.min(...edges) : Math.max(...edges)
    const changes = new Map<string,number>()
    for (const n of cards) {
      const x = boundary - offset(n)
      // A fractional drag can leave a sub-ULP difference after adding back half the width.
      const tolerance = Number.EPSILON * Math.max(Math.abs(boundary), Math.abs(x), size(n,"x"))
      if (Math.abs(x - n.position.x) > tolerance) changes.set(n.id, x)
    }
    if (!changes.size) return {nodes}
    return {nodes:nodes.map(n => changes.has(n.id)
      ? {...n, position:{...n.position, x:changes.get(n.id)!}} : n)}
  }
  const axis = action.endsWith("vertically") || action==="Column" || action==="Grid" ? "y" : "x"
  const cross = axis==="x" ? "y" : "x"
  cards.sort((a,b)=>a.position[axis]-b.position[axis] || a.position[cross]-b.position[cross] ||
    a.data.originalId-b.data.originalId)
  const points = new Map<string,Card["position"]>()
  if (distribute) {
    const first = cards[0]!, last = cards.at(-1)!
    const span = last.position[axis]-first.position[axis]+(size(first,axis)+size(last,axis))/2
    const gap = (span-cards.reduce((sum,n)=>sum+size(n,axis),0))/(cards.length-1)
    if (gap<0) return {nodes, message:"Move the outer items farther apart."}
    let edge = first.position[axis]+size(first,axis)/2
    for (const n of cards.slice(1,-1)) {
      points.set(n.id,{...n.position,[axis]:edge+gap+size(n,axis)/2})
      edge += gap+size(n,axis)
    }
  } else if (action.startsWith("Align")) {
    const value = center(cards,cross)
    for (const n of cards) points.set(n.id,{...n.position,[cross]:value})
  } else {
    const columns = action==="Row" ? cards.length : action==="Column" ? 1 : Math.ceil(Math.sqrt(cards.length))
    const dx = Math.max(200,...cards.map(n=>size(n,"x")+24))
    const dy = Math.max(100,...cards.map(n=>size(n,"y")+24))
    const placed = cards.map((n,i)=>({...n,position:{x:i%columns*dx,y:Math.floor(i/columns)*dy}}))
    const x = center(cards,"x")-center(placed,"x"), y = center(cards,"y")-center(placed,"y")
    for (const n of placed) points.set(n.id,{x:x+n.position.x,y:y+n.position.y})
  }
  return { nodes:nodes.map(n=>points.has(n.id) ? {...n,position:points.get(n.id)!} : n) }
}

export function moveCloser<T extends Card>(nodes:T[], source:number, target:number) {
  const from = nodes.find(n=>n.data.originalId===source), to = nodes.find(n=>n.data.originalId===target)
  if (!from || !to || from===to) return {nodes}
  const distance = Math.hypot(to.position.x-from.position.x,to.position.y-from.position.y)
  const dx = (size(from,"x")+size(to,"x"))/2+24
  if (distance<=dx) return {nodes,message:"Already nearby."}
  const row = size(to,"y")+24
  const column = size(to,"x")+24
  // Prefer the original five slots. Expand in order of distance, above before below on ties.
  const offsets = [0,-1,1,-2,2].map(step=>({x:dx,y:step*row}))
  const extra = []
  for (let i=0;i<5;i++) {
    for (let j=-12;j<=12;j++) {
      if (i===0 && Math.abs(j)<=2) continue
      extra.push({x:dx+i*column,y:j*row})
    }
  }
  extra.sort((a,b)=>Math.hypot(a.x,a.y)-Math.hypot(b.x,b.y))
  for (const {x,y} of [...offsets,...extra]) {
    if (Math.hypot(x,y)>=distance) continue
    const position = {x:from.position.x+x,y:from.position.y+y}
    if (nodes.some(n=>n!==to && n!==from &&
        Math.abs(position.x-n.position.x)<(size(n,"x")+size(to,"x"))/2+24 &&
        Math.abs(position.y-n.position.y)<(size(n,"y")+size(to,"y"))/2+24)) continue
    return {nodes:nodes.map(n=>n===to ? {...n,position} : n)}
  }
  return {nodes,message:"Couldn’t find a closer spot."}
}
