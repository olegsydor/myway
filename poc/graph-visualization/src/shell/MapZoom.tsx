import { useReactFlow, useStore, useViewport } from '@xyflow/react'
import { Icon } from './Icon'

export function MapZoom({ fit }: { fit: () => void }) {
  const { zoomIn, zoomOut, zoomTo } = useReactFlow()
  const { zoom } = useViewport()
  // React Flow includes the shell scale in its viewport. The readout uses design units.
  const scale = useStore(state => Math.min(1, Math.max(.84, state.width / 1440)))
  return <div className="map-zoom react-flow__controls">
    <button title="Zoom out" onClick={() => void zoomOut()}><Icon name="minus" /></button>
    <button title="Actual size" onClick={() => void zoomTo(scale)}>{Math.round(zoom / scale * 100)}%</button>
    <button title="Zoom in" onClick={() => void zoomIn()}><Icon name="plus" /></button>
    <i />
    <button title="Fit map" onClick={fit}><Icon name="fit" /></button>
  </div>
}
