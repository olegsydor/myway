import {useEffect, useRef, useState} from 'react'
import {DemoLink} from '../demo/DemoControls'
import {guestEnabled, inDemo} from '../demo/mode.ts'
import {guide, sampleStory, type Topic} from './guide.ts'
import {SHORTCUT_HELP} from './shortcutHelp'
import {Icon} from './Icon'

const groups: [string,Topic[]][] = [
  ['Learn',['start','edit','search','layout','arrange','annotate','keys',...(guestEnabled ? ['demo' as const] : [])]],
  ['Support',['access','account']],
  ['About',['about','privacy']],
]
const icons:Record<Topic,string> = {start:'route',edit:'link',search:'search',layout:'layers',arrange:'arrange',
  annotate:'note',keys:'hand',demo:'event',access:'person',account:'layers',about:'story',privacy:'lock'}

export function HelpLinks({account=false}:{account?:boolean}) {
  const [help,setHelp]=useState<{topic:Topic,focus:HTMLElement}|null>(null)
  const links:Topic[]=account ? ['privacy','account'] : ['about','privacy','access']
  return <div className="guide-links">
    {links.map(topic=><button key={topic} type="button" onMouseDown={e=>e.preventDefault()}
      onClick={e=>setHelp({topic,focus:document.activeElement instanceof HTMLElement &&
        document.activeElement.matches('input,textarea') ? document.activeElement : e.currentTarget})}>
      {topic==='privacy' ? 'Privacy' : topic==='about' ? 'About My Way' : 'Help'}</button>)}
    <HelpDialog open={!!help} initial={help?.topic} returnFocus={help?.focus} onClose={()=>setHelp(null)}/>
  </div>
}

export function HelpDialog({open,onClose,returnFocus,initial,sample=false}: {
  open:boolean; onClose:()=>void; returnFocus?:HTMLElement|null; initial?:Topic; sample?:boolean
}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const close=useRef<HTMLButtonElement>(null)
  const [page,go]=useState<Topic|'index'|null>(null)
  const topic=page==='index' ? undefined : page ?? initial
  const article=(id:Topic)=>sample && id==='demo' ? sampleStory : guide[id]
  useEffect(()=>{
    const element=dialog.current
    if (!open || !element) return
    const invoker=returnFocus ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    const field=invoker && 'selectionStart' in invoker ? invoker as HTMLInputElement|HTMLTextAreaElement : null
    const start=field?.selectionStart, end=field?.selectionEnd, scroll=field?.scrollTop, left=field?.scrollLeft
    const parents: [HTMLElement,number][]=[]
    for (let p=invoker?.parentElement;p;p=p.parentElement) parents.push([p,p.scrollTop])
    if (!element.open) element.showModal()
    close.current?.focus()
    return ()=>{
      if (element.open) element.close()
      if (invoker?.isConnected) invoker.focus({preventScroll:true})
      if (field && start!=null && end!=null) {
        field.setSelectionRange(start,end)
        field.scrollTop=scroll ?? 0
        field.scrollLeft=left ?? 0
      }
      for (const [p,y] of parents) p.scrollTop=y
    }
  },[open,returnFocus])
  if (!open) return null
  function dismiss() { go(null); onClose() }
  function navigate(next:Topic|'index') {
    go(next)
    requestAnimationFrame(()=>{
      const box=dialog.current
      if (!box) return
      box.scrollTop=0
      const selector=next==='index' ? '[data-topic="'+topic+'"]' : 'h2'
      box.querySelector<HTMLElement>(selector)?.focus()
    })
  }
  return <dialog ref={dialog} className="layout-dialog help-dialog" aria-labelledby="guide-title"
    onCancel={e=>{e.preventDefault();e.stopPropagation?.();dismiss()}} onKeyDown={e=>{
      e.stopPropagation()
      if (e.key!=='Tab') return
      const controls=Array.from(dialog.current?.querySelectorAll?.<HTMLElement>('button,a[href]') ?? [])
      const index=controls.indexOf(document.activeElement as HTMLElement)
      e.preventDefault()
      const next=index<0 ? (e.shiftKey ? controls.length-1 : 0) : (index+(e.shiftKey ? -1 : 1)+controls.length)%controls.length
      const target=controls[next] ?? close.current
      target?.focus()
    }}>
    <div className="guide-top">
      {topic ? <button type="button" onClick={()=>navigate('index')}>← All help</button> : <strong>Help</strong>}
      <button ref={close} type="button" aria-label="Close" onClick={dismiss}><Icon name="close"/></button>
    </div>
    <h2 tabIndex={-1} id="guide-title">{topic ? article(topic)[0] : 'How can we help?'}</h2>
    {topic ? <>
      {article(topic).slice(1).map(text=><p key={text}>{text}</p>)}
      {inDemo && (sample || topic!=='demo') && topic!=='about' && topic!=='privacy' && <small>Demo changes stay in this tab only. Reloading resets the map.</small>}
      {topic==='about' && <small>Build {typeof __BUILD_VERSION__==='undefined' ? 'local' : __BUILD_VERSION__}</small>}
      {topic==='keys' && !/Mac|iPhone|iPad/.test(navigator.platform) && <p>Outside forms and dialogs, tap Alt to focus the Layout menu.</p>}
      {topic==='keys' && <dl>{SHORTCUT_HELP.map(([key,text])=><div key={key}><dt>{key}</dt><dd>{text}</dd></div>)}</dl>}
    </> : groups.map(([label,topics])=><section key={label}>
      <h3>{label}</h3>
      {topics.map(id=><button type="button" key={id} data-topic={id} onClick={()=>navigate(id)}>
        <Icon name={icons[id]}/>{article(id)[0]}<Icon name="right"/></button>)}
    </section>)}
    <div className="guide-end">
      <button type="button" onClick={()=>page && page!=='index' ? navigate('index') : dismiss()}>← Back</button>
      {guestEnabled && (!inDemo || (!sample && topic==='demo')) && <DemoLink/>}
    </div>
  </dialog>
}
