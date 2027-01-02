import {inDemo} from "../demo/mode.ts"
import { MoveCloser, type Closer } from "./MoveCloser"
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { createEdge, createNode, updateEdge, updateNode } from '../shared/api'
import type { GraphNode, GraphResponse, NodeCreate, NodeType } from '../shared/types'
import { connectionCodes, draft, endpoint, fields, itemCodes, typeLabel, validateConnection,
  type Draft, type End, type RecordData } from '../shared/graphEditor'
import { planLimitMessage } from '../auth/entitlements'
import { EditorPicker } from './EditorPicker'
import { Icon } from './Icon'
import { HelpDialog } from './HelpDialog'
import './graphEditor.css'

export type Session = { connection: boolean; original?: RecordData; from?: GraphNode; type?: string }
export type EditorActions = { guard: (done: () => void, keep?: () => void) => void; focus: () => void; cancel: () => void; pick: (node: GraphNode) => boolean }
type Props = {
  ref: Ref<EditorActions>
  move?: Closer
  session: Session
  graph: GraphResponse
  items: NodeType[]
  connections: NodeType[]
  reloadTypes: () => void
  placement?: NodeCreate['placement']
  limit: boolean
  busy: boolean
  setBusy: (busy: boolean) => void
  refresh: (newId?: number) => Promise<void>
  finish: (viewId?: number, saved?: boolean) => void
}
type Nested = { end: End; initial: string; name: string; type: string }

function ItemType({ codes, value, change }: { codes:string[]; value:string; change:(code:string)=>void }) {
  return <label>Item type<select value={value} onChange={e=>change(e.target.value)}>
    {codes.map(code=><option key={code} value={code}>{typeLabel(code)}</option>)}
  </select></label>
}

function validateName(value: string) {
  if (!value.trim() || [...value.trim()].length > 255) throw Error('Enter a name of 1–255 characters.')
  return value.trim()
}

