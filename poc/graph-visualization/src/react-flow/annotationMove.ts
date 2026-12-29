import type { ShapeAnnotation } from "../shared/annotations.ts"
import { anchor } from "./mapGeometry.ts"
import type { Point } from "./annotationInteraction.ts"

export type Origins = ReadonlyMap<string, Point>

export function areaMembers(area: ShapeAnnotation, cards: readonly {
  id: string, position: Point, data: { width: number }
}[]): Origins {
  const rx = area.width / 2, ry = area.height / 2
  const origins = new Map<string, Point>()
  for (const {id, position, data} of cards) {
    const cx = position.x + anchor.x, cy = position.y + anchor.y
    // The CP3 footprint is independent of the zoom-dependent rendered label.
    const inside = [cx-data.width/2, cx+data.width/2].every(x =>
      [cy-25, cy+25].every(y => {
        const u = (x-area.x-rx)/rx, v = (y-area.y-ry)/ry
        return (area.kind === "ellipse" ? u*u+v*v : Math.max(Math.abs(u),Math.abs(v))) <= 1+1e-10
      }))
    if (inside) origins.set(id, {...position})
  }
  return origins
}

export function translateAreaItems<T extends {id:string, position:Point}>(nodes:T[], origins:Origins, dx:number, dy:number) {
  if (!dx && !dy && nodes.every(n => {
    const start = origins.get(n.id)
    return !start || (start.x === n.position.x && start.y === n.position.y)
  })) return nodes
  return nodes.map(n => {
    const start = origins.get(n.id)
    return start ? {...n, position:{x:start.x+dx, y:start.y+dy}} : n
  })
}
