// Layout XY is the top left of the original 140 × 59 footprint. React Flow's
// per-node origin keeps that stored point stable even when a title changes.
export const anchor = { x: 70, y: 29.5 }
export function layoutPoint(x: number, y: number) {
  return { x: x - anchor.x, y: y - anchor.y }
}
export function cardOrigin(width: number): [number, number] {
  return [.5 - anchor.x / width, .5 - anchor.y / 50]
}
export function shellScale(width: number) {
  return Math.min(1, Math.max(.84, width / 1440))
}

let context: CanvasRenderingContext2D | null
function measure(size: number, weight: 400 | 500) {
  context ??= document.createElement('canvas').getContext('2d')
  if (!context) throw Error('Cannot measure map labels')
  context.font = weight + ' ' + size + 'px "Helvetica Neue", Arial'
  return context
}
export function cardWidth(name: string) {
  // Keep the approved footprint independent of the displayed label weight.
  const text = typeof document === 'undefined' ? name.length * 8 : measure(14.5, 500).measureText(name).width
  return Math.max(160, Math.min(229, Math.round(text + 71)))
}
export function labelLines(name: string, width: number, size: number, single: boolean, weight: 400 | 500) {
  const ctx = measure(size, weight)
  const fits = (value: string) => ctx.measureText(value).width <= width
  if (fits(name)) return [name]
  const lines: string[] = []
  let rest = name
  if (!single) {
    let first = ''
    for (const word of name.split(/(?<=-)| /)) {
      const next = first + (first && !first.endsWith('-') ? ' ' : '') + word
      if (!fits(next)) break
      first = next
    }
    if (first) {
      lines.push(first)
      rest = name.slice(first.length).trimStart()
      if (fits(rest)) return [...lines, rest]
    }
  }
  const chars = Array.from(rest)
  let low = 0, high = chars.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (fits(chars.slice(0, mid).join('') + '…')) low = mid
    else high = mid - 1
  }
  const prefix = chars.slice(0, low).join('')
  return [...lines, (single ? prefix.trimEnd() : prefix) + '…']
}

// Dimensions in design pixels after map zoom, before shell scaling.
export function cardBox(base: number, zoom: number, scale: number) {
  const z = zoom / scale
  const mini = z < .29 - 1e-9
  const mid = z < .68 - 1e-9
  const width = mini ? Math.max(6, 94*z) : base*z
  const height = mini ? Math.max(4, 37*z) : mid ? Math.max(18.05/scale, 42*z) : Math.max(43, 50*z)
  // SVG viewport dimensions are rounded to subpixels in Chrome.
  const font = Math.max(12.1/scale, mid ? Math.min(13, 22*z) : Math.min(17, Math.max(12.5, 14.5*z)))
  return { z, mini, mid, width, height, font }
}

export function panelShift(right: number, panelLeft: number) {
  return Math.min(0, panelLeft - 24 - right)
}

export function annotationPanelShift(right: number, width: number, height: number,
  left: number, panelLeft: number, availableHeight: number) {
  if (right <= panelLeft || width > panelLeft - left || height > availableHeight) return 0
  // Keep the usual panel gap only where it fits without clipping the opposite edge.
  return Math.max(left + width - right, panelShift(right, panelLeft))
}

type End = { x: number; y: number; width: number; height: number }
export function connectionPath(a: End, b: End, port: number, parallel: boolean, dense: boolean) {
  const vertical = Math.abs(a.x-b.x) < (a.width+b.width)*.51
  const dir = Math.sign(vertical ? b.y-a.y : b.x-a.x) || 1
  if (vertical) {
    const y = a.y + dir*a.height/2
    const v = b.y - dir*(b.height/2+3)
    const u = b.x + (parallel ? port : 0)
    const m = (v+y)/2
    return { path: `M${a.x} ${y}C${a.x} ${m} ${u} ${m} ${u} ${v}`,
      arrow: `M${u-4} ${v-dir*6}l4 ${dir*6} 4 ${-dir*6}` }
  }
  const x = a.x + dir*a.width/2
  const u = b.x - dir*(b.width/2+3)
  const v = b.y + port
  const l = (u-x)*(dense ? .37 : .5)
  return { path: `M${x} ${a.y}C${x+l} ${a.y} ${u-l} ${v} ${u} ${v}`,
    arrow: `M${u-dir*6} ${v-4}l${dir*6} 4 ${-dir*6} 4` }
}
