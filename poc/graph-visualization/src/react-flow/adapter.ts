import { typeLabel } from '../shared/graphEditor.ts'
import { cardOrigin, cardWidth } from './mapGeometry.ts'
import {
  Position,
  type Edge,
  type Node,
} from '@xyflow/react'

import type { GraphResponse } from '../shared/types'

export type ReactFlowNodeData = {
  originalId: number
  nodeType: string
  width: number
  badge?: string
  member?: boolean
  label: string
  description: string | null
  attributes: Record<string, unknown>
} & Record<string, unknown>

export type ReactFlowEdgeData = {
  originalId: number
  edgeType: string
  tone?: "incoming" | "outgoing" | "roots" | "muted"
  port?: number
  parallel?: boolean
  dense?: boolean
  description: string | null
  attributes: Record<string, unknown>
} & Record<string, unknown>

export type ReactFlowNode = Node<ReactFlowNodeData>
export type ReactFlowEdge = Edge<ReactFlowEdgeData>

export interface ReactFlowElements {
  nodes: ReactFlowNode[]
  edges: ReactFlowEdge[]
}

export function toReactFlowElements(
  graph: GraphResponse,
): ReactFlowElements {
  const columns = Math.ceil(Math.sqrt(graph.nodes.length))

  const nodes: ReactFlowNode[] = graph.nodes.map(
    (node, index) => {
      const width = cardWidth(node.label)
      return {
        width, height: 50, origin: cardOrigin(width), ariaLabel: node.label,
        id: `n-${node.id}`,
        type: 'myWay',
        position: {
          x: (index % columns) * 180,
          y: Math.floor(index / columns) * 100,
        },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        data: {
          originalId: node.id,
          nodeType: node.type,
          width,
          label: node.label,
          description: node.description,
          attributes: node.attributes,
        },
      }
    },
  )

  const edges: ReactFlowEdge[] = graph.edges.map((edge) => ({
    id: `e-${edge.id}`,
    type: 'myWay',
    source: `n-${edge.source}`,
    target: `n-${edge.target}`,
    label: typeLabel(edge.type),
    data: {
      originalId: edge.id,
      edgeType: edge.type,
      description: edge.description,
      attributes: edge.attributes,
    },
    ariaLabel: typeLabel(edge.type),
  }))

  return {
    nodes,
    edges,
  }
}
