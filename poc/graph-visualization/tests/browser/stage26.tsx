import 'fake-indexeddb/auto'
import { layoutPoint } from '../../src/react-flow/mapGeometry'
import { AccountContext } from '../../src/auth/accountContext'
import { createRoot } from 'react-dom/client'
import source from '../../../../docs/stages/stage-25/cp7-revision-03.html?raw'
import { ReactFlowGraph } from '../../src/react-flow/ReactFlowGraph'
import { writeViewport } from '../../src/react-flow/workspacePreferences'
import type { GraphResponse } from '../../src/shared/types'
import type { LayoutDetail } from '../../src/shared/persistentLayouts'
import type { AnnotationColor } from '../../src/shared/annotations'
import '../../src/index.css'
import '../../src/App.css'

// Keep preferences and recovery in this document, even when the dev origin is shared.
const preferences = new Map<string, string>()
Object.defineProperty(window, 'localStorage', { value: {
  getItem: (key: string) => preferences.get(key) ?? null,
  setItem: (key: string, value: string) => preferences.set(key, value),
  removeItem: (key: string) => preferences.delete(key),
}})
type Facts = string | [string, string][]
type Sample = {
  N: [string, string, number, number, number, string?, Facts?][]
  E: [number, number, string, string?, Facts?][]
  bands: string[]
  rels: string[]
  types: string[]
}
const literal = source.match(/^const \{N,E,.*?\}=(.*)$/m)
if (!literal) throw Error('Missing Revision 03 sample')
const { N, E, bands, rels, types }: Sample = JSON.parse(literal[1]!)
function facts(value?: Facts) {
  if (!value) return {}
  if (Array.isArray(value)) return Object.fromEntries(value)
  const at = value.indexOf(' · ')
  return at < 0 ? { Note: value } : { [value.slice(0, at)]: value.slice(at + 3) }
}
let graph: GraphResponse = {
  user_id: 2602,
  nodes: N.map(([label, type, , , , description, details], i) => ({
    id: i + 1, label, type: type === 'org' ? 'organization' : type,
    description: description ?? null, attributes: facts(details),
  })),
  edges: E.map(([from, to, type, description, details], i) => ({
    id: i + 1, source: from + 1, target: to + 1, type: type.toLowerCase().replaceAll(' ', '_'),
    description: description ?? null, attributes: facts(details),
  })),
  meta: { nodes_count: N.length, edges_count: E.length },
}
// Revision 03 defines these shapes outside the sample literal. Preserve source inks
// separately from the supported medium fill and palette of the layout API.
const palette: Record<string, AnnotationColor> = {
  '#beaeda': 'purple', '#96c7b0': 'green', '#8db7dc': 'blue', '#b7bbb3': 'gray',
  '#e4ba8c': 'yellow', '#a6cbc2': 'green', '#edc47e': 'yellow',
}
const areas = [
  ...bands.map((name, i) => ({
    name, x: -2690, y: [-3000, -2100, -1200, 1180, 2170][i]! - 225, width: 9840, height: 810,
    ink: Object.keys(palette)[i]!,
  })),
  { name: 'Фотографія', x: 7810, y: -2680, width: 1510, height: 5370, ink: '#a6cbc2' },
  { name: 'Львівські вечори', x: 242, y: 110, width: 946, height: 142, ink: '#a6cbc2' },
  { name: 'Фотолабораторія', x: 720, y: 303, width: 470, height: 314, ink: '#edc47e' },
]
if (N.length !== 610 || E.length !== 649 || areas.length !== 8 ||
    E.some(([a, b, label]) => !N[a] || !N[b] || !rels.includes(label))) throw Error('Unexpected Revision 03 data')
