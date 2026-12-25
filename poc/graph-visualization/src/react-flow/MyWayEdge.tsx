import { useStore, type EdgeProps } from '@xyflow/react'
import type { ReactFlowEdge } from './adapter'
import { cardBox, connectionPath, shellScale } from './mapGeometry'
import './MyWayEdge.css'

export function MyWayEdge({ source, target, sourceX, sourceY, targetX, targetY, selected, data }: EdgeProps<ReactFlowEdge>) {
  const zoom = useStore(s => s.transform[2])
  const scale = useStore(s => shellScale(s.width))
  const sw = useStore(s => s.nodeLookup.get(source)?.width ?? 0)
  const tw = useStore(s => s.nodeLookup.get(target)?.width ?? 0)
  const a = cardBox(sw, zoom, scale), b = cardBox(tw, zoom, scale)
  const { mini, mid, z } = a
  const { tone, dense, parallel, port = 0 } = data ?? {}
  const hot = selected || (tone && tone !== 'muted')
  const color = hot ? tone === 'incoming' ? '#284e69' : '#ac542c' : '#78939a'
  // De-emphasize long crossings and background connections in overview.
  const background = z > .35 && (Math.hypot(targetX-sourceX, targetY-sourceY) > 550)
  const thickness = hot ? mini ? 1.3 : selected ? 3.6 : 2.4 : mini ? .85 : dense ? 1.12 : 1.35
  const { path, arrow } = connectionPath(
    { ...a, x: (sourceX-sw/2)*z, y: sourceY*z },
    { ...b, x: (targetX+tw/2)*z, y: targetY*z },
    port*Math.min(1,z), !!parallel, !!dense)
  return <g transform={`scale(${1/z})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
    {hot && !mini && (!dense || selected) && <path d={path} stroke="#f7f6f0" strokeWidth={thickness+4} />}
    <path className="map-trace" d={path} stroke={color} strokeWidth={thickness}
      opacity={hot ? 1 : mini ? .58 : background ? .29 : tone === 'muted' ? .36 : .78}
      strokeDasharray={tone === 'roots' ? '7 4' : undefined} />
    {(!mid || hot) && <path d={arrow} stroke={color} strokeWidth={hot ? 2.2 : 1.6} />}
    <path className="my-way-edge__interaction" d={path} stroke="transparent"
      strokeWidth={mini ? 8 : 14} pointerEvents="stroke" />
  </g>
}
