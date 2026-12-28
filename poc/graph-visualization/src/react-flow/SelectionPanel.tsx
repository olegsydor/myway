import { useLayoutEffect } from "react"
import type { GraphNode } from "../shared/types"
import { alignments, patterns, type Arrangement } from "./arrangement"
import { Icon } from "../shell/Icon"

const actions = [
  ...alignments,
  ["Distribute horizontally","Make horizontal gaps equal. The outer items stay in place."],
  ["Distribute vertically","Make vertical gaps equal. The outer items stay in place."],
] as const

export function SelectionPanel({items, focus, count, visible, clear, convert, arrange, fit, showAll, blocked}:{
  items:GraphNode[]; focus:(id:number)=>void; count:number; visible:number; clear:()=>void; convert?:()=>void; arrange:(name:Arrangement)=>void
  fit:()=>void; showAll:()=>void; blocked:boolean
}) {
  const branch = Boolean(convert)
  useLayoutEffect(()=>{
    document.querySelector<HTMLElement>(".react-flow-container")?.focus({preventScroll:true})
  }, [branch])
  return <div className="inspector selection-panel">
    <div className="inspector-top"><Icon name="route"/>{convert?"Selected branch":"Manual group"}
      <button aria-label="Close" onClick={clear}><Icon name="close"/></button>
    </div>
    <div className="inspector-body">
      <h2>{count} {count===1?"item":"items"}</h2>
      <div className="selection-count">{count} selected · {visible} visible · {count-visible} hidden
        {visible<count && <div>{visible ? "All "+count+" items will move." : "Show all types to move this selection."}
          <button onClick={showAll}>Show all types</button></div>}
      </div>
      <div className="actions">
        <button disabled={!visible} onClick={fit}><Icon name="fit"/>Fit selection</button>
        <button onClick={clear} data-tip="Deselect these items. Their positions and connections stay the same.">
          {convert?"Cancel branch selection":"Clear group"}</button>
      </div>
      {convert && <><button className="primary" onClick={convert}>Convert to manual group</button>
        <small>Keep this selection and choose which items to add or remove.</small></>}
      <hr/><h3>Alignment</h3>
      {actions.map(([name,hint])=><button key={name} className="line-action" aria-label={name} aria-description={hint} data-tip={hint}
        disabled={blocked || count<(name.startsWith("Align")?2:3)} onClick={()=>arrange(name)}><Icon name={name}/>{name}</button>)}
      <hr/><h3>Arrange selection</h3>
      <div className="actions">{patterns.map(name=><button key={name} disabled={blocked || count<2}
        onClick={()=>arrange(name)}>{name}</button>)}</div>
      <small>Drag a visible item to move the selection. Arrow keys move 10 px, Shift + arrow moves 50 px.</small>
      <hr/>
      {items.map(n=><button key={n.id} className="connection" onClick={()=>focus(n.id)}>
        <Icon name={n.type}/>{n.label}<Icon name="right"/>
      </button>)}
    </div>
  </div>
}
