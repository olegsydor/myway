import { useContext, useState } from 'react'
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

export function ApplicationBar({ layoutName, status, layoutItems, save, commands, workspace,
  modeLocked, menuBlocked, exportDiagnostics, formActive, panel, dirty, profileName,
  moveLocked, toggleMove, closePanel, paths, showUnconnected }: {
  layoutName: string; status: string; layoutItems: MenuItem[]; save: Command; commands: ShellCommands
  workspace: AnnotationWorkspace; modeLocked: boolean; menuBlocked: boolean; formActive: boolean
  exportDiagnostics?: () => void; dirty: boolean; profileName?: string
  panel: ReturnType<typeof useWorkspacePanel>
  moveLocked: boolean; toggleMove: () => void; closePanel: () => void
  paths: (button: HTMLElement) => void; showUnconnected: () => void
}) {
  const [helpInvoker, setHelpInvoker] = useState<HTMLElement | null>(null)
  const { openAccount } = useContext(AccountContext)
  const blocked = menuBlocked || Boolean(helpInvoker)
  const annotations = workspace.mode === 'annotation'
  const canOpen = () => !blocked && !document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')
  const menus = applicationMenus(layoutItems, commands, layoutName, [
    { id: 'lock', label: moveLocked ? 'Unlock movement' : 'Lock movement', run: toggleMove, disabled: annotations },
    { id: 'unconnected', label: 'Show unconnected items', run: showUnconnected, disabled: annotations },
    { id: 'close', label: 'Close side panel', run: closePanel, disabled: !panel.open },
  ], exportDiagnostics)
  const name = profileName?.trim() || 'Account'
  const initials = name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
  const saving = status === 'Saving…'
  return <>
    <img className="brand" src={logo} alt="My Way" />
    <i />
    <ApplicationMenu menus={[menus[0]!]} blocked={blocked} canOpen={canOpen}
      trigger={<><Icon name="layers" /><span>{layoutName}</span>⌄</>}
      altAllowed={() => canOpen() && !formActive && !isEditableTarget(document.activeElement)} />
    <div className="layout-status" role="status">
      {dirty && !saving ? 'Layout unsaved' : status === 'Saved' ? '✓　Saved' : status}
      {dirty && <button className="primary" disabled={!save.enabled || blocked} title="Save layout (Cmd/Ctrl+S)"
        onClick={save.run}>{status === 'Error' ? 'Retry save' : 'Save'}</button>}
    </div>
    <button className="find" data-panel-launcher aria-controls={WORKSPACE_PANEL_ID}
      aria-expanded={panel.open && !panel.context && panel.view === (annotations ? 'annotations' : 'search')}
      disabled={blocked && !workspace.editor} onPointerDown={event => { if (workspace.editor) event.preventDefault() }}
      onClick={event => panel.launch(event.currentTarget)}>
      <Icon name="search" />{annotations ? 'Annotations' : 'Search map'}<span>⌘ K</span>
    </button>
    <div className="history">
      <button disabled title="Undo is unavailable for layout changes in this version" aria-label="Undo">↶</button>
      <button disabled title="Redo is unavailable for layout changes in this version" aria-label="Redo">↷</button>
    </div>
    <i />
    <button aria-label="Help" title="Help" disabled={blocked} onClick={event => setHelpInvoker(event.currentTarget)}>
      <Icon name="help" />
    </button>
    <button className="profile" aria-label="Account" title={name} disabled={blocked || !profileName} onClick={openAccount}>
      <span>{name.split(/\s+/)[0]}　</span><b>{initials}</b>
    </button>
    <div className="dock" role="group" aria-label="Map tools">
      <button aria-label="Move" title="Move" aria-pressed={!panel.open && !annotations} disabled={modeLocked || blocked}
        onClick={() => {
          if (annotations) workspace.switchMode('graph')
          closePanel()
        }}><Icon name="hand" /></button>
      <button className="primary" disabled={blocked || !commands.createNode.enabled}
        title={commands.createNode.disabledReason} onClick={commands.createNode.run}><Icon name="plus" />Add item</button>
      <button disabled={blocked || !commands.createEdge.enabled} onClick={commands.createEdge.run}><Icon name="link" />Add connection</button>
      <i />
      <button disabled={modeLocked || blocked} aria-pressed={annotations} onClick={event => {
        if (annotations) panel.openAnnotations(event.currentTarget)
        else workspace.switchMode('annotation')
      }}><Icon name="note" />Annotate</button>
      <button disabled={annotations || blocked} onClick={event => paths(event.currentTarget)}><Icon name="route" />Paths</button>
      <ApplicationMenu menus={[menus[1]!]} blocked={blocked} canOpen={canOpen} altAllowed={() => false}
        trigger={<Icon name="arrange" />} />
    </div>
    <HelpDialog open={Boolean(helpInvoker)} returnFocus={helpInvoker} onClose={() => setHelpInvoker(null)} />
  </>
}
