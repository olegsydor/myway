import type { GraphResponse } from "../shared/types"

export type Closer = (source:number, target:number)=>void
export function MoveCloser({graph, source, target, move, pending, editing}:{
  graph:GraphResponse; source?:number|null; target?:number|null; move?:Closer; pending?:boolean; editing?:boolean
}) {
  function name(id:number) {
    const label = graph.nodes.find(n=>n.id===id)?.label
    return graph.nodes.some(n=>n.id!==id && n.label===label) ? label+" · "+id : label
  }
  if (!source || !target || target===source) return null
  return <div className="closer">
    <div>Move {name(target)} closer to {name(source)}?</div>
    <small>{pending ? "Save the connection first." : "Finds a closer spot to the right of From. Only To moves in this layout."}
      {editing && !pending && " Cancel won’t undo this move."}</small>
    <button type="button" className="outline" disabled={!move || pending}
      onClick={()=>move?.(source,target)}>Move closer</button>
  </div>
}
