import {useContext, useRef, useState} from 'react'
import {DemoContext} from './context'
import {guestEnabled, temporary} from './mode'

export function DemoLink({label='Open demo'}:{label?:string}) {
  return guestEnabled ? <a className="demo-link" href="/demo" target="_blank" rel="noopener noreferrer">{label}<span aria-hidden="true"> ↗</span></a> : null
}

export function DemoControls({blocked}:{blocked:boolean}) {
  const {reset,sample}=useContext(DemoContext)
  const dialog=useRef<HTMLDialogElement>(null)
  const [intro,show]=useState(true)
  const [empty,choose]=useState<boolean|null>(null)
  const [fallback,hint]=useState(false)
  const start='Start with an empty map'
  const restore='Restore sample map'
  function closeTab() {
    window.close()
    hint(true)
  }
  async function replace() {
    if (!__GUEST_DEMO__) return
    const {replaceDemo}=await import('./session')
    replaceDemo(empty===true)
    dialog.current?.close()
    reset(empty===true)
  }
  return <>
    <div className="demo-actions">
      <button aria-label="Demo" aria-haspopup="dialog" disabled={blocked} onClick={()=>{choose(null);dialog.current?.showModal()}}>Demo ⌄</button>
      <button onClick={closeTab}>Close demo</button>
    </div>
    {(intro || fallback) && <div className="demo-intro" role="status">
      {fallback ? 'Close this browser tab to leave the demo.' : temporary}
      <button aria-label="Dismiss" onClick={()=>{show(false);hint(false)}}>×</button>
    </div>}
    <dialog className="layout-dialog demo-options" ref={dialog} aria-labelledby="demo-title">
      <h2 id="demo-title">{empty===null ? (sample ? 'Oksana’s map' : 'Demo map') : 'Replace this demo map?'}</h2>
      {empty===null ? <><p>{sample && 'A fictional story about two school friends. '}{temporary} Save keeps a layout only in this tab.</p>
        {[start,restore].map((label,i)=><button key={label} onClick={()=>choose(i===0)}>{label}</button>)}
        <button onClick={()=>dialog.current?.close()}>Back</button></> :
        <><p>{empty ? start : restore}. This removes all changes and drafts in this demo tab. You can’t undo this.</p>
        <div className="layout-dialog-actions">
          <button ref={button=>{button?.focus()}} onClick={()=>dialog.current?.close()}>Cancel</button>
          <button className="primary" onClick={()=>void replace()}>Replace</button>
        </div></>}
    </dialog>
  </>
}
