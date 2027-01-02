// Isolated Revision 03 graph. No workspace requests may leave the page.
const { chromium } = require(process.env.MYWAY_PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict')
const origin = new URL(process.env.MYWAY_TEST_ORIGIN || 'http://127.0.0.1:5214')
if (!['localhost','127.0.0.1'].includes(origin.hostname)) throw Error('Use a local test server')

async function verify(page) {
  await page.route('**/api/**', route=>route.abort())
  const view = page.locator('.connection-view')
  const count = view.locator('.outgoing-count')
  const key = code=>page.keyboard.press(code)
  const line = id=>page.locator('[data-id=e-'+id+'] .map-trace')
  const load = async size=>{
    await page.goto(new URL('/tests/browser/stage26.html?size='+size,origin).href)
    await page.locator('.react-flow-container').waitFor()
    await line(1).waitFor()
  }
  const checkButtons = async names=>{
    const buttons = names.map(name=>page.locator('aside').getByRole('button',{name,exact:true}))
    const borders = await Promise.all(buttons.map(b=>b.evaluate(el=>getComputedStyle(el).borderTop)))
    // Chrome rounds borders to a physical pixel at the shell's responsive zoom.
    const pixel = 1440 / page.viewportSize().width
    assert.deepEqual(borders,names.map(()=>pixel+'px solid rgb(198, 208, 208)'))
  }
  await load(2)
  await page.click('[data-id=n-1]')
  await checkButtons(['Edit','Select branch','Paths to start'])
  await page.locator('aside .connection').first().click()
  await view.waitFor()
  await checkButtons(['Edit','Find path','Move closer'])
  assert.equal(await view.locator('.outgoing-nav').count(),0)
  await view.locator('.endpoints button').last().click()
  await page.locator('.inspector[aria-label="Ніч короткого кіно"]').waitFor()

  await load(6)
  const coords = ()=>page.locator('.react-flow__node').evaluateAll(nodes=>
    nodes.map(el=>[el.dataset.id,el.style.transform]).sort())
  const initial = await coords()
  const style = ()=>line(1).evaluate(el=>{
    const s = getComputedStyle(el)
    return [s.stroke,s.strokeWidth,s.opacity]
  })
  const point = await line(1).evaluate(el=>{
    const p = el.getPointAtLength(el.getTotalLength()/2).matrixTransform(el.getScreenCTM())
    return [p.x,p.y]
  })
  assert.deepEqual(await style(),['rgb(120, 147, 154)','1.35px','0.78'])
  await page.mouse.move(...point)
  await page.locator('.map-tip').waitFor()
  assert.deepEqual(await style(),['rgb(80, 125, 141)','2.4px','1'])
  await page.mouse.click(...point)
  await page.mouse.move(5,5)
  await view.waitFor()
  assert.deepEqual(await style(),['rgb(172, 84, 44)','3.6px','1'])
  assert.equal(await count.innerText(),'1 of 2 outgoing connections')
  const prev = view.getByRole('button',{name:'← Previous'})
  await prev.focus()
  await key('Enter')
  await page.waitForSelector('[data-id=e-4] .map-trace[stroke="#ac542c"]')
  assert.equal(await count.innerText(),'2 of 2 outgoing connections')
  assert.ok(await prev.evaluate(e=>e===document.activeElement))
  assert.match(await view.locator('.endpoints').innerText(),/Марта Лісова/)
  await view.getByRole('button',{name:'Next →'}).click()
  assert.equal(await count.innerText(),'1 of 2 outgoing connections')
  assert.deepEqual(await coords(),initial)
  assert.match(await page.locator('.layout-status').innerText(),/Saved/)
  await key('F2')
  await page.getByText('Change endpoints').click()
  await page.fill('[data-end=to]','Draft')
  await key('Escape')
  await key('Escape')
  await page.getByText('Keep editing').click()
  assert.equal(await page.inputValue('[data-end=to]'),'Draft')
  await key('Escape')
  await page.getByText('Discard changes',{exact:true}).click()
  await page.click('.find')
  await page.locator('.map-filters select').last().selectOption('met')
  await page.fill('#react-flow-graph-search','Ліра')
  await page.click('[data-result=edge-4]')
  await view.waitFor()
  assert.equal(await view.locator('.outgoing-nav').count(),0)
  assert.equal(await page.locator('.filter-chips button').count(),1)
  await page.getByText(/Back to results/).click()
  assert.equal(await page.inputValue('#react-flow-graph-search'),'Ліра')
}

;(async()=>{
  const browser = await chromium.launch({channel:'chrome'})
  try {
    for (const viewport of [{width:1440,height:900},{width:1280,height:720}]) {
      const page = await browser.newPage({viewport,deviceScaleFactor:1})
      page.setDefaultTimeout(8000)
      await verify(page)
      await page.close()
      console.log('Connection view verified',viewport)
    }
  } finally { await browser.close() }
})()
