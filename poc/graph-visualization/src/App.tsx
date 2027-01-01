import {demoRoute, inDemo} from "./demo/mode"
import {DemoContext} from "./demo/context"
import logo from "./assets/my-way.svg"
import { AccountButton } from "./auth/AuthContext"
import { AuthGate } from "./auth/AuthGate"
import { ApplicationShell } from "./shell/ApplicationShell"
import { lazy, Suspense, useEffect, useState } from 'react'

import './App.css'
import { fetchGraph } from './shared/api'
import type { GraphResponse } from './shared/types'
import { layoutRecoveryScope } from './react-flow/layoutRecoveryScope'

const ReactFlowGraph = lazy(() =>
  import('./react-flow/ReactFlowGraph').then((module) => ({
    default: module.ReactFlowGraph,
  })),
)

function WorkspaceApp({ name, workspaceRevision }: { name: string; workspaceRevision?: number }) {
  const [graph, setGraph] = useState<GraphResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState<string | null>(null)

  async function refreshGraph() {
    const graphData = await fetchGraph()
    setGraph(graphData)
  }

  useEffect(() => {
    const controller = new AbortController()
    async function loadInitialGraph() {
      try {
        setIsLoading(true)
        setError(null)

        const graphData = await fetchGraph(controller.signal)
        if (!controller.signal.aborted) setGraph(graphData)
      } catch (loadError) {
        if (!controller.signal.aborted) setError(
          loadError instanceof Error
            ? loadError.message
            : 'Failed to load graph',
        )
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }

    void loadInitialGraph()
    return () => controller.abort()
  }, [attempt])

  if (graph) return <Suspense fallback={<ApplicationShell bar={<><img width="113" src={logo} alt="My Way" />{!inDemo && <AccountButton />}</>}><p>Loading map…</p></ApplicationShell>}>
    <ReactFlowGraph profileName={name} graph={graph} onGraphChanged={refreshGraph} recoveryScope={inDemo ? null : layoutRecoveryScope(graph.user_id, workspaceRevision)} />
  </Suspense>

  return (
    <ApplicationShell bar={<><img width="113" src={logo} alt="My Way" />{!inDemo && <AccountButton />}</>}>
      {error && <p role="alert">Couldn’t load your map. <button onClick={() => setAttempt(n => n + 1)}>Try again</button></p>}

      {isLoading && !graph && <p>Loading map…</p>}

      {!isLoading && !graph && !error && (
        <p>No map data available.</p>
      )}
    </ApplicationShell>
  )
}

function App() {
  const [demo, setDemo] = useState({revision:0, sample:true})
  if (demoRoute) return inDemo
    ? <DemoContext.Provider value={{sample:demo.sample, reset:empty=>setDemo(prev=>({
        revision:prev.revision+1, sample:!empty,
      }))}}>
        <WorkspaceApp name="Demo" key={demo.revision}/>
      </DemoContext.Provider>
    : <main className="gate"><p>Demo is unavailable. <a href="/">Back to sign in</a></p></main>
  return <AuthGate>{(user, generation) => <WorkspaceApp workspaceRevision={user.workspaceRevision} name={user.display_name || "Account"} key={`${user.id}:${generation}`} />}</AuthGate>
}

export default App