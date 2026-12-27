import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { denseConnections, findDirectedPath, findPathsToStart, findUnconnectedNodeIds, rootPathList } from '../shared/graphAlgorithms'
import { endpoint, type End, type Endpoint } from '../shared/graphEditor'
import { allTypes, filterMap } from '../shared/mapFilters'
import type { GraphNode, GraphResponse } from '../shared/types'
import type { Trace } from './mapPresentation'

type PathForm = { kind:'path'; from:Endpoint; to:Endpoint; active:End; submitted?:boolean }
type View = { kind:'search' | 'free' } | PathForm | {kind:'roots'; target:number; index?:number}
  | {kind:'dense'; index:number}

export function useExploration(graph: GraphResponse, enabled: boolean, fit: (ids:number[])=>void) {
  const [view, setView] = useState<View>({kind:'search'})
  const [hits, highlight] = useState<number[]>([])
  const [filters, filter] = useState(allTypes)
  const visibility = useMemo(()=>filterMap(graph,filters),[graph,filters])
  const [paused, pause] = useState(false)
  const [step, setStep] = useState<number>()
  const [returning, setReturning] = useState(false)
  const target = view.kind==='roots' ? view.target : undefined
  const roots = useMemo(()=>target===undefined ? null : findPathsToStart(graph,target),[graph,target])
  const list = useMemo(()=>roots && target!==undefined ? rootPathList(graph,target) : null,[graph,roots,target])
  const dense = useMemo(()=>denseConnections(graph),[graph])
  const edge = view.kind==='dense' && dense.length ? dense[view.index % dense.length] : undefined
  const free = useMemo(()=>findUnconnectedNodeIds(graph),[graph])
  const path = useMemo(()=>{
    if (view.kind==='roots' && view.index!==undefined) return list?.paths[view.index]
    if (view.kind==='path' && view.submitted && view.from.id!==undefined && view.to.id!==undefined)
      return findDirectedPath(graph,view.from.id,view.to.id)
  },[view,graph,list])
  const selection = useMemo(()=> {
    if (edge) return {nodeIds:[edge.source,edge.target],edgeIds:[edge.id]}
    if (view.kind==='free') return {nodeIds:free.filter(id=>!visibility.hiddenNodes.has(id)),edgeIds:[]}
    return path ?? roots
  },[edge,view.kind,free,visibility,path,roots])
  const hidden = selection ? selection.nodeIds.filter(id=>visibility.hiddenNodes.has(id)).length +
    selection.edgeIds.filter(id=>visibility.hiddenEdges.has(id)).length : 0
  const waiting = hidden>0 && !paused
  const showing = enabled && !waiting
  const trace = useMemo<Trace|null>(()=>{
    if (showing && view.kind==='search' && hits.length)
      return {badges:new Map(hits.map(id=>['n-'+id,'•'])),edges:new Set<string>()}
    if (!showing || !selection) return null
    const badges = new Map<string,string>()
    const edges = new Set<string>()
    // Step i joins item i-1 to item i. Step zero is the starting item alone.
    selection.nodeIds.forEach((id,i)=>{
      if (step===undefined || step===i || step===i+1)
        badges.set('n-'+id,view.kind==='free'?'•':roots && !path?'↑':String(i+1))
    })
    selection.edgeIds.forEach((id,i)=>{
      if (step===undefined || step===i+1) edges.add('e-'+id)
    })
    return {badges,edges,roots:!!roots && !path}
  },[selection,step,showing,roots,path,view.kind,hits])
  // Removing a header chip should never move the camera.
  const headerChange = useRef<typeof filters | null>(null)
  function filterFromHeader(next: typeof filters) {
    headerChange.current = next
    filter(next)
  }
  useLayoutEffect(()=>{
    if (headerChange.current === filters) {
      headerChange.current = null
      return
    }
    if (trace && view.kind!=='free' && view.kind!=='search') fit(Array.from(trace.badges.keys(),id=>Number(id.slice(2))))
  },[trace,fit,view.kind,filters])

  function change(next:View, keepPause=false) {
    setView(next)
    setStep(undefined)
    if (!keepPause) pause(false)
  }
  function choose(node:GraphNode, end?:End) {
    if (view.kind!=='path') return
    const key = end ?? view.active
    change({...view,[key]:endpoint(node),active:key==='from'?'to':'from',submitted:false})
    requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('.explore [data-end='+(key==='from'?'to':'from')+']')?.focus())
  }
  function whole() {
    setStep(undefined)
    if (selection && step===undefined) fit(selection.nodeIds)
  }
  return { view, change, choose, highlight, visibility, filter, filterFromHeader, waiting, hidden, paused:enabled && paused, pause,
    roots, list, path, dense, edge, free, trace, whole, step, setStep, graph, returning, setReturning }
}
