import type { Closer } from "./MoveCloser"
import { typeLabel } from '../shared/graphEditor.ts'
import { type ReactNode, Fragment, useLayoutEffect, useRef } from 'react'
import type { GraphEdge, GraphNode, GraphResponse } from '../shared/types'
import { Icon } from './Icon'

import { typeColors } from '../react-flow/graphAppearance'

export function ItemDetails({ back, item, graph, hiddenEdges, close, edit, connect, branch, paths, remove, selectEdge }: {
  back?: ReactNode; hiddenEdges?: Set<number | undefined>; item: GraphNode; graph: GraphResponse; close: () => void; edit: () => void
  connect: () => void; branch: () => void; paths: () => void; remove: () => void
  selectEdge: (id: number) => void
}) {
  const inspector = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { inspector.current?.focus({ preventScroll: true }) }, [item.id])
  const links = graph.edges.filter(edge => edge.source === item.id || edge.target === item.id)
  const byId = new Map(graph.nodes.map(node => [node.id, node]))
  return <div className="inspector" tabIndex={-1} ref={inspector} aria-label={item.label}>
    <div className="inspector-top">
      <Icon name={item.type} />{typeLabel(item.type)}
      <button aria-label="Close" title="Close" onClick={close}><Icon name="close" /></button>
    </div>
    <div className="inspector-body">
      {back}
      <h2>{item.label}</h2>
      {item.description && <p>{item.description}</p>}
      <div className="actions">
        <button onClick={edit}><Icon name="edit" />Edit</button>
        <button onClick={connect}><Icon name="link" />Add connection</button>
      </div>
      <Attributes values={item.attributes} />
      <hr /><h3>Connections　<small>{links.length}</small></h3>
      {links.length > 0 && <div className="actions outlined-actions">
        <button data-tip="Select this item and everything reachable by following its outgoing connections." onClick={branch}><Icon name="route" />Select branch</button>
        <button onClick={paths}>Paths to start</button>
      </div>}
      {links.map(edge => {
        const outgoing = edge.source === item.id
        const other = byId.get(outgoing ? edge.target : edge.source)
        if (!other) return null
        const [background, color] = Object.hasOwn(typeColors, other.type) ? typeColors[other.type] : []
        return <div key={edge.id}><button className="connection" disabled={hiddenEdges?.has(edge.id)} onClick={() => selectEdge(edge.id)}>
          <span className="symbol" style={{ background, color }}><Icon name={other.type} /></span>
          <span><small>{outgoing ? '→ ' : '← '}{typeLabel(edge.type)}{hiddenEdges?.has(edge.id) && " · Hidden by filter"}</small>{other.label}</span>
          <Icon name="right" />
        </button>
          {hiddenEdges?.has(edge.id) && <button onClick={()=>selectEdge(edge.id)}>Show all types</button>}
        </div>
      })}
      <hr /><button className="remove" onClick={remove}>Delete item</button>
    </div>
  </div>
}

function Attributes({ values }: { values: GraphNode['attributes'] }) {
  const details = Object.entries(values)
  if (!details.length) return null
  return <>
    <hr /><h3>Details</h3>
    <dl>{details.map(([key, value]) => <Fragment key={key}>
      <dt>{key}</dt><dd>{typeof value === 'string' ? value : JSON.stringify(value)}</dd>
    </Fragment>)}</dl>
  </>
}

export function ConnectionDetails({ move, back, paths, edge, graph, close, edit, remove, select, hiddenEdges, navigate }: {
  hiddenEdges: ReadonlySet<number>; navigate: (id:number)=>void
  move?: Closer; back?: ReactNode; paths:()=>void; edge: GraphEdge; graph: GraphResponse; close: () => void; edit: () => void
  remove: () => void; select: (id: number) => void
}) {
  const inspector = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const panel = inspector.current
    if (!panel) return
    if (panel.querySelector('.outgoing-nav :focus')) {
      document.activeElement?.scrollIntoView({block:'nearest'})
    } else {
      panel.querySelector('.inspector-body')?.scrollTo(0,0)
      panel.focus({preventScroll:true})
    }
  }, [edge.id])
  const outgoing = graph.edges
    .filter(e=>e.source===edge.source && !hiddenEdges.has(e.id))
    .sort((a,b)=>a.id-b.id)
  const index = outgoing.findIndex(e=>e.id===edge.id)
  const step = (delta:number) => navigate(outgoing[(index+delta+outgoing.length)%outgoing.length]!.id)
  function endpoint(id:number, label:string) {
    const node = graph.nodes.find(n=>n.id===id)
    if (!node) return null
    const [background,color] = Object.hasOwn(typeColors,node.type) ? typeColors[node.type]! : []
    return <button className="connection" onClick={()=>select(id)}>
      <span className="symbol" style={{background,color}}><Icon name={node.type}/></span>
      <span><small>{label}</small>{node.label}</span>
      <Icon name="right"/>
    </button>
  }
  return <div className="inspector connection-view" tabIndex={-1} ref={inspector} aria-label="Connection">
    <div className="inspector-top">
      <Icon name="link" />Connection
      <button aria-label="Close" title="Close" onClick={close}><Icon name="close" /></button>
    </div>
    <div className="inspector-body">
      {back}
      <h2>{typeLabel(edge.type)}</h2>
      <div className="endpoints">{endpoint(edge.source,'From')}{endpoint(edge.target,'To')}</div>
      {(edge.description || !Object.keys(edge.attributes).length) && <hr />}
      {edge.description && <p>{edge.description}</p>}
      <Attributes values={edge.attributes} />
      <div className="actions">
        <button onClick={edit}><Icon name="edit" />Edit</button>
        <button onClick={paths}><Icon name="route"/>Find path</button>
        <button disabled={!move} onClick={()=>move?.(edge.source,edge.target)}>Move closer</button>
      </div>
      <small>Moves To closer to From in this layout.</small>
      {index>=0 && outgoing.length>1 && <div className="outgoing-nav">
        <div role="status" className="outgoing-count">{index+1} of {outgoing.length} outgoing connections</div>
        <div className="actions">
          <button onClick={()=>step(-1)}>← Previous</button>
          <button onClick={()=>step(1)}>Next →</button>
        </div>
      </div>}
      <hr /><button className="remove" onClick={remove}>Delete connection</button>
    </div>
  </div>
}
