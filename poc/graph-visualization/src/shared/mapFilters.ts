import type { GraphResponse } from './types'

export const allTypes = { item: '', connection: '' }
export type Filters = typeof allTypes

export function filterMap(graph: GraphResponse, filters: Filters) {
  const items = [...new Set(graph.nodes.map(n => n.type))].sort()
  const connections = [...new Set(graph.edges.map(e => e.type))].sort()
  const item = items.includes(filters.item) ? filters.item : ''
  const connection = connections.includes(filters.connection) ? filters.connection : ''
  const hiddenNodes = new Set(graph.nodes.filter(n => item && n.type !== item).map(n => n.id))
  const hiddenEdges = new Set(graph.edges.filter(e => hiddenNodes.has(e.source) || hiddenNodes.has(e.target)
    || (connection && e.type !== connection)).map(e => e.id))
  const count = (total: number, hidden: number) => item || connection ? (total-hidden) + ' of ' + total : total
  const summary = count(graph.nodes.length,hiddenNodes.size) + ' items · ' +
    count(graph.edges.length,hiddenEdges.size) + ' connections'
  return { items, connections, item, connection, hiddenNodes, hiddenEdges, summary }
}

export type Visibility = ReturnType<typeof filterMap>
