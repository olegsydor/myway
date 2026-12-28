import { MoveCloser, type Closer } from "./MoveCloser"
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
      {links.length > 0 && <div className="actions">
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

export function ConnectionDetails({ move, back, paths, edge, graph, close, edit, remove, select }: {
  move?: Closer; back?: ReactNode; paths:()=>void; edge: GraphEdge; graph: GraphResponse; close: () => void; edit: () => void
  remove: () => void; select: (id: number) => void
}) {
  const inspector = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { inspector.current?.focus({ preventScroll: true }) }, [edge.id])
  const endpoint = (id: number) => <button onClick={() => select(id)}>
    {graph.nodes.find(node => node.id === id)?.label}
  </button>
  return <div className="inspector" tabIndex={-1} ref={inspector} aria-label="Connection">
    <div className="inspector-top">
      <Icon name="link" />Connection
      <button aria-label="Close" title="Close" onClick={close}><Icon name="close" /></button>
    </div>
    <div className="inspector-body">
      {back}
      <h2 className="endpoints">{endpoint(edge.source)} → {endpoint(edge.target)}</h2>
      <div className="actions connection-actions">
        <span>{typeLabel(edge.type)}</span>
        <button onClick={edit}><Icon name="edit" />Edit</button>
      </div>
      <button onClick={paths}><Icon name="route"/>Find path</button>
      <MoveCloser graph={graph} move={move} source={edge.source} target={edge.target}/>
      {edge.description && <p>{edge.description}</p>}
      <Attributes values={edge.attributes} />
      <hr /><button className="remove" onClick={remove}>Delete connection</button>
    </div>
  </div>
}
