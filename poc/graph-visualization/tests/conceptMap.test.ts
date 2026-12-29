import test from 'node:test'
import assert from 'node:assert/strict'
import { annotationPanelShift, anchor, cardBox, cardOrigin, connectionPath, layoutPoint, panelShift, shellScale } from '../src/react-flow/mapGeometry.ts'
import { mapPresentation } from '../src/react-flow/mapPresentation.ts'
import { toReactFlowElements } from '../src/react-flow/adapter.ts'

test('card widths and selection preserve the persisted anchor across drag and reload', () => {
  for (const width of [160, 189, 229]) {
    const [ox, oy] = cardOrigin(width)
    const xy = layoutPoint(350, 193)
    assert.equal(xy.x - ox*width + width/2, 350)
    assert.equal(xy.y - oy*50 + 25, 193)
    const moved = { x: xy.x + 47.5, y: xy.y - 3 }
    assert.deepEqual(layoutPoint(moved.x + anchor.x, moved.y + anchor.y), moved)
  }
})

test('29 and 68 percent are inclusive after shell scaling, 12px is a screen minimum', () => {
  for (const width of [1280, 1440]) {
    const scale = shellScale(width)
    for (const zoom of [.16, .28999, .29, .40, .67999, .68, .70, 1, 1.25]) {
      const box = cardBox(189, zoom*scale, scale)
      assert.equal(box.mini, zoom < .29)
      assert.equal(box.mid, zoom < .68)
      if (!box.mini) assert.ok(box.font*scale >= 12)
      if (box.mid && !box.mini) assert.ok(box.height*scale >= 18)
      if (zoom === .40) assert.equal(box.height*scale, 18.05)
      if (zoom === .68) assert.equal(box.height, 43)
      if (zoom === 1) assert.equal(box.height, 50)
    }
  }
})

test('panel clearance is measured in screen pixels and relative to the unshifted camera', () => {
  assert.equal(panelShift(355 + 189/2, 1080), 0)
  assert.equal(panelShift(1084 + 80, 1080), -108)
  assert.equal(panelShift(1056, 1080), 0)
  const right = 934.36 + 80*.80869
  assert.equal(right + panelShift(right, 960), 936)
})

const graph = toReactFlowElements({
  user_id: 1, meta: { nodes_count: 4, edges_count: 4 },
  nodes: [1,2,3,4].map(id => ({ id, label: 'Людина ' + id, type: 'legacy', description: null, attributes: {} })),
  edges: [[1,2], [1,2], [2,3], [3,4]].map(([source,target], i) =>
    ({ id: i+1, source, target, type: 'link' + i, description: null, attributes: {} })),
})

test('parallel ports split vertical and horizontal paths without changing direction', () => {
  const { lines } = mapPresentation(graph.nodes, graph.edges, null, null, false, false)
  assert.deepEqual(lines.slice(0,2).map(e => e.data?.port), [-12, 12])
  for (const [x,y] of [[0,120], [300,0], [0,-120], [-300,0]]) {
    const a = { x: 0, y: 0, width: 160, height: 50 }
    const paths = lines.slice(0,2).map(e => connectionPath(a, { ...a, x, y }, e.data!.port!, !!e.data!.parallel, false))
    assert.notEqual(paths[0].path, paths[1].path)
    assert.notEqual(paths[0].arrow, paths[1].arrow)
  }
})

test('direct neighbours, endpoints, groups, paths and reset leave context visible', () => {
  const nodes = graph.nodes.map(n => ({ ...n, selected: n.id === 'n-2' }))
  const item = mapPresentation(nodes, graph.edges, null, null, false, false)
  assert.deepEqual(item.cards.map(n => n.data.badge), ['←',undefined,'→',undefined])
  assert.deepEqual(item.lines.map(e => e.data?.tone), ['incoming','incoming','outgoing',undefined])
  const edge = mapPresentation(graph.nodes, graph.edges.map(e => ({ ...e, selected: e.id === 'e-1' })), null, null, false, false)
  assert.deepEqual(edge.cards.map(n => n.data.badge), ['1','2',undefined,undefined])
  assert.ok(edge.lines[0].zIndex! > edge.lines[1].zIndex!)
  const group = mapPresentation(nodes, graph.edges, null, { nodeIds: new Set(['n-2','n-3']) }, false, false)
  assert.deepEqual(group.cards.map(n => n.data.badge), [undefined,'✓','✓',undefined])
  const path = mapPresentation(graph.nodes, graph.edges, { badges: new Map([['n-1','1']]), edges: new Set(['e-2']) }, null, false, false)
  assert.equal(path.lines[1].data?.tone, 'outgoing')
  const reset = mapPresentation(graph.nodes, graph.edges, null, null, false, false)
  assert.ok(reset.cards.every(n => !n.data.badge && !n.style?.opacity))
  assert.ok(reset.lines.every(e => !e.data?.tone))
})

test('annotations shift only for panel overlap when the entire area fits', () => {
  const shift = (right:number, width:number, height:number) => annotationPanelShift(right,width,height,0,1080,720)
  assert.equal(shift(1080,500,200),0)
  assert.equal(shift(1150,500,200),-94)
  assert.equal(shift(1150,1080,200),-70)
  assert.equal(shift(1150,1081,200),0)
  assert.equal(shift(1150,500,721),0)
})
