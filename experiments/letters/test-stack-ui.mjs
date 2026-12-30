// Exercise the released controls and image inspector in an anonymous browser.
import {chromium} from 'playwright-core'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const root=process.argv[2]||'http://127.0.0.1:4187/'
const out=process.argv[3]||'/tmp/stack-ui'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
const errors=[],read=s=>page.locator(s).textContent(),click=s=>page.locator(s).click()
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
const shot=label=>page.screenshot({path:out+'/'+label+'.png',fullPage:true})
const href='#lab?task=jepa_arrange&word=JEPA&seed=3632321&mode=rgb&stack=1'
try{
  const first=await page.goto(root+href,{waitUntil:'load',timeout:70000})
  assert.equal(first.status(),200)
  assert.equal(first.request().redirectedFrom(),null)
  await page.locator('#loading').waitFor({state:'hidden',timeout:60000})
  if(await read('#state')==='Live')await click('#play')
  await shot('start')
  const log=await read('#log')
  console.log(await read('#state'),log,errors)
  assert.match(log,/A on top · 10 mm higher · setting aside/)
  assert.equal(await read('#progress'),'1 / 4')
  assert.equal(await read('#pairs'),'3 / 4 pairs')
  for(const selector of ['a.brand','footer a.provider']){
    const a=page.locator(selector)
    assert.equal(await a.getAttribute('href'),'https://www.copulalab.com/')
    assert.equal(await a.getAttribute('target'),'_blank')
    assert.match(await a.getAttribute('rel'),/noopener/)
    assert.ok(await a.isVisible())
    if(process.env.CHECK_LINKS){
      const before=await read('#clock')
      const [child]=await Promise.all([page.waitForEvent('popup'),a.click()])
      await child.waitForLoadState('domcontentloaded',{timeout:45000})
      assert.equal(new URL(child.url()).origin,'https://www.copulalab.com')
      assert.ok(await child.evaluate(()=>!window.opener))
      console.log(selector,child.url(),await child.title())
      await child.close()
      assert.equal(await read('#clock'),before)
      assert.equal(await read('#state'),'Paused')
    }
  }
  assert.equal(await read('footer .provider'),'Provided by Copula')
  assert.equal(page.url(),root+href)
  assert.equal(await page.locator('#stackExample').getAttribute('href'),href)
  await click('#source')
  assert.equal(await read('#code'),await readFile('src/letter-recovery.js','utf8'))
  await click('#dismiss')
  await click('#snapshot')
  const views=[]
  for(const side of ['top','left','right']){
    await click('[data-eye='+side+']')
    assert.ok(await page.locator('[data-eye='+side+'][aria-pressed=true]').isVisible())
    views.push(await page.locator('#enlarged').evaluate(c=>c.toDataURL()))
    console.log(await read('#frameMeta'))
    await shot(side)
  }
  assert.equal(new Set(views).size,3)
  await click('#closeImage')
  await click('[data-speed="2"]')
  await click('#play')
  await page.waitForFunction(()=>['Miss','Done'].includes(document.querySelector('#state').textContent),null,{timeout:90000})
  await shot('end')
  const report={url:page.url(),status:first.status(),state:await read('#state'),clock:await read('#clock'),progress:await read('#progress'),log:await page.locator('#log li').allInnerTexts(),errors}
  console.log(report.state,report.clock,report.progress)
  assert.equal(report.state,'Done')
  assert.equal(report.progress,'4 / 4')
  for(const s of ['#left','#right'])assert.equal(await read(s),'Open')
  for(const w of [1024,390,320]){
    await page.setViewportSize({width:w,height:844})
    await shot('mobile-'+w)
    for(const selector of ['a.brand','footer a.provider'])assert.ok(await page.locator(selector).isVisible())
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
    await click('#snapshot')
    await click('[data-eye=right]')
    assert.ok(await page.locator('#inspector').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
    await click('#closeImage')
  }
  await page.setViewportSize({width:1440,height:900})
  await click('#reset')
  assert.match(await read('#log'),/on top/)
  await click('#shuffle')
  assert.doesNotMatch(await read('#log'),/on top/)
  assert.ok(!page.url().includes('stack=1'))
  await click('#stackExample')
  await page.waitForFunction(()=>document.querySelector('#log').textContent.includes('on top'))
  await click('[data-task=marker_insert]')
  await click('#snapshot')
  assert.ok(!await page.locator('#cameraChoices').isVisible())
  await click('#closeImage')
  await click('[data-task=jepa_arrange]')
  assert.ok(!page.url().includes('stack=1'))
  assert.deepEqual(errors,[])
  await writeFile(out+'/check.json',JSON.stringify(report,null,2)+'\n')
} catch(e){
  await shot('failure')
  console.error(errors)
  throw e
} finally{await browser.close()}
