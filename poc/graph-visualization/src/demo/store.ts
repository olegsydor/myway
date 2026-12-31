import { connectionCodes, draft, itemCodes, typeLabel, validateConnection } from '../shared/graphEditor.ts'
import type { GraphResponse, NodeCreate, EdgeCreate } from '../shared/types.ts'
import type { LayoutDetail } from '../shared/persistentLayouts.ts'

function dictionary(codes: string[]) {
  return codes.map((code, index) => ({ id:index+1, code, name:typeLabel(code) }))
}

const stamp = '2026-12-30T00:00:00.000Z'
export function emptyMap() {
  const graph: GraphResponse = {user_id:0, nodes:[], edges:[], meta:{nodes_count:0,edges_count:0}}
  const layouts: LayoutDetail[] = [{id:1, name:'Main', is_default:true, created_at:stamp, updated_at:stamp,
    positions:[], annotations:[]}]
  return {graph, layouts}
}

// Inputs come from the same validated forms as the personal workspace.
// Return snapshots so unsaved edits never mutate a saved layout.
export function createDemoStore({graph, layouts} = emptyMap()) {
  let nodeId = Math.max(0,...graph.nodes.map(n=>n.id))
  let edgeId = Math.max(0,...graph.edges.map(e=>e.id))
  let layoutId = Math.max(...layouts.map(l=>l.id))
  const done = () => new Response(null,{status:204})
  return (path:string, init:RequestInit = {}):Response => {
    init.signal?.throwIfAborted()
    const method = init.method ?? 'GET'
    const data = init.body ? JSON.parse(String(init.body)) : {}
    const json = Response.json.bind(Response)
    if (method === 'GET') {
      if (path === '/api/graph') return json(graph)
      if (path === '/api/node-types') return json(dictionary(itemCodes))
      if (path === '/api/edge-types') return json(dictionary(connectionCodes))
      if (path === '/api/layouts') return json(layouts)
    }
    const match = /^\/api\/(nodes|edges|layouts)(?:\/(\d+))?(\/workspace)?$/.exec(path)
    if (!match) throw Error('Unavailable in Demo')
    const id = Number(match[2])
    const create = method === 'POST' && !id
    const updated_at = new Date().toISOString()
    if (match[1] === 'layouts') {
      const layout = layouts.find(l=>l.id===id)
      if (layout && method==='GET') return json(layout)
      if (data.name && layouts.some(l=>l.id!==id && l.name===data.name)) throw Error('This name is taken.')
      if (create) {
        const copy = {...data,id:++layoutId,is_default:false,created_at:updated_at,updated_at}
        layouts.push(copy)
        return json(copy)
      }
      if (!layout || new Headers(init.headers).get('X-Layout-Version')!==layout.updated_at) throw Error('Layout changed.')
      if (method==='DELETE' && !layout.is_default) {
        layouts.splice(layouts.indexOf(layout),1)
        return done()
      }
      if (method==='PATCH' || method==='PUT') {
        if (data.is_default) for (const other of layouts) other.is_default=false
        return json(Object.assign(layout,data,{updated_at}))
      }
    }
    if (match[1] === 'nodes') {
      const node = graph.nodes.find(n=>n.id===id)
      if (node && method==='DELETE') {
        if (graph.edges.some(e=>e.source===id || e.target===id)) throw Error('Remove connections first.')
        graph.nodes.splice(graph.nodes.indexOf(node),1)
        graph.meta.nodes_count--
        for (const l of layouts) l.positions=l.positions.filter(p=>p.node_id!==id)
        return done()
      }
      if (create || (node && method==='PATCH')) {
        const input: Partial<NodeCreate> = data
        const type = input.node_type_id ? itemCodes[input.node_type_id-1] : node?.type
        const label = input.display_name ?? node?.label
        if (!type || !label?.trim()) throw Error('Choose a type and enter a name.')
        const next = {id:node?.id ?? ++nodeId, label, type,
          description:input.description === undefined ? node?.description ?? null : input.description,
          attributes:input.properties ?? node?.attributes ?? {}}
        if (node) Object.assign(node,next)
        else {
          graph.nodes.push(next)
          graph.meta.nodes_count++
          for (const l of layouts) {
            const xs=l.positions.map(p=>p.x)
            if (input.placement?.layout_id===l.id) xs.push(input.placement.rightmost_x)
            l.positions.push({node_id:next.id,x:xs.length ? Math.max(...xs)+300 : -70,
              y:l.positions.length ? Math.min(...l.positions.map(p=>p.y)) : -29.5})
          }
        }
        return json({...data,id:next.id})
      }
    }
    if (match[1] === 'edges') {
      const edge = graph.edges.find(e=>e.id===id)
      if (edge && method==='DELETE') {
        graph.edges.splice(graph.edges.indexOf(edge),1)
        graph.meta.edges_count--
        return done()
      }
      if (create || (edge && method==='PATCH')) {
        const input: Partial<EdgeCreate> = data
        const source = input.source_node_id ?? edge?.source
        const target = input.target_node_id ?? edge?.target
        const type = input.edge_type_id ? connectionCodes[input.edge_type_id-1] : edge?.type
        if (!source || !target || !type) throw Error('Choose both items and a connection type.')
        const next = {id:edge?.id ?? edgeId+1, source, target, type,
          description:input.description === undefined ? edge?.description ?? null : input.description,
          attributes:input.properties ?? edge?.attributes ?? {}}
        validateConnection(draft(graph,true,next),graph,edge?.id)
        if (edge) Object.assign(edge,next)
        else {
          graph.edges.push(next)
          graph.meta.edges_count++
          edgeId++
        }
        return json({...data,id:next.id})
      }
    }
    throw Error('Unavailable in Demo')
  }
}
