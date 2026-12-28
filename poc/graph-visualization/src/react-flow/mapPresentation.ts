import type { ReactFlowEdge, ReactFlowEdgeData, ReactFlowNode } from './adapter'

export type Trace = { badges: Map<string, string>; edges: Set<string>; roots?: boolean }
type Group = { nodeIds: ReadonlySet<string>; anchorId?: string }

// Keep geometry, selection decoration and z-order out of the saved workspace.
export function mapPresentation(nodes: ReactFlowNode[], edges: ReactFlowEdge[], trace: Trace | null,
  group: Group | null, locked: boolean, annotating: boolean) {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const incoming = new Map<string, ReactFlowEdge[]>()
  const outgoing = new Map<string, number>()
  for (const edge of edges) {
    const list = incoming.get(edge.target) ?? []
    list.push(edge)
    incoming.set(edge.target, list)
    outgoing.set(edge.source, (outgoing.get(edge.source) ?? 0) + 1)
  }
  const ports = new Map<string, number>()
  const parallel = new Set<string>()
  for (const list of incoming.values()) {
    if (list.length < 2) continue
    list.sort((a,b) => (byId.get(a.source)?.position.y ?? 0) - (byId.get(b.source)?.position.y ?? 0))
    const seen = new Set<string>()
    for (const [i, edge] of list.entries()) {
      ports.set(edge.id, 24*(i/(list.length-1)-.5))
      if (seen.has(edge.source)) parallel.add(edge.source + ':' + edge.target)
      seen.add(edge.source)
    }
  }
  const ordinary = !annotating && !group && !trace
  const connection = ordinary && edges.find(e => e.selected)
  const item = ordinary && !connection && nodes.find(n => n.selected)
  const badges = new Map(annotating || group ? [] : trace?.badges)
  const lines = edges.map(edge => {
    let tone: ReactFlowEdgeData['tone']
    const selected = !!connection && edge.id === connection.id
    if (annotating) tone = undefined
    else if (group) tone = group.nodeIds.has(edge.source) && group.nodeIds.has(edge.target) ? 'incoming' : 'muted'
    else if (trace) tone = !trace.edges.has(edge.id) ? 'muted' : trace.roots ? 'roots' : 'outgoing'
    else if (selected) {
      badges.set(edge.source, '1')
      badges.set(edge.target, '2')
      tone = 'outgoing'
    } else if (connection) tone = 'muted'
    else if (item && edge.source === item.id) {
      tone = 'outgoing'
      badges.set(edge.target, '→')
    } else if (item && edge.target === item.id) {
      tone = 'incoming'
      badges.set(edge.source, '←')
    }
    return { ...edge, selected, zIndex: tone && tone !== 'muted' ? 1 : 0,
      data: edge.data && { ...edge.data, tone, port: ports.get(edge.id),
        parallel: parallel.has(edge.source + ':' + edge.target), dense: (outgoing.get(edge.source) ?? 0) >= 20 } }
  })
  const cards = nodes.map(node => {
    const member = !annotating && group?.nodeIds.has(node.id)
    const badge = member ? group?.anchorId ? '↳' : '✓' : badges.get(node.id)
    return { ...node, zIndex:member ? 3 : node.zIndex, selected: !annotating && (group ? group.anchorId === node.id : node.selected),
      draggable: locked || annotating ? false : group ? !!member : node.draggable,
      data: { ...node.data, badge, member } }
  })
  return { cards, lines }
}
