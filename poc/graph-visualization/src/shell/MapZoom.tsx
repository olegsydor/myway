import { useReactFlow, useStore, useViewport } from '@xyflow/react'
import { shellScale } from '../react-flow/mapGeometry'
import { Icon } from './Icon'

export function MapZoom({ fit }: { fit: () => void }) {
  const { setViewport, getViewport, getZoom } = useReactFlow()
  const { zoom } = useViewport()
  // React Flow includes the shell scale in its viewport. The readout uses design units.
  const scale = useStore(state => shellScale(state.width))
  function zoomTo(value: number) {
    const { x, y } = getViewport()
    const right = document.querySelector('.workspace-panel:not([hidden])')?.getBoundingClientRect().left ?? innerWidth
    const factor = Math.max(.05, Math.min(4, value)) / getZoom()
    return setViewport({ x: right/2 + (x-right/2)*factor, y: innerHeight/2 + (y-innerHeight/2)*factor, zoom: value })
  }
  return <div className="map-zoom react-flow__controls">
    <button title="Zoom out" onClick={() => void zoomTo(zoom * .8)}><Icon name="minus" /></button>
    <button title="Actual size" onClick={() => void zoomTo(scale)}>{Math.round(zoom / scale * 100)}%</button>
    <button title="Zoom in" onClick={() => void zoomTo(zoom * 1.25)}><Icon name="plus" /></button>
    <i />
    <button title="Fit map" onClick={fit}><Icon name="fit" /></button>
  </div>
}
