import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { ReactFlowInstance, Viewport } from '@xyflow/react'
import type { ReactFlowNode, ReactFlowEdge } from './adapter'
import { panelShift } from './mapGeometry'

function same(a: Viewport, b: Viewport) {
  return a.x === b.x && a.y === b.y && a.zoom === b.zoom
}

export function usePanelCamera(instance: RefObject<ReactFlowInstance<ReactFlowNode, ReactFlowEdge> | null>,
  ready: boolean, id: string | null, moved: (event: unknown, viewport: Viewport) => void) {
  const temporary = useRef<{ before: Viewport; after: Viewport } | null>(null)
  useLayoutEffect(() => {
    const flow = instance.current
    if (!ready || !flow) {
      temporary.current = null
      return
    }
    const current = flow.getViewport()
    const previous = temporary.current
    const before = previous && same(current, previous.after) ? previous.before : current
    const panel = document.querySelector('.workspace-panel:not([hidden])')
    const card = id && document.querySelector(`.react-flow__node[data-id="${id}"] .base`)
    // Measure the actual compact card or marker, undoing the last temporary offset.
    const dx = panel && card ? panelShift(card.getBoundingClientRect().right + before.x - current.x,
      panel.getBoundingClientRect().left) : 0
    const after = { ...before, x: before.x + dx }
    temporary.current = dx ? { before, after } : null
    if (!same(after, current)) void flow.setViewport(after)
  }, [instance, ready, id])

  return (event: unknown, viewport: Viewport) => {
    if (temporary.current && same(temporary.current.after, viewport)) return
    temporary.current = null
    moved(event, viewport)
  }
}
