// Black-box mouse and touch checks using only visible controls and the event log.
import * as T from 'three'
import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const root=process.argv[2]||'http://127.0.0.1:4187/',out=process.argv[3]||'runs/play'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true})
const errors=[],logs=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
const click=s=>page.locator(s).click(),read=s=>page.locator(s).textContent()
const shot=name=>page.screenshot({path:out+'/'+name+'.png',fullPage:true})
const wait=async state=>page.waitForFunction(state=>document.querySelector('#state').textContent===state,state,{timeout:23000})
const settle=async()=>page.waitForFunction(()=>!['Moving','Dropping'].includes(document.querySelector('#state').textContent),null,{timeout:8500})
const pause=async()=>{if(await read('#state')==='Live')await click('#play')}
const finish=async label=>{
  await settle()
  if(await read('#state')==='Paused')await click('#play')
  await page.waitForFunction(()=>['Done','Miss'].includes(document.querySelector('#state').textContent),null,{timeout:75000})
  await record(label)
  assert.equal(await read('#state'),'Done')
  assert.equal(await read('#progress'),'4 / 4')
}
const record=async label=>{
  const row={label,state:await read('#state'),progress:await read('#progress'),time:await read('#clock'),log:await page.locator('#log li').allInnerTexts()}
  logs.push(row)
  console.log(label,row.state,row.progress,row.time,row.log.slice(0,2))
}
async function project(view='top'){
  await click('[data-view='+view+']')
  const {x,y,width:w,height:h}=await page.locator('#scene').boundingBox()
  const cam=new T.PerspectiveCamera(31,w/h,.005,12)
  const [target,offset,width]={
    front:[[0,.01,.237],[.077,-1.03,1.085],.94],
    top:[[0,.048,0],[0,-.001,1.52],1.07],
    close:[[0,-.053,.032],[.038,-.34,.545],.486]
  }[view]
  const delta=new T.Vector3(...offset)
  delta.setLength(Math.max(delta.length(),width*h/w/.55))
  cam.up.set(0,0,1)
  cam.position.set(...target).add(delta)
  cam.lookAt(...target)
  cam.updateMatrixWorld()
  return (u,v,z=.005)=>{
    const p=new T.Vector3(u,v,z).project(cam)
    return [x+w*(1+p.x)/2,y+h*(1-p.y)/2]
  }
}
const drag=async(from,to,steps=1,held)=>{
  await page.mouse.move(...from)
  await page.mouse.down()
  await page.mouse.move(...to,{steps})
  if(held)await held()
  await page.mouse.up()
  await settle()
}
const checkDrop=async(label,pattern)=>{
  await record(label)
  await shot(label)
  assert.match(logs.at(-1).log.slice(0,6).join(' '),pattern)
}
try{
  const response=await page.goto(root+'#lab?task=jepa_arrange&word=JEPA&seed=3632321&mode=rgb')
  assert.equal(response.status(),200)
  await page.locator('#loading').waitFor({state:'hidden',timeout:60000})
  await pause()
  let point=await project('front')
  const a=[.157,-.002],p=[-.048,.030],empty=[.209,-.113]
  await drag(point(...a),point(...empty))
  await checkDrop('fast-paused',/A moved to 20[89] \/ -11[23] mm · 5 mm high/)
  assert.equal(await read('#state'),'Paused')
  await drag(point(...empty),point(...p),10,async()=>{
    await wait('Moving')
    assert.equal(await page.locator('#dropTarget').getAttribute('data-label'),'A on P')
    await shot('holding')
  })
  await checkDrop('paused-stack',/A stacked on P · 15 mm high/)
  assert.equal(await read('#state'),'Paused')
  await click('[data-speed="2"]')
  await finish('paused-recovery')
  point=await project('close')
  await drag(point(.1185,-.112),point(.0395,-.112))
  await checkDrop('after-done',/A stacked on P · 15 mm high/)
  await finish('done-recovery')
  point=await project('front')
  await click('#reset')
  await drag(point(...a),point(...p),4)
  await checkDrop('live-stack',/A stacked on P · 15 mm high/)
  await finish('live-recovery')
  await click('#editStart')
  const select=async i=>{
    await page.locator('#pieces button').nth(i).click()
    const r=await page.locator('#selection').boundingBox()
    return [r.x+r.width/2,r.y+r.height/2]
  }
  const base=await select(3),top=await select(2)
  await drag(top,base,8)
  assert.equal(await page.locator('#selection').getAttribute('data-stack'),'P on A')
  await shot('editor')
  await click('#undo')
  assert.equal(await page.locator('#selection').getAttribute('data-stack'),'')
  await drag(top,base)
  await click('#applyLayout')
  await page.waitForFunction(()=>document.querySelector('#log').textContent.includes('P on top'),null,{timeout:3500})
  await finish('editor-recovery')
  await page.setViewportSize({width:390,height:844})
  point=await project()
  const touch=await page.context().newCDPSession(page)
  const move=(type,[x,y]=[])=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y,radiusX:5,radiusY:5,id:1}]})
  await move('touchStart',point(.1185,-.112))
  await move('touchMove',point(.0395,-.112))
  await move('touchEnd')
  await settle()
  await checkDrop('touch',/A stacked on P · 15 mm high/)
  await finish('touch-recovery')
  assert.equal(await page.locator('#cubeModes').count(),0)
  await click('[data-task=rubiks_turn]')
  assert.equal(await read('#objective'),'Solve the cube')
  assert.equal(await page.locator('#net i').count(),54)
  await shot('cube')
  assert.deepEqual(errors,[])
  console.log('Playground pointer, mobile touch, edit layout, releases, recoveries and cube default passed.')
}catch(e){
  console.log(errors)
  await shot('failed')
  throw e
}finally{
  await writeFile(out+'/play.json',JSON.stringify({root,logs,errors},null,2)+'\n')
  await browser.close()
}
