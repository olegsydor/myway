// CP6. The fixture intercepts fetch in the page. Never submit to an external workspace.
const { chromium } = require(process.env.MYWAY_PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict')
const origin = new URL(process.env.MYWAY_TEST_ORIGIN || 'http://127.0.0.1:5266')
if (!['localhost','127.0.0.1'].includes(origin.hostname)) throw Error('Local sample required')

async function verify(page) {
  await page.route('**/api/**', route=>route.abort())
  await page.goto(new URL('/tests/browser/stage26.html?failSave=1',origin).href)
  const hit = name=>page.getByRole('button',{name,exact:true}).last().click()
  const card = id=>page.locator('[data-id=n-'+id+']')
  await card(6).waitFor()
  const baseline = await page.evaluate(async ()=>(await import('/src/shared/layoutApi.ts')).fetchLayout(1))

  // Unlike the DOM, a recovery snapshot includes hidden and offscreen cards.
  async function snapshot() {
    await page.waitForTimeout(800)
    const record = await page.evaluate(async ()=>{
      const {readLayoutRecovery} = await import('/src/react-flow/layoutRecoveryStorage.ts')
      return readLayoutRecovery('myway:stage26:revision03',1)
    })
    if (!record) {
      assert.equal(await page.locator('.layout-status button').count(),0)
      return baseline.positions
    }
    assert.deepEqual(record.annotations,baseline.annotations)
    return record.positions
  }
  function changed(before,after) {
    assert.deepEqual(after.map(p=>p.node_id),before.map(p=>p.node_id))
    return after.filter((p,i)=>p.x!==before[i].x || p.y!==before[i].y).map(p=>p.node_id)
  }
  await card(6).click()
  await hit('Select branch')
  // All original widths contribute, even when the filter leaves only one visible card.
  const branch = [6,7,8,11,12,16]
  const widths = new Map()
  for (const id of branch) widths.set(id,await card(id).evaluate(node=>node.offsetWidth))
  await page.click('.find')
  await page.locator('.map-filters select').first().selectOption('person')
  await page.click('.selection-return')
  assert.match(await page.locator('.selection-count').innerText(),/6 selected · 1 visible · 5 hidden/)
  for (const side of ['left','right']) {
    const sign = side==='left' ? -1 : 1
    const bounds = baseline.positions.filter(n=>widths.has(n.node_id))
      .map(n=>n.x+sign*widths.get(n.node_id)/2)
    const edge = (sign===-1 ? Math.min : Math.max)(...bounds)
    const expected = baseline.positions.map(n=>widths.has(n.node_id)
      ? {...n,x:edge-sign*widths.get(n.node_id)/2} : n)
    await page.click('[data-application-menu=arrange]')
    await page.getByRole('menuitem',{name:'Align '+side,exact:true}).click()
    assert.deepEqual(await snapshot(),expected)
    await hit('Align '+side)
    await hit('Undo')
    assert.deepEqual(await snapshot(),baseline.positions)
  }
  await hit('Show all types')
  await card(7).click({modifiers:['Meta']})
  await hit('Grid')
  assert.deepEqual(changed(baseline.positions,await snapshot()),[6,7,8,11,12,16])
  await hit('Undo')
  await hit('Convert to manual group')
  await card(11).click({modifiers:['Meta']})
  await hit('Fit selection')
  await hit('Grid')
  const arranged = await snapshot()
  assert.deepEqual(changed(baseline.positions,arranged),[6,7,8,12,16])
  const box = await card(12).boundingBox()
  const x=box.x+box.width/2, y=box.y+box.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x-55,y+68,{steps:12})
  await page.mouse.up()
  const moved = await snapshot()
  assert.deepEqual(changed(arranged,moved),[6,7,8,12,16])
  assert.match(await page.locator('.selection-count').innerText(),/5 selected/)
  assert.equal(await page.locator('.history button').first().getAttribute('data-tip'),'Undo move group')
  await hit('Undo')
  assert.deepEqual(await snapshot(),arranged)
  await page.keyboard.press('Meta+z')
  assert.deepEqual(await snapshot(),baseline.positions)
  await page.keyboard.press('Meta+Shift+z')
  await hit('Redo')
  assert.deepEqual(await snapshot(),moved)
  await page.evaluate(()=>window.dispatchEvent(new Event('stage26-reopen')))
  await hit('Restore')
  await hit('Dismiss recovery message')
  assert.ok(await page.locator('.history button').first().isDisabled())
  await page.keyboard.press('Meta+s')
  await hit('Retry save')
  await page.waitForSelector('.layout-status:not(:has(button)):has-text("Saved")')
  assert.deepEqual(await page.evaluate(async ()=>(await (await fetch('/api/layouts/1')).json()).positions),moved)
}

;(async()=>{
  const browser=await chromium.launch({channel:'chrome'})
  try {
    for(const viewport of [{width:1440,height:900},{width:1280,height:720}]) {
      const page=await browser.newPage({viewport,deviceScaleFactor:1})
      page.setDefaultTimeout(10000)
      await verify(page)
      await page.close()
      console.log('CP6 verified',viewport)
    }
  } finally { await browser.close() }
})()
