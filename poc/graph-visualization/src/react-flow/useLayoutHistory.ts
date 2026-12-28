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
  const label = useRef("")
  const [stacks, setStacks] = useState(empty)
  useLayoutEffect(() => {
    if (!settled) return
    const last = previous.current
    const name = label.current
    label.current = ""
    if (last && last.epoch === epoch && last.snapshot.positions.length === nodes.length &&
        !workspaceIsDirty(nodes, annotations, last.snapshot)) return
    let snapshot: WorkspaceSnapshot
    try { snapshot = workspaceSnapshot(nodes, annotations) }
    catch { return } // Invalid, uncommitted input cannot become an undo step.
    previous.current = { epoch, snapshot }
    const ids = new Set(snapshot.positions.map(p => p.node_id))
    if (!last || last.epoch !== epoch || ids.size !== last.snapshot.positions.length ||
        last.snapshot.positions.some(p => !ids.has(p.node_id))) {
      setStacks(empty)
      return
    }
    const moved = layoutIsDirty(nodes,last.snapshot.positions)
    const step = { name: moved ? name || "move item" : (annotations.length > last.snapshot.annotations.length ? "add annotation" :
      annotations.length < last.snapshot.annotations.length ? "delete annotation" : "edit annotation"), snapshot:last.snapshot }
    setStacks(old => ({ undo:[...old.undo.slice(-2), step], redo:[] }))
  }, [settled, nodes, annotations, epoch])

  function command(key: keyof Stacks, opposite: keyof Stacks) {
    const step = stacks[key].at(-1)
    return {
      name: step?.name,
      run() {
        if (!step || !settled || !previous.current || previous.current.epoch !== epoch) return
        const back = { name:step.name, snapshot:previous.current.snapshot }
        const restored = restoreWorkspace(nodes, step.snapshot, nodes)
        previous.current = { epoch, snapshot:step.snapshot }
        setStacks({ ...stacks, [key]:stacks[key].slice(0,-1), [opposite]:[...stacks[opposite],back] })
        apply(restored.nodes, restored.annotations)
      },
    }
  }
  return { undo:command("undo","redo"), redo:command("redo","undo"), describe(name:string) { label.current = name } }
}
