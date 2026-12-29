import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { ReactFlowInstance, Viewport } from '@xyflow/react'
import type { ReactFlowNode, ReactFlowEdge } from './adapter'
import { annotationPanelShift, panelShift } from './mapGeometry'

function same(a: Viewport, b: Viewport) {
  return a.x === b.x && a.y === b.y && a.zoom === b.zoom
}

export function usePanelCamera(instance: RefObject<ReactFlowInstance<ReactFlowNode, ReactFlowEdge> | null>,
  ready: boolean, id: string | null, moved: (event: unknown, viewport: Viewport) => void,
  annotationId: string | null = null, interacting = false) {
  const measured = useRef<string | null>(null)
  const temporary = useRef<{ before: Viewport; after: Viewport } | null>(null)
  useLayoutEffect(() => {
    const flow = instance.current
    if (!ready || !flow) {
      measured.current = null
      temporary.current = null
      return
    }
    // Defer a new selection until pointer-up. Never chase a moving annotation.
    if (interacting) return
    const target = annotationId ? 'annotation:' + annotationId : id
    if (target === measured.current) return
    measured.current = target
    const current = flow.getViewport()
    const previous = temporary.current
    const before = previous && same(current, previous.after) ? previous.before : current
    const panel = document.querySelector('.workspace-panel:not([hidden])')
    const card = id && document.querySelector(`.react-flow__node[data-id="${id}"] .base`)
    // Measure the actual compact card or marker, undoing the last temporary offset.
    let dx = panel && card ? panelShift(card.getBoundingClientRect().right + before.x - current.x,
      panel.getBoundingClientRect().left) : 0
    if (annotationId && panel) {
      const visual = document.querySelector(`[data-annotation-visual="${CSS.escape(annotationId)}"]`)
      const frame = document.querySelector('.react-flow-container')?.getBoundingClientRect()
      if (visual && frame) {
        const box = visual.getBoundingClientRect()
        const top = document.querySelector('.application-shell__bar')?.getBoundingClientRect().bottom ?? frame.top
        const bottom = document.querySelector('.dock')?.getBoundingClientRect().top ?? frame.bottom
        dx = annotationPanelShift(box.right + before.x - current.x, box.width, box.height,
          frame.left, panel.getBoundingClientRect().left, bottom - top)
      }
    }
    const after = { ...before, x: before.x + dx }
    temporary.current = dx ? { before, after } : null
    if (!same(after, current)) void flow.setViewport(after)
  }, [instance, ready, id, annotationId, interacting])

  return (event: unknown, viewport: Viewport) => {
    if (temporary.current && same(temporary.current.after, viewport)) return
    temporary.current = null
    moved(event, viewport)
  }
}