export function GraphEditor({ ref, session, graph, items, connections, reloadTypes, placement,
  limit, busy, setBusy, refresh, finish, move }: Props) {
  const { original, connection } = session
  const [base, setBase] = useState(() => {
    const value = draft(graph, connection, original, session.from)
    return { ...value, type: session.type ?? value.type }
  })
  const [choosing, setChoosing] = useState(connection && !original)
  const [data, setData] = useState(base)
  const [nested, setNested] = useState<Nested | null>(null)
  const [help, setHelp] = useState<HTMLElement | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pair, setPair] = useState<Draft>()
  const [last, setLast] = useState<{id:number; name:string}>()
  const [retry, setRetry] = useState<(() => Promise<void>) | null>(null)
  const pending = useRef(false)
  const end = useRef<End>(!original && base.from.id ? 'to' : 'from')
  const root = useRef<HTMLDivElement>(null)
  const modal = useRef<HTMLDialogElement>(null)
  const confirm = useRef<HTMLDialogElement>(null)
  const decision = useRef<{done: () => void; keep?: () => void} | null>(null)
  const lastField = useRef<HTMLElement | null>(null)
  const newDetail = useRef<number | null>(null)
  // Focus in the commit that adds the row. A later frame can steal focus
  // back from Value after the user has already moved there.
  useLayoutEffect(()=>{
    const index = newDetail.current
    if (index === null) return
    newDetail.current = null
    root.current?.querySelectorAll<HTMLInputElement>('[aria-label=Key]')[index]?.focus()
  }, [data.rows.length])
  const dirty = JSON.stringify(data) !== JSON.stringify(base)
  const nestedDirty = nested && (nested.initial !== nested.name || nested.type !== 'person')
  const locked = busy || !!retry
  const dictionary = connection ? connections : items
  const allowed = connection ? connectionCodes : itemCodes
  const codes = allowed.filter(code=>dictionary.some(t=>t.code===code))
  const incomplete = codes.length < allowed.length
  const itemTypes = itemCodes.filter(code=>items.some(t=>t.code===code))
  const title = connection ? original ? 'Edit connection' : 'Add a connection'
    : original ? 'Edit item' : 'Add an item'
  const action = original ? 'Save changes' : connection ? 'Add connection' : 'Add item'

  function change(values: Partial<Draft>) {
    setData(current=>({...current,...values}))
    setError('')
  }
  function focus(field: End | 'name') {
    const input = root.current?.querySelector<HTMLInputElement>('[data-end="'+field+'"]')
    if (input && !input.closest('[hidden]') && !document.querySelector('dialog[open]')) input.focus()
  }
  useLayoutEffect(()=>{
    if (connection && !choosing) root.current?.querySelector<HTMLButtonElement>('.choice')?.focus()
    else focus(connection ? end.current : 'name')
  }, [connection, choosing, base])
  useLayoutEffect(()=>{
    const dialog = modal.current
    if (nested && dialog && !dialog.open) {
      dialog.showModal()
      dialog.querySelector('input')?.focus()
    }
    if (!nested && dialog?.open) dialog.close()
  }, [nested])
  useLayoutEffect(()=>{
    if (!error || busy) return
    root.current?.querySelector<HTMLElement>('.editor-error')?.focus()
  }, [error, busy])
  useEffect(()=>{
    if (inDemo || (!dirty && !nestedDirty && !busy)) return
    const warn = (e: BeforeUnloadEvent)=>{ e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return ()=>window.removeEventListener('beforeunload', warn)
  }, [dirty, nestedDirty, busy])

  function guard(done: () => void, keep?: () => void) {
    if (locked || decision.current) return keep?.()
    if (!(nested ? nestedDirty : dirty)) return done()
    decision.current = {done,keep}
    confirm.current?.showModal()
  }
  function refocus() {
    if (lastField.current?.isConnected) lastField.current.focus()
    else if (nested) modal.current?.querySelector('input')?.focus()
    else focus(connection ? end.current : 'name')
  }
  function decide(discard: boolean) {
    const action = decision.current
    decision.current = null
    confirm.current?.close()
    if (discard) action?.done()
    else {
      action?.keep?.()
      requestAnimationFrame(refocus)
    }
  }
  function cancel() {
    guard(()=>{
      if (nested) {
        setNested(null)
        setError('')
        requestAnimationFrame(()=>focus(nested.end))
      } else finish(original && !connection ? original.id : undefined)
    })
  }
  function pick(node: GraphNode, field = end.current) {
    if (!choosing) return false
    if (locked || nested) return true
    change({ [field]:endpoint(node) })
    end.current = field === 'from' && !data.to.id ? 'to' : field
    focus(end.current)
    return true
  }
  useImperativeHandle(ref, ()=>({ cancel, pick, guard, focus:refocus }))

  async function submit() {
    if (pending.current || locked) return
    pending.current = true
    setBusy(true)
    setError('')
    setNotice('')
    if (!nested) setPair(undefined)
    try {
      const input = nested ? { ...draft(graph,false), name:nested.name, type:nested.type } : data
      const edge = !nested && connection
      const record = nested ? undefined : original
      const rows = input.rows.filter(row => row.original !== undefined || row.key.trim() || row.value !== '')
      if (rows.some(row => row.original === undefined && !row.key.trim())) {
        throw Error('Enter a key for each detail that has a value.')
      }
      const { patch, properties, typeId } = fields({...input, rows}, edge ? connections : items, record)
      const description = input.description || null
      let created: number | undefined
      if (edge) {
        const ends = validateConnection(data, graph, record?.id)
        if (record) await updateEdge(record.id, patch)
        else await createEdge({...ends, edge_type_id:typeId!, description, properties})
      } else {
        const name = validateName(input.name)
        if (record) await updateNode(record.id, patch)
        else created = (await createNode({display_name:name, node_type_id:typeId!, description, properties, placement})).id
      }
      // A confirmed write must never be retried if a subsequent read fails.
      async function readBack() {
        setBusy(true)
        try {
          await refresh(created)
          setRetry(null)
          setError('')
          if (nested) {
            change({[nested.end]:{id:created,text:nested.name.trim()}})
            setNested(null)
            setNotice('Item created. It will stay on the map if you cancel this connection.')
            requestAnimationFrame(()=>focus(nested.end))
          } else if (original) finish(connection ? undefined : original.id, true)
          else {
            const next = {...draft(graph,connection),type:data.type,from:data.from}
            end.current = 'to'
            setBase(next)
            setData(next)
            if (connection) setPair(data)
            if (created) setLast({id:created, name:data.name.trim()})
            else setNotice(inDemo ? 'Saved in this tab only' : 'Saved across all layouts')
            root.current?.querySelector('.editor-body')?.scrollTo(0,0)
          }
        } catch {
          setError('Saved, but the map could not be refreshed.')
          setRetry(()=>readBack)
        } finally { setBusy(false) }
      }
      await readBack()
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not save. Please try again.'
      setError(planLimitMessage(e) ?? message)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function picker(field: End) {
    return <EditorPicker label={field==='from'?'From':'To'} end={field} value={data[field]} nodes={graph.nodes}
      activate={()=>{end.current=field}} change={value=>change({[field]:value})}
      choose={(node: GraphNode)=>pick(node,field)} create={()=>{
        const name = data[field].text.trim()
        setError('')
        setNested({end:field,name,initial:name,type:'person'})
      }}/>
  }

  // The last confirmed pair belongs to the empty continuation form only.
  const savedPair = dirty ? undefined : pair
  const added = !error && last
  const issue = error && <div className="editor-error" tabIndex={-1} role="alert">{error}
    {retry && <button type="button" disabled={busy} onClick={()=>void retry()}>Retry refresh</button>}</div>
  const noTypes = <button type="button" onClick={reloadTypes}>Retry loading types</button>
  return <div ref={root} onFocusCapture={e=>{
    if (e.target.matches('input,textarea,select,.choice')) lastField.current = e.target
  }} className="inspector graph-editor" aria-label={title}>
    <div className="inspector-top"><Icon name={connection?'link':'person'}/>{title}
      <button type="button" aria-label="Close" disabled={locked} onMouseDown={e=>e.preventDefault()} onClick={cancel}><Icon name="close"/></button>
    </div>
    <form onSubmit={e=>{e.preventDefault(); void submit()}} onKeyDown={e=>{
      if (e.key==='Enter' && (e.repeat || e.nativeEvent.isComposing)) e.preventDefault()
    }}>
      <div className="editor-body">
        {notice && <div className="editor-notice" role="status">{notice}</div>}
        {!connection && !original && <div className={added ? 'editor-notice item-added' : undefined}>
          <div role="status" aria-atomic="true">
            {added && <span key={added.id}>
              <strong title={added.name}>Item added · {added.name}</strong>
              <span>{inDemo ? 'Saved in this tab only' : 'Saved in all layouts'}</span>
            </span>}
          </div>
          {added && <div className="item-actions">
            <button type="button" disabled={locked} className="outline" onClick={()=>guard(()=>finish(added.id))}>View item</button>
            <button type="button" disabled={locked} onClick={cancel}>Done</button>
          </div>}
        </div>}
        <fieldset disabled={locked}>
          {connection && !choosing && <>
            <h2 className="endpoints">{data.from.text} → {data.to.text}</h2>
            <button type="button" className="outline" onClick={()=>setChoosing(true)}>Change endpoints</button>
          </>}
          {choosing && <>
            <small>{graph.nodes.length<2 ? 'Choose two different items. You can create one here.' :
              'Type a name or select an item on the map.'}</small>
            {picker('from')}{picker('to')}
            {data.from.id && data.from.id===data.to.id && <div role="alert">An item can’t connect to itself.</div>}
          </>}
          {connection && (original || !savedPair) && <MoveCloser graph={graph} move={move} editing={!!original}
            source={data.from.id} target={data.to.id}
            pending={!original || data.from.id!==base.from.id || data.to.id!==base.to.id}/>}
          {connection && !original && savedPair && <MoveCloser graph={graph} move={move}
            source={savedPair.from.id} target={savedPair.to.id}/>}
          {connection ? <EditorPicker label="Connection type" value={data.type} codes={codes} choose={(type: string)=>change({type})}/>
            : <ItemType value={data.type} codes={codes} change={type=>change({type})}/>}
          {incomplete && <div role="status">
            <small>Some types are unavailable. </small>{noTypes}
          </div>}
          {!connection && <><label>Name<input data-end="name" value={data.name} onChange={e=>change({name:e.target.value})}/></label>
            {!original && limit && <small>Item limit reached.</small>}</>}
          <label>Description<textarea data-filled={!!data.description || undefined} className={connection ? "connection-description" : undefined} value={data.description} onChange={e=>change({description:e.target.value})}/></label>
          <div className="detail-title">Details</div>
          {data.rows.map((row,i)=>{
            const previous = row.original === undefined ? undefined : original?.attributes[row.original]
            const json = previous !== undefined && typeof previous !== 'string'
            const update = (part: Partial<typeof row>)=>change({rows:data.rows.map((r,j)=>j===i?{...r,...part}:r)})
            const value = { value:row.value, placeholder:'Value', 'aria-label':json?'Edit value (JSON)':'Value',
              onChange:(e: {target:{value:string}})=>update({value:e.target.value}) }
            return <div className={'detail-pair'+(json?' json':'')} key={i}>
              <input aria-label="Key" placeholder="Key" value={row.key} onChange={e=>update({key:e.target.value})}/>
              {json ? <label>Edit value (JSON)<textarea {...value}/></label> : <input {...value}/>}
              <button type="button" aria-label="Remove detail" title="Remove detail" onClick={()=>change({rows:data.rows.filter((_,j)=>i!==j)})}>×</button>
            </div>
          })}
          <button className="outline" type="button" onClick={()=>{
            newDetail.current = data.rows.length
            change({rows:[...data.rows,{key:'',value:''}]})
          }}>+ Add detail</button>
          <small className="editor-scope">{inDemo ? 'All layouts in this tab only' : 'Changes apply to all layouts'}</small>
        </fieldset>
        {!nested && issue}
      </div>
      <div className="editor-buttons">
        <button className="primary" disabled={locked || (!original && !connection && limit) ||
          !codes.includes(data.type) || (connection && (!data.from.id || !data.to.id || data.from.id===data.to.id))}>{action}</button>
        <button type="button" disabled={locked} onMouseDown={e=>e.preventDefault()} onClick={cancel}>Cancel</button>
      </div>
    </form>
    <dialog className="nested-editor" ref={modal} onCancel={e=>{e.preventDefault();cancel()}}>
      {nested && <>
        <div className="nested-header"><h3>Create item for {nested.end==='from'?'From':'To'}</h3>
        <button className="nested-help" aria-label="Help" onMouseDown={e=>e.preventDefault()}
          onClick={e=>setHelp(document.activeElement instanceof HTMLElement ? document.activeElement : e.currentTarget)}><Icon name="help"/></button>
        <button type="button" aria-label="Close" disabled={locked} onClick={cancel}><Icon name="close"/></button></div>
        <form onSubmit={e=>{e.preventDefault();void submit()}} onKeyDown={e=>{if (e.key==="Enter" && (e.repeat || e.nativeEvent.isComposing)) e.preventDefault()}}>
          <div className="editor-body"><fieldset disabled={locked}>
            <label>Name<input value={nested.name} onChange={e=>setNested({...nested,name:e.target.value})}/></label>
            <ItemType value={nested.type} codes={itemTypes} change={type=>setNested({...nested,type})}/>
            {!items.length && noTypes}
            <div className="editor-hint">{limit?'Item limit reached. Choose an existing item.':'This item stays on the map even if you cancel the connection.'}</div>
          </fieldset>
          {issue}</div>
          <div className="editor-buttons"><button className="primary" disabled={locked || limit || !itemTypes.includes(nested.type)}>Create item</button>
            <button type="button" disabled={locked} onMouseDown={e=>e.preventDefault()} onClick={cancel}>Cancel</button></div>
        </form>
      </>}
    </dialog>
    <HelpDialog initial="edit" open={!!help} returnFocus={help} onClose={()=>setHelp(null)}/>
    <dialog ref={confirm} aria-labelledby="discard-title" aria-describedby="discard-message"
      onCancel={e=>{e.preventDefault(); decide(false)}}>
      <h3 id="discard-title">Discard unsaved changes?</h3>
      <p id="discard-message">You have unsaved changes. If you leave now, your changes will be lost.</p>
      <div className="editor-buttons">
        <button className="primary" onClick={()=>decide(false)}>Keep editing</button>
        <button className="remove" onClick={()=>decide(true)}>Discard changes</button>
      </div>
    </dialog>
  </div>
}
