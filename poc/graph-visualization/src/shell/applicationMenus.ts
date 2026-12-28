import type { Command } from '../react-flow/workspaceCommands.ts'
import type { MenuDefinition, MenuItem } from './menuModel.ts'

export interface ShellCommands {
  createNode: Command; createEdge: Command; grid: Command; circle: Command; dagre: Command; fit: Command; reset: Command
}

export function applicationMenus(layout: MenuItem[], commands: ShellCommands, name: string,
  viewActions: MenuItem[], exportDiagnostics?: () => void, selection: MenuItem[] = []): MenuDefinition[] {
  const item = (id: keyof ShellCommands, label: string): MenuItem => ({
    id, label, disabled: !commands[id].enabled, run: commands[id].run,
  })
  return [
    { id: 'layout', label: name, items: [
      ...layout.filter(entry => entry.id !== 'save'),
      { id: 'view', label: 'View', children: [
        item('fit', 'Fit map'), item('reset', 'Reset selection'), ...viewActions,
        ...(exportDiagnostics ? [{ id: 'export', label: 'Export diagnostics…', run: exportDiagnostics }] : []),
      ] },
    ] },
    { id: 'arrange', label: 'Arrange', items: [
      ...selection,
      {id:'entire',kind:'header',label:'Arrange entire map'},
      item('grid', 'Grid'), item('circle', 'Circle'), item('dagre', 'Hierarchical'),
      item('fit','Fit map'),
    ] },
  ]
}
