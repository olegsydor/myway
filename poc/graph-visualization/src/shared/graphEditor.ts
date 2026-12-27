import type { GraphEdge, GraphNode, GraphResponse, NodeType } from './types.ts'

export const itemCodes = 'person place organization skill event project hobby story pet'.split(' ')
export const connectionCodes = ('connected_to family met introduced_me_to met_through told_me_about inspired_me ' +
  'worked_at worked_on took_part_in learned studied_at lived_in located_in led_to').split(' ')

export function typeLabel(code: string) {
  return code.charAt(0).toUpperCase() + code.slice(1).replaceAll('_', ' ')
}

type Properties = Record<string, unknown>
export type Detail = { key: string; value: string; original?: string }
export function detailRows(properties: Properties): Detail[] {
  return Object.entries(properties).map(([key, value]) => ({
    original: key, key, value: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
  }))
}

function parseValue(row: Detail, previous: unknown) {
  if (row.original === undefined || typeof previous === 'string') return row.value
  try {
    const value: unknown = JSON.parse(row.value, (_, v) => {
      if (typeof v === 'number' && !Number.isFinite(v)) throw Error()
      return v
    })
    if (typeof value !== typeof previous || (value === null) !== (previous === null)
        || Array.isArray(value) !== Array.isArray(previous)) throw Error()
    return value
  } catch {
    const kind = previous === null ? 'null' : Array.isArray(previous) ? 'array' : typeof previous
    throw Error('Enter a valid JSON ' + kind + ' for “' + row.key + '”.')
  }
}

export function readDetails(rows: Detail[], properties: Properties) {
  const before = new Map(detailRows(properties).map(row => [row.key, row.value]))
  const next = { ...properties }
  const keys = new Set<string>()
  for (const row of rows) {
    const key = row.key.trim()
    if (!key || keys.has(key) || (key !== row.original && Object.hasOwn(properties, key)
        && rows.some(other => other.original === key))) throw Error('Enter a unique key for each detail.')
    keys.add(key)
  }
  for (const key of before.keys()) {
    if (!rows.some(row => row.original === key && row.key === key)) delete next[key]
  }
  for (const row of rows) {
    const key = row.key === row.original ? row.key : row.key.trim()
    const previous = row.original === undefined ? undefined : properties[row.original]
    const value = row.original !== undefined && before.get(row.original) === row.value
      ? previous : parseValue(row, previous)
    Object.defineProperty(next, key, { value, enumerable: true, configurable: true, writable: true })
  }
  return next
}

export type End = 'from' | 'to'
export type Endpoint = { text: string; id?: number }
export type RecordData = GraphNode | GraphEdge
export function endpoint(node?: GraphNode): Endpoint {
  return node ? { text: node.label, id: node.id } : { text: '' }
}
export function draft(graph: GraphResponse, connection: boolean, original?: RecordData, from?: GraphNode) {
  const edge = original && 'source' in original ? original : undefined
  return {
    type: original?.type ?? (connection ? 'connected_to' : 'person'),
    name: original && 'label' in original ? original.label : '',
    description: original?.description ?? '', rows: detailRows(original?.attributes ?? {}),
    from: endpoint(edge ? graph.nodes.find(n => n.id === edge.source) : from),
    to: endpoint(graph.nodes.find(n => n.id === edge?.target)),
  }
}
export type Draft = ReturnType<typeof draft>

export function fields(data: Draft, dictionary: NodeType[], original?: RecordData) {
  const type = dictionary.find(t => t.code === data.type)
  if (!type && data.type !== original?.type) throw Error('Choose an available type.')
  const properties = original && JSON.stringify(data.rows) === JSON.stringify(detailRows(original.attributes))
    ? undefined : readDetails(data.rows, original?.attributes ?? {})
  const patch = {
    ...(data.description !== (original?.description ?? '') ? { description: data.description || null } : {}),
    ...(properties ? { properties } : {}),
    ...(original && 'label' in original && data.name !== original.label ? { display_name: data.name.trim() } : {}),
    ...(original && 'source' in original && data.from.id !== original.source ? { source_node_id: data.from.id } : {}),
    ...(original && 'target' in original && data.to.id !== original.target ? { target_node_id: data.to.id } : {}),
    ...(original && type && original.type !== data.type
      ? 'label' in original ? { node_type_id: type.id } : { edge_type_id: type.id } : {}),
  }
  return { patch, properties: properties ?? {}, typeId: type?.id }
}

export function validateConnection(data: Draft, graph: GraphResponse, editing?: number) {
  const source = data.from.id, target = data.to.id
  if (!source || !target) throw Error('Choose two different items. You can create one here.')
  if (source === target) throw Error('An item can’t connect to itself.')
  const next = new Map<number, number[]>()
  for (const edge of graph.edges) {
    if (edge.id === editing) continue
    if (edge.source === source && edge.target === target && edge.type === data.type)
      throw Error('This connection already exists.')
    if (!next.has(edge.source)) next.set(edge.source, [])
    next.get(edge.source)!.push(edge.target)
  }
  const seen = new Set([target])
  for (const id of seen) {
    if (id === source) throw Error('This would create a cycle.')
    for (const child of next.get(id) ?? []) seen.add(child)
  }
  return { source_node_id: source, target_node_id: target }
}

export function matches(nodes: GraphNode[], text: string) {
  const q = text.trim().toLocaleLowerCase()
  if (!q) return nodes
  const rank = (s: string) => s === q ? 0 : s.startsWith(q) ? 1 : s.includes(' ' + q) ? 2 : 3
  return nodes.filter(n => String(n.id)===q || n.label.toLocaleLowerCase().includes(q))
    .sort((a,b) => rank(a.label.toLocaleLowerCase()) - rank(b.label.toLocaleLowerCase())
      || a.label.localeCompare(b.label, 'uk') || a.id-b.id)
}
