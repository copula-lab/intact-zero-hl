// Move visible parts directly on the main canvas. Read the edited start
// back from the independent layout dialog, then run to physical release.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
const root=process.argv[2]||'http://127.0.0.1:4187/',out=process.argv[3]||'runs/objects'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
const errors=[],rows=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
const click=s=>page.locator(s).click(),read=s=>page.locator(s).textContent()
const shot=name=>page.screenshot({path:out+'/'+name+'.png',fullPage:true})
const pause=async()=>{if(await read('#state')==='Live')await click('#play')}
const layout=async()=>{
  await click('#editStart')
  const pieces=page.locator('#pieces button'),arr=[]
  for(let i=0;i<await pieces.count();i++){
    await pieces.nth(i).click()
    arr.push([...((await read('#coordinates')).matchAll(/-?\d+/g))].map(m=>Number(m[0])))
  }
  await click('#discard')
  return arr
}
const tests=[
  ['marker_insert',[[0,-205,-62],[1,199,-51]],1.55,1.5,.009,0,'2 / 2'],
  ['airpods_insert',[[0,-114,-37]],1.30,.96,.008,0,'Closed'],
  ['rubiks_turn',[[0,21,-19]],1.48,1.6,.03,.18,'6 / 6']
]
try{
  const response=await page.goto(root+'#lab?task=marker_insert&mode=rgb&seed=3632321')
  assert.equal(response.status(),200)
  await page.locator('#loading').waitFor({state:'hidden',timeout:65000})
  for(const [task,moves,depth,width,z,center,expected] of tests){
    if(task!=='marker_insert')await click('[data-task='+task+']')
    await pause()
    const current=await layout()
    await click('[data-view=top]')
    const {x,y,width:w,height:h}=await page.locator('#scene').boundingBox()
    const k=h/(2*(Math.max(depth,width*h/w/.55)+center-z)*Math.tan(31*Math.PI/360))
    const [cx,cy]=task==='airpods_insert'?[-50,20]:[0,0]
    const xy=([a,b])=>[x+w/2+(a-cx)*k/1000,y+h/2-(b-cy)*k/1000]
    const seed=(await read('#runSeed')).match(/\d+/)[0],scramble=await read('#mixMoves')
    for(const [i,u,v] of moves){
      const before=current[i]
      await shot(task+'-'+i+'-before')
      await page.mouse.move(...xy(before))
      assert.equal(await page.locator('#scene').evaluate(e=>e.style.cursor),'grab')
      if(task==='marker_insert'&&i===0){
        await page.mouse.down()
        await page.mouse.move(...xy([u,v]),{steps:5})
        await page.locator('#dropTarget').waitFor({state:'visible'})
        await page.keyboard.press('Escape')
        await page.mouse.up()
        assert.equal(await read('#state'),'Paused')
        assert.equal(await page.locator('#dropTarget').isVisible(),false)
        assert.deepEqual(await layout(),current)
        await page.mouse.move(...xy(before))
      }
      await page.mouse.down()
      await page.mouse.move(...xy([u,v]),{steps:6})
      await page.locator('#dropTarget').waitFor({state:'visible',timeout:2000})
      await shot(task+'-'+i+'-drag')
      await page.mouse.up()
      await page.waitForFunction(()=>document.querySelector('#runSeed').textContent.startsWith('Edited'),null,{timeout:3000})
      assert.equal(await read('#state'),'Paused')
      assert.ok((await read('#runSeed')).includes(seed))
      if(task==='rubiks_turn')assert.equal(await read('#mixMoves'),scramble)
      const after=await layout()
      const [a,b,t]=after[i]
      console.log(task,i,before,after[i])
      assert.ok(Math.hypot(a-u,b-v)<3)
      assert.ok(Math.hypot(a-before[0],b-before[1])>=5)
      assert.equal(t,before[2])
      after.forEach((p,j)=>{if(i!==j)assert.deepEqual(current[j],p)})
      current[i]=after[i]
      rows.push({task,i,before,after:after[i],expected:[u,v],seed})
    }
    await shot(task+'-new')
    await click(task==='rubiks_turn'?'[data-speed="4"]':'[data-speed="2"]')
    await click('#play')
    await page.waitForFunction(()=>['Miss','Done'].includes(document.querySelector('#state').textContent),null,{timeout:85000})
    console.log(task,await read('#state'),await read('#progress'),await read('#clock'))
    assert.equal(await read('#state'),'Done')
    assert.equal(await read('#progress'),expected)
    for(const side of ['#left','#right'])assert.equal(await read(side),'Open')
    await shot(task+'-done')
    rows.at(-1).finish=await read('#progress')
  }
  assert.deepEqual(errors,[])
}catch(e){
  console.log(errors,await read('#state'),await read('#log'))
  await shot('failed')
  throw e
}finally{
  await writeFile(out+'/objects.json',JSON.stringify({root,rows,errors},null,2)+'\n')
  await browser.close()
}
