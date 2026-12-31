import {DemoContext} from '../demo/context'
import {DemoControls} from '../demo/DemoControls'
import {inDemo} from '../demo/mode'
import { profileLabel } from '../auth/profile'
import { typeLabel } from '../shared/graphEditor'
import type { Filters } from '../shared/mapFilters'
import { useContext, useRef, useState } from 'react'
import { AccountContext } from '../auth/accountContext'
import logo from '../assets/my-way.svg'
import { ApplicationMenu } from './ApplicationMenu'
import { HelpDialog } from './HelpDialog'
import { Icon } from './Icon'
import { applicationMenus, type ShellCommands } from './applicationMenus'
import type { MenuItem } from './menuModel'
import type { Command } from '../react-flow/workspaceCommands'
import type { AnnotationWorkspace } from '../react-flow/useAnnotationWorkspace'
import { WORKSPACE_PANEL_ID } from './workspacePanelState'
import type { useWorkspacePanel } from './useWorkspacePanel'
import { isEditableTarget } from '../react-flow/graphShortcuts'

import type { LayoutController } from "../react-flow/layoutMenu"

export function ApplicationBar({ layout, selectionMenu, layoutName, status, layoutItems, save, commands, workspace,
  modeLocked, menuBlocked, exportDiagnostics, replaceForm, panel, dirty, emptyMap, profileName,
  moveLocked, toggleMove, closePanel, paths, showUnconnected, search, dense, summary, filters, paused, filter }: {
  layout: LayoutController; selectionMenu: MenuItem[]; layoutName: string; status: string; layoutItems: MenuItem[]; save: Command; commands: ShellCommands
  workspace: AnnotationWorkspace; modeLocked: boolean; menuBlocked: boolean; replaceForm: (next: () => void) => void
  exportDiagnostics?: () => void; dirty: boolean; emptyMap: boolean; profileName?: string
  panel: ReturnType<typeof useWorkspacePanel>
  moveLocked: boolean; toggleMove: () => void; closePanel: () => void
  search: (button:HTMLElement)=>void; dense:()=>void; summary:string
  filters: Filters; paused:boolean; filter:(filters:Filters)=>void
  paths: (button: HTMLElement) => void; showUnconnected: () => void
}) {
  const [helpInvoker, setHelpInvoker] = useState<HTMLElement | null>(null)
  const { openAccount } = useContext(AccountContext)
  const sample = useContext(DemoContext).sample && !emptyMap
  const mapTopic = emptyMap ? 'start' : sample ? 'demo' : undefined
  const blocked = menuBlocked || Boolean(helpInvoker)
  const annotations = workspace.mode === 'annotation'
  const canOpen = () => !blocked && !document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')
  const menus = applicationMenus(layoutItems, commands, layoutName, [
    { id: 'lock', label: moveLocked ? 'Unlock movement' : 'Lock movement', run: toggleMove, disabled: annotations },
    { id: 'unconnected', label: 'Show unconnected items', run: () => replaceForm(showUnconnected), disabled: annotations },
    { id: 'dense', label: 'Dense area', run: () => replaceForm(dense), disabled: annotations },
    { id: 'totals', label: summary, kind:'header' },
    { id: 'close', label: 'Close side panel', run: closePanel, disabled: !panel.open },
  ], exportDiagnostics, selectionMenu)
  const launcher = useRef<HTMLButtonElement>(null)
  const chips = useRef<HTMLDivElement>(null)
  function removeFilter(key:keyof Filters) {
    filter({item:filters.item, connection:filters.connection, [key]:''})
    requestAnimationFrame(()=>{
      const next = chips.current?.querySelector('button') ?? launcher.current
      next?.focus({preventScroll:true})
    })
  }
  const { name, initials } = profileLabel(profileName)
  const saving = status === 'Saving…'
  return <>
    <img className="brand" src={logo} alt="My Way" />
    <i />
    <ApplicationMenu menus={[menus[0]!]} blocked={blocked} canOpen={canOpen}
      trigger={<><Icon name="layers" /><span>{layoutName}</span>⌄</>}
      altAllowed={() => canOpen() && !isEditableTarget(document.activeElement)} />
    <div className="layout-status" role="status">
      {dirty && !saving ? 'Layout unsaved' : status === 'Saved' ? inDemo ? '✓ In this tab' : '✓　Saved' : status}
      {dirty && <button className="primary" disabled={!save.enabled || blocked} title="Save layout (Cmd/Ctrl+S)"
        onClick={save.run}>{layout.saveFailed ? 'Retry save' : 'Save'}</button>}
    </div>
    <button ref={launcher} className="find" data-panel-launcher aria-controls={WORKSPACE_PANEL_ID}
      aria-expanded={panel.open && !panel.context && panel.view === (annotations ? 'annotations' : 'search')}
      disabled={blocked && !workspace.editor} onPointerDown={event => { if (workspace.editor) event.preventDefault() }}
      onClick={({currentTarget}) => replaceForm(() => annotations ? panel.launch(currentTarget) : search(currentTarget))}>
      <Icon name="search" />{annotations ? 'Annotations' : 'Search map'}<span className={paused?'paused':undefined}>{paused ? 'Filters paused' : '⌘ K'}</span>
    </button>
    {!paused && (filters.item || filters.connection) &&
      <div className="filter-chips" role="group" aria-label="Active map filters" ref={chips}>
        {(['item','connection'] as const).map(key=>{
          if (!filters[key]) return null
          const label = typeLabel(filters[key])
          return <button key={key} type="button" disabled={blocked || annotations}
            aria-label={'Remove '+key+' type filter: '+label} title={label} onClick={()=>removeFilter(key)}>
            <span>{label}</span><Icon name="close"/>
          </button>
        })}
      </div>}
    <div className="history">
      {(["undo","redo"] as const).map(key=>{
        const action = layout.history[key]
        const label = key==="undo" ? "Undo" : "Redo"
        return <button key={key} disabled={blocked || layout.blocked || !action.name}
          data-tip={label+" "+action.name} aria-label={label} onClick={()=>{
            if (workspace.armed) workspace.arm(null)
            action.run()
            if (annotations && workspace.selected && workspace.selected.kind!=="text")
              document.querySelector<HTMLElement>(".react-flow-container")?.focus({preventScroll:true})
          }}>{key==="undo"?"↶":"↷"}</button>
      })}
    </div>
    <i />
    <button aria-label="Help" title="Help" disabled={menuBlocked} onMouseDown={event=>event.preventDefault()}
      onClick={event => setHelpInvoker(document.activeElement instanceof HTMLElement && document.activeElement.closest(".graph-editor, .inspector, .react-flow-panel") ? document.activeElement : event.currentTarget)}>
      <Icon name="help" />
    </button>
    {__GUEST_DEMO__ && inDemo ? <DemoControls blocked={blocked}/> : <button className="profile" aria-label="Account" title={name} disabled={blocked || profileName === undefined} onClick={openAccount}>
      <span>{name}　</span><b>{initials}</b>
    </button>}
    <div className="dock" role="group" aria-label="Map tools" onKeyDown={e=>{
      if (!(e.target instanceof HTMLElement) || !e.target.matches("[data-create]")) return
      if (!["ArrowLeft","ArrowRight","Home","End"].includes(e.key)) return
      e.preventDefault()
      const item = e.key==="Home" || (e.key!=="End" && e.target.dataset.create==="edge")
      const button = e.currentTarget.querySelector<HTMLButtonElement>(item?'[data-create=node]':'[data-create=edge]')
      button?.click()
      button?.focus()
    }}>
      <button aria-label="Move" title="Move" aria-pressed={!panel.open && !annotations} disabled={modeLocked || blocked}
        onClick={() => {
          if (annotations) workspace.switchMode('graph')
          closePanel()
        }}><Icon name="hand" /></button>
      <button data-create="node" className="primary" disabled={blocked || !commands.createNode.enabled}
        title={commands.createNode.disabledReason} onClick={commands.createNode.run}><Icon name="plus" />Add item</button>
      <button data-create="edge" disabled={blocked || !commands.createEdge.enabled} onClick={commands.createEdge.run}><Icon name="link" />Add connection</button>
      <i />
      <button disabled={modeLocked || blocked} aria-pressed={annotations} onClick={event => {
        if (annotations) panel.openAnnotations(event.currentTarget)
        else replaceForm(() => workspace.switchMode('annotation'))
      }}><Icon name="note" />Annotate</button>
      <button disabled={annotations || blocked} onClick={({currentTarget}) => replaceForm(() => paths(currentTarget))}><Icon name="route" />Paths</button>
      <ApplicationMenu menus={[menus[1]!]} blocked={blocked} canOpen={canOpen} altAllowed={() => false}
        trigger={<Icon name="arrange" />} />
    </div>
    <HelpDialog sample={sample} initial={annotations ? 'annotate' : panel.context || (panel.open && panel.view.startsWith('create')) ? 'edit'
      : panel.open ? 'search' : dirty ? 'layout' : mapTopic} open={Boolean(helpInvoker)} returnFocus={helpInvoker} onClose={() => setHelpInvoker(null)} />
  </>
}
