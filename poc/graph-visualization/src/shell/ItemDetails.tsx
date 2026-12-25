import { Fragment, useLayoutEffect, useRef } from 'react'
import type { GraphNode, GraphResponse } from '../shared/types'
import { Icon } from './Icon'

const typeColors: Record<string, string[]> = {
  "person": [
    "#E2ECF2",
    "#284E69"
  ],
  "place": [
    "#D9EBE0",
    "#39735E"
  ],
  "event": [
    "#F5DECD",
    "#A6532D"
  ],
  "hobby": [
    "#F6E5B8",
    "#89601D"
  ],
  "organization": [
    "#D8EAE9",
    "#35716F"
  ],
  "skill": [
    "#DFEBDD",
    "#497146"
  ],
  "story": [
    "#EBE2F2",
    "#76558A"
  ],
  "project": [
    "#F3DDE1",
    "#994F62"
  ],
  "pet": [
    "#efe0d1",
    "#85583c"
  ]
}

export function ItemDetails({ item, graph, close, edit, connect, branch, paths, remove, selectEdge }: {
  item: GraphNode; graph: GraphResponse; close: () => void; edit: () => void
  connect: () => void; branch: () => void; paths: () => void; remove: () => void
  selectEdge: (id: number) => void
}) {
  const inspector = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { inspector.current?.focus({ preventScroll: true }) }, [item.id])
  const details = Object.entries(item.attributes)
  const links = graph.edges.filter(edge => edge.source === item.id || edge.target === item.id)
  const byId = new Map(graph.nodes.map(node => [node.id, node]))
  return <div className="inspector" tabIndex={-1} ref={inspector} aria-label={item.label}>
    <div className="inspector-top">
      <Icon name={item.type} />{item.type.charAt(0).toUpperCase() + item.type.slice(1)}
      <button aria-label="Close" title="Close" onClick={close}><Icon name="close" /></button>
    </div>
    <h2>{item.label}</h2>
    {item.description && <p>{item.description}</p>}
    <div className="actions">
      <button onClick={edit}><Icon name="edit" />Edit</button>
      <button onClick={connect}><Icon name="link" />Add connection</button>
    </div>
    {details.length > 0 && <>
      <hr /><h3>Details</h3>
      <dl>{details.map(([key, value]) => <Fragment key={key}>
        <dt>{key}</dt><dd>{typeof value === 'string' ? value : JSON.stringify(value)}</dd>
      </Fragment>)}</dl>
    </>}
    <hr /><h3>Connections　<small>{links.length}</small></h3>
    <div className="actions">
      <button onClick={branch}><Icon name="route" />Select branch</button>
      <button onClick={paths}>Paths to start</button>
    </div>
    {links.map(edge => {
      const outgoing = edge.source === item.id
      const other = byId.get(outgoing ? edge.target : edge.source)
      if (!other) return null
      const [background, color] = typeColors[other.type] ?? []
      return <button className="connection" key={edge.id} onClick={() => selectEdge(edge.id)}>
        <span className="symbol" style={{ background, color }}><Icon name={other.type} /></span>
        <span><small>{outgoing ? '→ ' : '← '}{edge.type}</small>{other.label}</span>
        <Icon name="right" />
      </button>
    })}
    <hr /><button className="remove" onClick={remove}>Delete item</button>
  </div>
}