const stamp = '2026-12-24T00:00:00Z'
const main: LayoutDetail = {
  id: 1, name: 'Main', is_default: true, created_at: stamp, updated_at: stamp,
  positions: N.map(([, , x, y], i) => ({ node_id: i + 1, ...layoutPoint(x, y) })),
  annotations: areas.map(({ ink, ...area }, i) => ({
    ...area, id: '00000000-0000-4000-8000-00000000000' + (i + 1),
    kind: i === 7 ? 'ellipse' : 'rectangle', description: '', color: palette[ink]!, fill: 'medium', border: 'thin',
  })),
}
// Optional small in-memory samples for search boundaries. Keep the default CP4
// fixture read-only and the Revision 03 graph unchanged.
const sample = new URLSearchParams(location.search)
const roots = Number(sample.get('roots'))
const small = sample.has('size') || sample.has('roots')
if (small) {
  const size = roots ? roots+1 : Number(sample.get('size'))
  graph.nodes = graph.nodes.slice(0,size)
  graph.edges = roots ? graph.nodes.slice(1).map(n=>({
    id:n.id,source:n.id,target:1,type:'met',description:null,attributes:{},
  })) : graph.edges.filter(e=>e.source<=size && e.target<=size)
  main.positions = main.positions.slice(0,size)
  main.annotations = []
  graph.meta = {nodes_count:graph.nodes.length,edges_count:graph.edges.length}
}
if (sample.has("aikido")) {
  graph.nodes = ["Тренування","Семінар","Подорож","Зустріч"].map((label,i)=>({
    id:i+1,label,type:["event","place","person","event"][i]!,description:null,attributes:{},
  }))
  graph.edges = [{id:1,source:1,target:2,type:"met",description:null,attributes:{}}]
  graph.meta = {nodes_count:4,edges_count:1}
  main.positions = [[240,310],[490,310],[635,395],[795,250]].map(([x,y],i)=>({node_id:i+1,...layoutPoint(x!,y!)}))
  main.annotations = ["Айкідо","Спільні заняття","Спільні заняття",undefined,
    "Дуже довга українська назва області для перевірки перенесення слів та читабельності на невеликому екрані"].map((name,i)=>({
    id:"00000000-0000-4000-8000-00000000000"+(i+1),kind:i===1?"ellipse":"rectangle",
    x:i?130+(i-1)*230:110,y:i?530:185,width:i?200:520,height:i?110:270,
    color:i===1?"yellow":"green",fill:"medium",border:"thin",name,
  }))
  main.annotations.push({id:"00000000-0000-4000-8000-000000000006",kind:"text",x:160,y:380,
    text:"Зал № 2",color:"gray",size:"medium"})
}
const scope = 'myway:stage26:revision03'
const scale = innerWidth / 1440
const height = innerHeight / scale
const zoom = sample.has("aikido") && sample.has("overview") ? .08 : Math.min(1, (height - 205) / 665)
writeViewport(scope, 1, {
  x: scale * (720 - 715 * zoom), y: scale * ((height - 12) / 2 - 440 * zoom), zoom: scale * zoom,
})
const json = (value: unknown, status = 200) => Response.json(value, { status })
let rejectNextSave = new URLSearchParams(location.search).has('failSave')
// In-memory layouts for the CP6 demo. Browser integration against PostgreSQL
// uses the real application entry, never this fixture.
const arrangements = new Map([[1,main]])
let nextLayout = 2
let partialTypes = small && sample.has("partialTypes")
const nativeFetch = window.fetch.bind(window)
window.fetch = async (input, init) => {
  const request = new Request(input, init)
  const { pathname, origin } = new URL(request.url)
  if (origin !== location.origin) throw Error('External request blocked')
  if (!/^\/api(\/|$)/.test(pathname)) return nativeFetch(request)
  const path = pathname.slice(4)
  if (request.method === 'GET') {
    if (path === '/node-types') return json(types.map((name, i) => ({ id: i + 1, code: name.toLowerCase(), name })))
    if (path === '/edge-types' && partialTypes) {
      partialTypes = false
      return json([{id:2,code:'family',name:'Family'},{id:14,code:'located_in',name:'Located in'}])
    }
    if (path === '/edge-types') return json(rels.map((name, i) => ({ id: i + 1, code: name.toLowerCase().replaceAll(' ', '_'), name })))
    if (path === '/graph') return json(graph)
    if (path === '/layouts') return json([...arrangements.values()])

  }
  if (small && path==='/nodes' && request.method==='POST') {
    const data = await request.json()
    const id = Math.max(0,...graph.nodes.map(n=>n.id))+1
    const node = { id, label:data.display_name, description:data.description,
      attributes:data.properties, type:types[data.node_type_id-1]!.toLowerCase() }
    for (const l of arrangements.values()) l.positions.push({node_id:id,x:Math.max(-370,...l.positions.map(p=>p.x))+300,y:0})
    graph = {...graph,nodes:[...graph.nodes,node],meta:{...graph.meta,nodes_count:graph.nodes.length+1}}
    return json({id,...data},201)
  }
  if (small && path.startsWith('/nodes/') && request.method==='DELETE') {
    const id = Number(path.split('/')[2])
    if (graph.edges.some(e=>e.source===id || e.target===id)) return json({},409)
    const nodes = graph.nodes.filter(n=>n.id!==id)
    graph = {...graph,nodes,meta:{...graph.meta,nodes_count:nodes.length}}
    for (const l of arrangements.values()) l.positions = l.positions.filter(p=>p.node_id!==id)
    return new Response(null,{status:204})
  }
  if (path==='/layouts' && request.method==='POST') {
    const data = await request.json()
    if ([...arrangements.values()].some(l=>l.name===data.name)) return json({detail:'This name is taken.'},409)
    const layout = {...data,id:nextLayout++,is_default:false,created_at:stamp,updated_at:stamp}
    arrangements.set(layout.id,layout)
    return json(layout,201)
  }
  const layout = path.startsWith('/layouts/') && arrangements.get(Number(path.split('/')[2]))
  if (layout) {
    if (request.method==='GET') return json(layout)
    if (request.headers.get('X-Layout-Version')!==layout.updated_at) return json({detail:'Version changed'},412)
    if (request.method==='DELETE' && !layout.is_default) {
      arrangements.delete(layout.id)
      return new Response(null,{status:204})
    }
    if (request.method==='PATCH' || request.method==='PUT') {
      if (request.method==='PUT' && rejectNextSave) {
        rejectNextSave=false
        return json({detail:'Fixture save failure'},503)
      }
      const data = await request.json()
      if (data.is_default) for (const other of arrangements.values()) other.is_default=false
      if (data.name && [...arrangements.values()].some(l=>l.id!==layout.id && l.name===data.name))
        return json({detail:'This name is taken.'},409)
      Object.assign(layout,data,{updated_at:new Date().toISOString()})
      return json(layout)
    }
  }
  return json({ detail: 'Unavailable in the isolated sample' }, 400)
}
const root = createRoot(document.getElementById('root')!)
// Reopen the same in-memory workspace without sharing data across tabs or reloads.
let generation = 0
function renderSample() {
  root.render(<AccountContext.Provider key={generation} value={{ openAccount: () => document.querySelector<HTMLDialogElement>('#sample-profile')?.showModal() }}>
    <dialog id="sample-profile"><p>Nadia K · Isolated sample account</p>
      <form method="dialog"><button>Close</button></form>
    </dialog>
    <ReactFlowGraph profileName="Nadia K" graph={graph} recoveryScope={scope} onGraphChanged={async () => renderSample()} />
  </AccountContext.Provider>)
}
function reopenSample() { generation++; renderSample() }
reopenSample()
window.addEventListener('stage26-reopen', reopenSample)
import.meta.hot?.dispose(() => {
  window.removeEventListener('stage26-reopen', reopenSample)
  root.unmount()
})
