import { useLayoutEffect, useRef, useState } from "react"
import type { Annotation } from "../shared/annotations.ts"
import { layoutIsDirty, restoreWorkspace, workspaceIsDirty, workspaceSnapshot, type WorkspaceSnapshot } from "../shared/persistentLayouts.ts"
import type { ReactFlowNode } from "./adapter"

type Step = { name: string; snapshot: WorkspaceSnapshot }
type Stacks = { undo: Step[]; redo: Step[] }
const empty: Stacks = { undo: [], redo: [] }

// Only sample settled workspaces. Selection, camera and graph metadata are
// deliberately absent. Changing the set of Item IDs starts a new history.
export function useLayoutHistory(nodes: ReactFlowNode[], annotations: Annotation[], settled: boolean,
  epoch: number, apply: (nodes: ReactFlowNode[], annotations: Annotation[]) => void) {
  const previous = useRef<{ epoch: number; snapshot: WorkspaceSnapshot } | null>(null)
  const label = useRef<{ name: string; group?: symbol } | null>(null)
  // A keyboard series writes real coordinates on every key. Keep the pre-series
  // stacks so Esc (or returning to the origin) also restores any previous Redo.
  const series = useRef<{ key: symbol; start: WorkspaceSnapshot; stacks: Stacks } | null>(null)
  const [stacks, setStacks] = useState(empty)
  useLayoutEffect(() => {
    if (!settled) return
    const last = previous.current
    const { name, group } = label.current ?? {}
    label.current = null
    if (last && last.epoch === epoch && last.snapshot.positions.length === nodes.length &&
        !workspaceIsDirty(nodes, annotations, last.snapshot)) return
    let snapshot: WorkspaceSnapshot
    try { snapshot = workspaceSnapshot(nodes, annotations) }
    catch { return } // Invalid, uncommitted input cannot become an undo step.
    previous.current = { epoch, snapshot }
    const ids = new Set(snapshot.positions.map(p => p.node_id))
    if (!last || last.epoch !== epoch || ids.size !== last.snapshot.positions.length ||
        last.snapshot.positions.some(p => !ids.has(p.node_id))) {
      series.current = null
      setStacks(empty)
      return
    }
    const active = series.current
    if (active && active.key === group) {
      if (!workspaceIsDirty(nodes, annotations, active.start)) {
        setStacks(active.stacks)
        series.current = null
      }
      return
    }
    series.current = group ? { key: group, start: last.snapshot, stacks } : null
    const moved = layoutIsDirty(nodes,last.snapshot.positions)
    const step = { name: moved ? name || "move item" : (annotations.length > last.snapshot.annotations.length ? "add annotation" :
      annotations.length < last.snapshot.annotations.length ? "delete annotation" : "edit annotation"), snapshot:last.snapshot }
    setStacks(old => ({ undo:[...old.undo.slice(-2), step], redo:[] }))
  }, [settled, nodes, annotations, epoch, stacks])

  function command(key: keyof Stacks, opposite: keyof Stacks) {
    const step = stacks[key].at(-1)
    return {
      name: step?.name,
      run() {
        if (!step || !settled || !previous.current || previous.current.epoch !== epoch) return
        series.current = null
        const back = { name:step.name, snapshot:previous.current.snapshot }
        const restored = restoreWorkspace(nodes, step.snapshot, nodes)
        previous.current = { epoch, snapshot:step.snapshot }
        setStacks({ ...stacks, [key]:stacks[key].slice(0,-1), [opposite]:[...stacks[opposite],back] })
        apply(restored.nodes, restored.annotations)
      },
    }
  }
  return { undo:command("undo","redo"), redo:command("redo","undo"), describe(name:string, group?:symbol) { label.current = {name, group} } }
}
