import { typeLabel } from '../shared/graphEditor.ts'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { GraphResponse } from '../shared/types'

type Tip = { x: number; y: number; name: string; lines: string[] }

export function MapTooltip({ graph }: { graph: GraphResponse }) {
  const [tip, setTip] = useState<Tip | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let timer: number
    const cancel = () => {
      clearTimeout(timer)
      setTip(null)
    }
    const target = (el: EventTarget | null) => el instanceof Element
      ? el.closest('.react-flow__node-myWay, .react-flow__edge') : null
    function enter(e: PointerEvent | FocusEvent) {
      const el = target(e.target)
      if (!el || el === target(e.relatedTarget) || el.closest('.workspace-annotation')) return
      cancel()
      if (e instanceof PointerEvent ? e.buttons : !el.matches(':focus-visible')) return
      timer = window.setTimeout(() => {
        if (!el.isConnected || el.matches('.dragging')) return
        const id = Number(el.getAttribute('data-id')?.slice(2))
        const node = el.matches('.react-flow__node') && graph.nodes.find(n => n.id === id)
        const edge = !node && graph.edges.find(edge => edge.id === id)
        const record = node || edge
        if (!record) return
        const label = (id: number) => graph.nodes.find(n => n.id === id)?.label ?? ''
        const bounds = el.getBoundingClientRect()
        setTip({
          x: e instanceof PointerEvent ? e.clientX : bounds.x + bounds.width/2,
          y: e instanceof PointerEvent ? e.clientY : bounds.y + bounds.height/2,
          name: node ? node.label : typeLabel(record.type),
          lines: [edge ? label(edge.source) + ' → ' + label(edge.target) :
            typeLabel(record.type), record.description ?? '',
            ...Object.entries(record.attributes).map(([k,v]) => k + ' · ' + (typeof v==='string'?v:JSON.stringify(v)))].filter(Boolean),
        })
      }, 1000)
    }
    function leave(e: PointerEvent | FocusEvent) {
      if (target(e.target) !== target(e.relatedTarget)) cancel()
    }
    const controller = new AbortController()
    const options = { capture: true, signal: controller.signal }
    document.addEventListener('pointerover', enter, options)
    document.addEventListener('focusin', enter, options)
    document.addEventListener('pointerout', leave, options)
    document.addEventListener('focusout', leave, options)
    for (const event of ['pointerdown','pointercancel','wheel','keydown','blur']) {
      window.addEventListener(event, cancel, options)
    }
    return () => { controller.abort(); clearTimeout(timer) }
  }, [graph])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !tip) return
    const right = document.querySelector('.workspace-panel:not([hidden])')?.getBoundingClientRect().left ?? innerWidth
    el.style.left = Math.max(8, Math.min(tip.x+16, right-15-el.offsetWidth)) + 'px'
    el.style.top = Math.max(80, Math.min(tip.y+16, innerHeight-15-el.offsetHeight)) + 'px'
  }, [tip])
  return tip && <div role="tooltip" className="map-tip" ref={ref}>
    <b>{tip.name}</b>{tip.lines.map((line,i) => <div key={i}>{line}</div>)}
  </div>
}
