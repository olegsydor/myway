import { allTypes } from '../shared/mapFilters'
import { useLayoutEffect, useMemo, useRef } from 'react'
import type { GraphPath } from '../shared/graphAlgorithms'
import { typeLabel } from '../shared/graphEditor'
import type { GraphNode } from '../shared/types'
import type { useExploration } from './useExploration'
import { EditorPicker } from '../shell/EditorPicker'
import { Icon } from '../shell/Icon'
import './exploration.css'

type Exploration = ReturnType<typeof useExploration>
export function PathPanel({ nav, item, close }: { nav:Exploration; close:()=>void; item:(id:number)=>void }) {
  const {graph,view,change,choose,path,roots,list,dense,edge,waiting,hidden,paused,whole,step,setStep} = nav
  const nodes = useMemo(()=>new Map(graph.nodes.map(n=>[n.id,n])),[graph])
  const edges = useMemo(()=>new Map(graph.edges.map(e=>[e.id,e])),[graph])
  const overview = useRef<HTMLButtonElement>(null)
  useLayoutEffect(()=>{
    if (paused) overview.current?.focus({preventScroll:true})
  },[paused])
  const scroll = useRef<HTMLDivElement>(null)
  const last = useRef<number | undefined>(undefined)
  useLayoutEffect(()=>{
    if (view.kind==='roots' && !path && last.current!==undefined) {
      scroll.current?.querySelectorAll('button')[last.current]?.focus({preventScroll:true})
    }
  },[view,path])
  function rows(route:GraphPath) {
    return <div className="navigation-list" key={route.edgeIds.join('-')}>
      {route.nodeIds.map((id,i)=>{
        const link = edges.get(route.edgeIds[i-1])
        return <button key={id} className="connection" aria-pressed={step===i} data-step={i} data-edge={link?.id}
          onClick={()=>{setStep(i)}}>
          <span className="symbol">{i+1}</span>
          <span><small>{link?'→ '+typeLabel(link.type):'Start'}</small>{nodes.get(id)?.label}</span>
        </button>
      })}
    </div>
  }
  const consent = waiting ? <div className="editor-notice">
    {hidden} hidden by filter
    {view.kind==='dense' ? <button onClick={()=>nav.filter(allTypes)}>Show all types</button>
      : <button onClick={()=>nav.pause(true)}>Temporarily pause filters</button>}
  </div> : paused && <small>Filters paused for paths</small>
  if (view.kind==='dense') {
    if (!edge) return <small>No connections.</small>
    const index = dense.indexOf(edge)
    const move = (delta:number)=>change({kind:'dense',index:(index+dense.length+delta)%dense.length})
    return <>
      <div className="actions">
        <button onClick={()=>move(-1)}>Previous</button><small>{index+1} of {dense.length}</small>
        <button onClick={()=>move(1)}>Next</button>
      </div>
      <h2>{typeLabel(edge.type)}</h2>
      {consent}
      {(['From','To'] as const).map(key=>{
        const id = key==='From'?edge.source:edge.target
        return <button key={key} className="connection" disabled={waiting} onClick={()=>item(id)}>
          <span><small>{key} · ID {id}</small>{nodes.get(id)?.label}</span><Icon name="right"/>
        </button>
      })}
    </>
  }
  return <>
    {view.kind==='path' && <>
      <small>Type a name or click a card on the map to fill the highlighted field.</small>
      {(['from','to'] as const).map(end=><EditorPicker key={end} label={end==='from'?'From':'To'}
        end={end} nodes={graph.nodes} value={view[end]}
        activate={()=>{if (view.active!==end) change({...view,active:end},true)}}
        choose={(node:GraphNode)=>choose(node,end)}
        change={value=>change({...view,[end]:value,submitted:false,active:end})}/>)}
      <div className="actions">
        <button className="primary" onClick={()=>change({...view,submitted:true})}>Find path</button>
        <button onClick={close}>Cancel</button>
      </div>
      {view.submitted && !path && <div role="status">
        {view.from.id===undefined?'Choose a starting item.':view.to.id===undefined?'Choose a destination.':'No path in this direction.'}
      </div>}
    </>}
    {view.kind==='roots' && roots && list && <>
      {path ? <button onClick={()=>change({kind:'roots',target:view.target},true)}>← Back to paths</button>
        : <>
          <h2>{nodes.get(view.target)?.label}</h2>
          <div className="actions">
            <button ref={overview} disabled={waiting} onClick={whole}>Fit paths</button>
            <button onClick={()=>item(view.target)}>Back to item</button>
          </div>
          <small>{roots.nodeIds.length} items · {roots.edgeIds.length} connections</small>
          <div>{list.more?'First 24 paths shown. More paths exist.':list.paths.length+(list.paths.length===1?' path':' paths')}</div>
        </>}
      <div ref={scroll} className="navigation-list" hidden={!!path || waiting}>
        {list.paths.map((route,i)=><button className="connection" key={i} onClick={()=>{
          last.current=i
          change({...view,index:i},true)
        }}>
          <span><small>Path {i+1} · {route.edgeIds.length} steps</small>
            {route.nodeIds.map(id=>nodes.get(id)?.label).join(' → ')}</span><Icon name="right"/>
        </button>)}
      </div>
    </>}
    {consent}
    {path && !waiting && <>
      <hr/><div className="actions">
        <small>{path.edgeIds.length} connection{path.edgeIds.length===1?'':'s'}</small>
        <button ref={overview} className="outline" onClick={whole}><Icon name="fit"/>Show whole path</button>
      </div>
      {rows(path)}
    </>}
  </>
}
