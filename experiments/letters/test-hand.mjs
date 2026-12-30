// Real MuJoCo contact checks for a very short drag. This deliberately
// releases before the first physics step so the pointer cannot guide it.
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const out=process.argv[2]||'runs/hand'
await mkdir(out,{recursive:true})
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0,watch:null},logLevel:'error'})
await server.listen()
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage()
try{
  await page.route('**/hand.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,"><canvas width="820" height="480"></canvas>'}))
  await page.goto(server.resolvedUrls.local[0]+'hand.html')
  await page.evaluate(async()=>{
    const [{Simulation},{default:init},{seeded},{LetterHand},{View},{letterCamera}]=await Promise.all([
      import('/src/physics.js'),import('/node_modules/mujoco-js/dist/mujoco_wasm.js'),import('/src/challenge.js'),
      import('/src/letter-hand.js'),import('/src/view.js'),import('/src/letter-camera.js')])
    const mj=await init(),view=new View(document.querySelector('canvas'),()=>{})
    await view.ready
    window.drop=(word,i,j)=>{
      const s=new Simulation(mj,'jepa_arrange',word,seeded(3632321),{mode:'rgb',limit:25000})
      try{
        view.bind(s,false)
        letterCamera(s,view)
        while(!s.done)s.advance(10)
        if(!s.success)throw Error('The undisturbed word must finish first')
        const [x,y]=j<0?[.162,.055]:s.p[j]
        const hand=new LetterHand(s,i)
        hand.move(s,x,y)
        hand.release()
        let peak=0,ticks=0
        while(s.hand&&ticks++<65){hand.step(s,10);peak=Math.max(peak,s.p[i][2])}
        const {lastDrop}=s
        let normal=0
        const cs=s.data.contact
        for(let n=0;n<s.data.ncon;n++){
          const c=cs.get(n),pair=[s.geomBodies[c.geom1],s.geomBodies[c.geom2]]
          if(pair.includes(19+i)&&pair.includes(j<0?0:19+j)&&c.efc_address>=0)normal+=s.data.efc_force[c.efc_address]
          c.delete()
        }
        cs.delete()
        const round=x=>Math.round(1000*x)/1000
        const row={word,i,j,peakMm:round(peak*1000),heightMm:round(s.p[i][2]*1000),
          aimMm:round(1000*Math.hypot(x-hand.x,y-hand.y)),
          errorMm:round(1000*Math.hypot(hand.x-s.p[i][0],hand.y-s.p[i][1])),normalN:round(normal),support:lastDrop?.j}
        while(!s.done)s.advance(10)
        return {...row,success:s.success,placed:s.placed,reason:s.failed||null}
      }finally{s.dispose()}
    }
  })
  const cases=[],rows=[]
  for(let i=0;i<4;i++)for(let j=-1;j<4;j++)if(i!==j)cases.push(['JEPA',i,j])
  for(const word of ['EE','AA','PP','II'])cases.push([word,1,0])
  for(const args of cases){
    const row=await page.evaluate(args=>window.drop(...args),args)
    rows.push(row)
    console.log(JSON.stringify(row))
  }
  await writeFile(out+'/drops.json',JSON.stringify(rows,null,2)+'\n')
  for(const r of rows){
    const msg=JSON.stringify(r)
    assert.ok(r.peakMm>30&&r.normalN>.002&&r.aimMm<=18&&r.errorMm<2&&r.j===r.support,msg)
    assert.ok(Math.abs(r.heightMm-(r.j<0?5:15))<.5,msg)
    assert.ok(r.success&&r.placed===r.word.length,msg)
  }
}finally{await browser.close();await server.close()}
