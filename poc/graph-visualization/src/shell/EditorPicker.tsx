import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { matches, typeLabel, type End, type Endpoint } from '../shared/graphEditor'
import type { GraphNode } from '../shared/types'
import { typeColors } from '../react-flow/graphAppearance'
import { Icon } from './Icon'

type Props = {
  label: string
  value: string
  codes: string[]
  choose: (code: string) => void
} | {
  label: string
  end: End
  nodes: GraphNode[]
  value: Endpoint
  change: (value: Endpoint) => void
  choose: (node: GraphNode) => void
  activate: () => void
  create?: () => void
}

export function EditorPicker(props: Props) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const arrowSelection = useRef(false)
  const typed = useRef({time:0, text:''})
  const [index, point] = useState<number | null>(null)
  const open = index !== null
  const picker = 'end' in props
  const text = picker ? props.value.text : ''
  const results = picker && open ? matches(props.nodes, text) : []
  const create = picker && props.create && text.trim() && !results.some(n => n.label.toLowerCase() === text.trim().toLowerCase())
  const count = picker ? results.length + (create ? 1 : 0) : props.codes.length
  const active = Math.min(index ?? -1, count - 1)
  const counts = new Map<string,number>()
  if (picker) for (const n of props.nodes) counts.set(n.label, (counts.get(n.label) ?? 0) + 1)
  const selected = picker && props.nodes.find(n => n.id === props.value.id)
  function label(node: GraphNode) {
    return counts.get(node.label)! > 1
      ? node.label + ' · ' + typeLabel(node.type) + ' · ' + (node.description?.slice(0,32) ?? '') + ' #' + node.id
      : node.label
  }
  useLayoutEffect(() => {
    if (!open) return
    const list = box.current?.querySelector<HTMLElement>('[role=listbox]')
    if (!list) return
    const option = document.getElementById(id + '-' + active)
    if (option) {
      if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop
      if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight
    }
    list.scrollIntoView({ block: 'nearest' })
  }, [open, id, active, text])
  function select(i: number) {
    arrowSelection.current=false
    point(null)
    if (!picker) props.choose(props.codes[i]!)
    else if (results[i]) props.choose(results[i]!)
    else if (create) props.create?.()
  }
  function key(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || event.altKey) return
    if (!picker && (event.key==='Home' || event.key==='End')) {
      point(event.key==='Home'?0:count-1)
    } else if (!picker && event.key.length===1 && event.key!==' ') {
      const now = event.timeStamp
      typed.current = {time:now, text:(now-typed.current.time<700?typed.current.text:'')+event.key.toLowerCase()}
      const found = props.codes.findIndex(code=>typeLabel(code).toLowerCase().startsWith(typed.current.text))
      if (found>=0) point(found)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      arrowSelection.current = true
      const cursor = !picker && !open ? props.codes.indexOf(props.value) : active
      point(event.key === 'ArrowDown' ? Math.min(cursor + 1, count - 1) : cursor < 0 ? count - 1 : Math.max(0, cursor - 1))
    } else if (open && event.key === 'Escape') { arrowSelection.current=false; point(null) }
    else if (open && (event.key === 'Enter' || ((!picker || arrowSelection.current) && event.key===' '))) {
      if (!event.repeat && count) select(Math.max(0, active))
    } else return
    event.preventDefault()
    event.stopPropagation()
  }
  const control = {
    id, role:'combobox', 'aria-expanded':open, 'aria-controls':id+'-list',
    'aria-activedescendant':open && active >= 0 ? id + '-' + active : undefined,
    onKeyDown:key, onBlur:() => {
      arrowSelection.current=false
      if (!document.querySelector('dialog.help-dialog[open]')) point(null)
    },
  }
  function option(i: number) {
    return { id:id+'-'+i, role:'option', 'aria-selected':i===active,
      onMouseMove:()=>point(i), onClick:()=>select(i) }
  }
  return <>
    <label htmlFor={id}>{props.label}</label>
    <div className="editor-picker" ref={box}>
      {picker ? <input {...control} data-end={props.end} autoComplete="off" spellCheck={false}
        placeholder={props.end === 'from' ? 'Choose a starting item' : 'Choose a destination'}
        aria-autocomplete="list" value={selected ? label(selected) : text}
        onFocus={e=>{props.activate(); e.target.select()}} onClick={()=>point(-1)}
        onChange={e=>{ arrowSelection.current=false; props.change({text:e.target.value}); point(0) }} />
        : <button {...control} className="choice" type="button" onClick={()=>point(open ? null : props.codes.indexOf(props.value))}>
          {typeLabel(props.value)}</button>}
      {open && <div className="editor-list" id={id+'-list'} role="listbox" aria-label={props.label}
        onMouseDown={event=>event.preventDefault()}>
        {picker ? <>
          {!results.length && <small role="status">No matching items</small>}
          {results.map((node,i)=>{
            const [background,color] = Object.hasOwn(typeColors,node.type) ? typeColors[node.type]! : []
            return <div key={node.id} {...option(i)}>
              <span className="symbol" style={{background,color}}><Icon name={node.type}/></span>
              <span>{label(node)}</span>
            </div>
          })}
          {create && <div className="add-option" {...option(results.length)}>+ Create “{text.trim()}”</div>}
        </> : props.codes.map((code,i)=><div key={code} {...option(i)}>
          {typeLabel(code)}{props.value===code && <span>✓</span>}</div>)}
      </div>}
    </div>
  </>
}
