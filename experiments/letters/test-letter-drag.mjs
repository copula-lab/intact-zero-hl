// A mouse-only disturbance against an unmodified web build. Advance with
// the public Step button between pointer inputs to repeat their timing.
import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const url=process.argv[2]||'http://127.0.0.1:4187/',out=process.argv[3]||'/tmp/letter-pointer'
const seed=+(process.env.SEED||3632321)
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
const errors=[],read=s=>page.locator(s).textContent(),click=s=>page.locator(s).click()
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
const shot=label=>page.screenshot({path:out+'/'+label+'.png'})
const collision=process.env.COLLISION==='1'
const report={url,seed,collision,samples:[],errors}
const walk=async t=>{
  const at=await page.evaluate(t=>{
    const get=s=>document.querySelector(s),step=get('#step')
    const [m,s]=get('#clock').textContent.split(':')
    let n=Math.round((t-(m*60+Number(s)))*500)
    while(n-->0&&!step.disabled&&get('#state').textContent==='Paused')step.click()
    return [get('#clock').textContent,get('#phase').textContent,get('#progress').textContent,get('#pairs').textContent,get('#state').textContent,get('#log').firstChild.innerText]
  },t)
  report.samples.push(at)
  console.log(...at)
}
try{
  await page.goto(url+'#lab?task=jepa_arrange&mode=rgb&word=JEPA&seed='+seed)
  await page.locator('#loading').waitFor({state:'hidden',timeout:55000})
  if(await read('#state')==='Live')await click('#play')
  await click('[data-view=top]')
  const {x,y,width,height}=await page.locator('#scene').boundingBox()
  const scale=height/(2*(Math.max(1.52,1.07*height/width/.55)-.005)*Math.tan(31*Math.PI/360))
  const point=(u,v)=>[x+width/2+u*scale,y+height/2+(.048-v)*scale]
  const drag=async (from,to,end,bend,via)=>{
    await page.mouse.move(...point(...from))
    await page.mouse.down()
    if(bend){await page.mouse.move(...point(...bend),{steps:6});await walk(via)}
    await page.mouse.move(...point(...to),{steps:6})
    await walk(end)
    await page.mouse.up()
  }
  // Preserve the original horizontal-force disturbance on newer builds.
  await page.keyboard.down('Shift')
  await walk(14.54)
  await shot('placed')
  if(collision){
    // A shorter diagonal path lets E clip J as A lands on P.
    await drag([-.0395,-.112],[-.1365,-.006],15.70)
    await walk(16.42)
    await drag([.0165,-.131],[.0955,-.131],17.20)
    await walk(18.59)
    await shot('collision')
  }else{
    // Move P out of place while the robot is picking up A. Once it has
    // committed to the transfer, slide P underneath the intended landing.
    await drag([.0165,-.131],[.0955,-.032],16.32,[.0165,-.032],15.42)
    await walk(16.42)
    await shot('moved')
    await drag([.0955,-.032],[.0955,-.131],17.26)
    await walk(17.64)
    await drag([-.0395,-.112],[-.1365,-.006],18.98,[-.0395,-.006],18.49)
  }
  await page.keyboard.up('Shift')
  await walk(19.01)
  report.dragLog=await page.locator('#log li').allInnerTexts()
  await shot('stack')
  await click('[data-view=front]')
  await walk(19.15)
  await shot('front')
  await walk(24)
  await walk(32.798)
  await shot('compare')
  await walk(50)
  report.log=await page.locator('#log li').allInnerTexts()
  report.result=await read('#state')
  console.log(report.log.slice(-11))
  await shot('final')
  await writeFile(out+'/report.json',JSON.stringify(report,null,2)+'\n')
  assert.deepEqual(errors,[])
  assert.ok(report.dragLog.some(a=>a.includes('Dragging P')))
  assert.ok(report.dragLog.some(a=>a.includes('Dragging E')))
  if(collision)assert.equal(report.samples.find(s=>s[0]==='00:18.590')[2],'0 / 4')
  else assert.deepEqual(report.samples.find(s=>s[0]==='00:19.010').slice(2,4),['1 / 4','3 / 4 pairs'])
  const retries=report.log.filter(e=>e.includes('Replanning the grasp'))
  if(process.env.ORIGINAL){
    assert.equal(report.result,'Miss')
    assert.match(report.log[0],/Time limit/)
    assert.ok(retries.length>=3)
  }else{
    assert.match(report.log.join(' '),/A on top/)
    assert.equal(retries.length,0)
    assert.equal(report.result,'Done')
    assert.equal(report.samples.at(-1)[2],'4 / 4')
    assert.match(report.log[0],/Released and settled/)
  }
} finally{await browser.close()}
