import { Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSearchResultNavigation } from './useSearchResultNavigation.ts'
import { compareResults, searchGraph, type GraphSearchResult } from '../shared/graphSearch.ts'
import { typeLabel } from '../shared/graphEditor.ts'
import { allTypes, filterMap, type Filters, type Visibility } from '../shared/mapFilters.ts'
import type { GraphResponse } from '../shared/types'
import { typeColors } from './graphAppearance.ts'
import { Icon } from '../shell/Icon'

type Props = {
  graph: GraphResponse
  onSelect: (result: GraphSearchResult) => void
  visibility?: Visibility
  filter?: (filters: Filters) => void
  free?: number[]
  showFree?: (show: boolean) => void
  fit?: (ids: number[]) => void
  restore?: boolean
  highlight?: (ids:number[])=>void
}

export function GraphSearchPanel({ graph, onSelect, visibility = filterMap(graph, allTypes), filter,
  free, showFree, fit, restore, highlight }: Props) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('All')
  const [open, setOpen] = useState(false)
  const lists = useRef<HTMLDivElement>(null)
  const last = useRef('')
  const [pending, setPending] = useState('')
  const confirmation = useRef<HTMLDivElement>(null)
  const savedScroll = useRef(0)
  useLayoutEffect(()=>{
    if (!pending) return
    confirmation.current?.querySelector('button')?.focus({preventScroll:true})
    confirmation.current?.scrollIntoView({block:'nearest'})
  },[pending])
  function cancelConfirmation() {
    setPending('')
    const list = lists.current
    if (!list) return
    list.querySelector<HTMLButtonElement>('[data-result="'+pending+'"]')?.focus({preventScroll:true})
    list.scrollTop = savedScroll.current
  }
  const matches = useMemo(() => searchGraph(graph, query), [graph, query])
  const isolated = useMemo(() => {
    const ids = new Set(free)
    return graph.nodes.filter(n => ids.has(n.id)).map(n => ({
      kind:'node' as const, id:n.id, title:n.label, detail:typeLabel(n.type)+' · ID '+n.id, matchedIn:[] as string[],
    })).sort(compareResults)
  }, [graph, free])
  const items = useMemo(()=>matches.filter(r => r.kind === 'node'),[matches])
  const types = useMemo(()=>new Map(graph.nodes.map(n=>[n.id,n.type])),[graph])
  useLayoutEffect(()=>{
    highlight?.(open && tab!=='Connections' ? items.map(n=>n.id) : [])
  },[highlight,items,tab,open])
  const tabs = { All:matches, Items:items, Connections:matches.filter(r => r.kind === 'edge') }
  const results = free ? isolated : tabs[tab as keyof typeof tabs]
  const { input, buttons, inputKey, resultKey } = useSearchResultNavigation({
    open: !!free || open, count:results.length, onOpen:()=>setOpen(true), onClose:()=>setOpen(false),
  })
  useLayoutEffect(() => {
    if (!restore) return
    const row = lists.current?.querySelector<HTMLButtonElement>('[data-result="'+last.current+'"]')
    const target = row ?? input.current
    target?.focus({preventScroll:true})
    row?.scrollIntoView({block:'nearest'})
  }, [restore, input])
  function search(value: string) {
    setPending('')
    setQuery(value)
    setOpen(!!value.trim())
    if (lists.current) lists.current.scrollTop = 0
  }
  const { item, connection, hiddenNodes, hiddenEdges } = visibility
  const visibleFree = free?.filter(id => !hiddenNodes.has(id)) ?? []
  function select(label: string, key: keyof Filters, codes: string[]) {
    return <label>{label}
      <select value={visibility[key]} onChange={e=>filter?.({item, connection, [key]:e.target.value})}>
        <option value="">All types</option>
        {codes.map(code=><option key={code} value={code}>{typeLabel(code)}</option>)}
      </select>
    </label>
  }
  return <>
    {free ? <div className="actions">
      <button onClick={()=>showFree?.(false)}>← All results</button>
      <button disabled={!visibleFree.length} onClick={()=>fit?.(visibleFree)}><Icon name="fit"/>Fit results</button>
      <small>{visibleFree.length} of {free.length} visible</small>
    </div> : <>
      <input ref={input} id="react-flow-graph-search" type="search" aria-label="Search map"
        placeholder="Search your map" value={query} onChange={e=>search(e.target.value)}
        onKeyDown={e=>{
          inputKey(e)
          if (e.key==='Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault()
            search(query)
          }
        }}/>
      <div className="search-tabs">{Object.entries(tabs).map(([name, list])=>
        <button key={name} aria-pressed={tab===name} onClick={()=>{
          setTab(name)
          search(query)
        }}>{name} {list.length}</button>)}</div>
      <details className="map-filters" open>
        <summary>Filters{(item || connection) && ' · Active'}</summary>
        <div className="filter-fields">
          {select('Item type','item',visibility.items)}
          {select('Connection type','connection',visibility.connections)}
        </div>
        {(item || connection) && <button onClick={()=>filter?.(allTypes)}>Show all types</button>}
      </details>
      <small>{visibility.summary}</small>
      <button onClick={()=>showFree?.(true)}>Show unconnected items</button>
    </>}
    <hr/>
    {!free && !query.trim() && <>
      <small>{graph.nodes.length ? 'Search names, descriptions, details and connection types.' : 'Your map is empty. Add an item to start.'}</small>
      {graph.nodes.slice(0,3).map(n=><button className="connection" key={n.id} onClick={()=>search(n.label)}>
        <Icon name="search"/>{n.label}</button>)}
    </>}
    {(free || open) && !results.length && <div role="status">{free ? 'No unconnected items.' : <>
      No matches<button onClick={()=>{search(''); input.current?.focus()}}>Clear search</button></>}</div>}
    <div className="navigation-list" ref={lists} key={free?'free':'query'}>
      {(free || open) && results.map((result,i)=>{
        const key = result.kind+'-'+result.id
        const hidden = (result.kind==='node'?hiddenNodes:hiddenEdges).has(result.id)
        const code = result.kind==='node' ? types.get(result.id) : undefined
        const [background,color] = code && Object.hasOwn(typeColors,code) ? typeColors[code] : []
        return <Fragment key={key}><button data-result={key} className="graph-search__result"
          ref={el=>{buttons.current[i]=el}}
          onKeyDown={e=>{
            if (free && (e.key==='Escape' || (i===0 && e.key==='ArrowUp'))) {
              e.preventDefault()
              e.stopPropagation()
              lists.current?.parentElement?.querySelector('button')?.focus()
            } else resultKey(e,i)
          }}
          onClick={()=>{
            last.current=key
            if (hidden) {
              savedScroll.current = lists.current?.scrollTop ?? 0
              setPending(key)
              return
            }
            onSelect(result)
          }}>
          <strong>{result.title}</strong>
          <span className="result-symbol" style={{background,color}}><Icon name={code ?? 'link'}/></span>
          <small>{result.detail.replace(/^(Item|Connection) · /,'')}
            {!free && ' · '+result.matchedIn.map(m=>m==='properties'?'Details':m).join(', ')}</small>
          {hidden && <small className="hidden-match">Hidden by filter</small>}
        </button>
          {hidden && pending===key && <div ref={confirmation} className="filter-confirm"
            role="group" aria-label={'Show all types to view '+result.title+'?'}
            onBlur={e=>{if (!e.currentTarget.contains(e.relatedTarget)) setPending('')}}
            onKeyDown={e=>{
              if (e.key!=='Escape' || e.nativeEvent.isComposing) return
              e.preventDefault()
              e.stopPropagation()
              cancelConfirmation()
            }}>
            <small>Show all types to view this result?</small>
            <div className="actions">
              <button onClick={()=>{
                setPending('')
                filter?.(allTypes)
                onSelect(result)
              }}>Show all types</button>
              <button onClick={cancelConfirmation}>Cancel</button>
            </div>
          </div>}
        </Fragment>
      })}
    </div>
  </>
}
