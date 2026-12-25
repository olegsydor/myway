import { Handle, Position, useStore, type NodeProps } from '@xyflow/react'
import type { ReactFlowNode } from './adapter'
import { Icon } from '../shell/Icon'
import { typeColors } from './graphAppearance'
import { cardBox, labelLines, shellScale } from './mapGeometry'
import './MyWayNode.css'

export function MyWayNode({ data, selected }: NodeProps<ReactFlowNode>) {
  const zoom = useStore(s => s.transform[2])
  const scale = useStore(s => shellScale(s.width))
  const { z, width, height, font, mini, mid } = cardBox(data.width, zoom, scale)
  const { badge, member, nodeType, label } = data
  const [bg, fg] = Object.hasOwn(typeColors, nodeType) ? typeColors[nodeType] : ['#e9edea', '#617184']
  const blue = '#284e69', rust = '#ac542c', paper = '#fffefa'
  const picked = selected && !member
  const accent = member || picked || badge === '←' ? blue : badge === '•' ? '#956821' : rust
  const radius = nodeType === 'person' ? height/2 : Math.min(12, height*.22)
  const rad = Math.min(18, 16*z)
  const direction = mid && !mini && (badge === '←' || badge === '→')
  const padding = mid ? (picked ? 7 : 6)/scale : rad*2+16*z
  const endPadding = mid ? (direction ? 11/scale : padding) : 10*z
  const weight = picked && !mid ? 500 : 400
  const lines = mini ? [] : labelLines(label, width-padding-endPadding, font, mid, weight)
  const marker = picked || member || badge ? accent : nodeType === 'person' ? '#64869b' : fg
  return <>
    <Handle type="target" position={Position.Left} />
    <svg className="my-way-node" aria-hidden="true" width={width/z} height={height/z}
      viewBox={`0 0 ${width} ${height}`} data-mode={mini ? 'marker' : mid ? 'compact' : 'full'}>
      <rect className="base" width={width} height={height} rx={radius}
        fill={mini ? marker : picked ? blue : badge === '•' ? '#fff1cc' : paper}
        stroke={mini ? picked ? paper : 'none' : picked || badge ? accent : '#d6dbd4'}
        strokeWidth={badge || (mini && picked) ? 2 : 1} strokeDasharray={badge === '✓' ? '5 3' : undefined} />
      {!mid && <g transform={`translate(${rad+9*z} ${height/2})`}>
        <circle r={rad} fill={picked ? '#456a82' : bg} />
        <g transform={`translate(${-rad*.57} ${-rad*.57}) scale(${rad*1.14/19})`} color={picked ? 'white' : fg}>
          <Icon name={Object.hasOwn(typeColors, nodeType) ? nodeType : 'unknown'} />
        </g>
      </g>}
      {lines.map((line, i) => <text key={i} x={padding}
        y={height/2+font*.34+(i-(lines.length-1)/2)*font*1.14}
        fontWeight={weight} fill={picked ? 'white' : '#435e6b'} fontSize={font}>{line}</text>)}
      {picked && !mini && [0, width].map(x => <circle key={x} cx={x} cy={height/2}
        r={3.5} fill={paper} stroke={blue} strokeWidth={1.6} />)}
      {badge && (!mini || /^\d|↑/.test(badge)) && <g transform={direction
        ? `translate(${width-3/scale} ${2/scale}) scale(${.72/scale})`
        : `translate(${width-6} 1)`}>
        <circle r={10} fill={accent} stroke={paper} strokeWidth={1.4} />
        <text y={4} fontSize={12} fill="white" textAnchor="middle">{badge}</text>
      </g>}
    </svg>
    <Handle type="source" position={Position.Right} />
  </>
}
