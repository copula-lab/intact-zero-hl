// MuJoCo WASM with real Three.js RGB images. All scene edits precede time
// zero. Only a bounded drag force can move an object independently of contact.
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {writeFileSync as save,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const out=process.argv[2]||'runs'
mkdirSync(out,{recursive:true})
const cases=[]
for(const word of ['EE','JEPA','AA','PP','II','CODE']){
  for(const top of [0,1])for(const yaw of [0,.18])cases.push({test:'pair',word,top,yaw})
}
for(const word of ['AA','PP','II','JJ','EE','JEPA','CODE','EP','PE','RR'])cases.push({test:'drag',word})
for(const dx of [.007,.012,.020])for(const yaw of [0,Math.PI-.2,Math.PI,Math.PI+.2]){
  cases.push({test:'offset',word:'JEPA',top:3,dx,yaw})
}
cases.push({test:'partial',word:'EE',top:0},{test:'blank',word:'EE'},
  {test:'original',word:'EE'},{test:'preset',word:'JEPA',top:3})
for(const word of ['JEPA','CODE','HELLO','COPULA'])cases.push({test:'clear',word})
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0,open:false},logLevel:'error'})
await server.listen()
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
const errors=[],results=[],queue=cases.map((item,index)=>({index,...item}))
async function worker(){
  const page=await browser.newPage({viewport:{width:820,height:480}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
  await page.route('**/letter-test.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,"><body style="margin:0"><canvas width="820" height="480"></canvas></body>'}))
  await page.goto(server.resolvedUrls.local[0]+'letter-test.html')
  await page.evaluate(async()=>{
    const [{Simulation},{View},{default:init},{seeded},{compileStart},{letterCamera},{stackedStart}]=await Promise.all([
      import('/src/physics.js'),import('/src/view.js'),import('/node_modules/mujoco-js/dist/mujoco_wasm.js'),
      import('/src/challenge.js'),import('/src/starts.js'),import('/src/letter-camera.js'),import('/src/letter-start.js')])
    const mj=await init(),v=new View(document.querySelector('canvas'),()=>{})
    await v.ready
    window.run=({index,test,word,top=0,yaw=0,dx=0})=>{
      const s=new Simulation(mj,'jepa_arrange',word,seeded(3632321),{mode:'rgb',limit:25000})
      const drag=test==='drag'||test==='original',pair=test==='pair'||test==='partial'
      const [x,y]=s.goals[0]
      const trace=[],seen=new Set(),round=x=>+x.toFixed(3),mm=p=>Array.from(p,x=>round(x*1000))
      let first,prev,misses=0,held=0,unsafe=false,drop,firstPick,initialVisible
      try{
        if(test==='preset')stackedStart(s)
        if(pair||drag||test==='offset'){
          let layout=[[.083,0,0],[x,-.004,0],[.21,0,.06],[-.238,.04,-.03]]
          if(pair){
            layout[0]=[-.054,-.044,0]
            layout[1]=[-.054,-.044,0]
            layout[top][2]=yaw
          }
          if(test==='offset'){
            const [gx,gy]=s.goals[3]
            layout=[[x,y,0],[-.144,-.009,-.16],[gx-dx,gy,yaw],[gx,gy,0]]
          }
          const item=new RegExp('(<body name="item'+top+'" pos="[^ ]+ [^ ]+ )[^"]+')
          const xml=drag?s.xml:s.xml.replace(item,(_,prefix)=>prefix+'0.01525')
          compileStart(s,xml,layout.slice(0,word.length))
        }
        v.bind(s,false)
        if(test!=='original')letterCamera(s,v)
        if(test==='partial'||test==='blank'){
          const camera=s.readFrame
          s.readFrame=()=>{
            const frame=camera()
            if(test==='blank')frame.top.fill(0)
            if(s.count<900){frame.left?.fill(0);frame.right?.fill(0)}
            return frame
          }
        }
        while(!s.done){
          if(drag&&s.phase==='transfer'&&!first){
            if(s.policy.i!==0)throw Error('Expected the first object in transfer')
            first=s.count
            s.drag={i:1,x,y}
          }
          if(s.drag&&s.count-first>=398)s.drag=null
          s.advance(10)
          if(!s.count&&s.failed)break
          initialVisible??=s.eye.visible
          if(s.eye.waiting)held++
          if(test==='partial'&&s.count<=900&&(!s.eye.waiting||s.status.some(Boolean)))unsafe=true
          if(s.phase!==prev){
            if(s.phase==='grasp')firstPick??=s.policy.i
            if(prev==='grasp'&&s.phase==='recover')misses++
            trace.push([round(s.time),s.phase,s.policy.i,s.eye.visible,s.placed,s.p.map(mm)])
            prev=s.phase
          }
          if(!drop&&first&&s.phase==='return')drop=s.p.map(mm)
          if(s.phase==='lift'||s.phase==='transfer'){
            const mask=Array(word.length).fill(0),cs=s.data.contact
            for(let k=0;k<s.data.ncon;k++){
              const c=cs.get(k),u=s.geomBodies[c.geom1],w=s.geomBodies[c.geom2]
              if(c.efc_address>=0&&s.data.efc_force[c.efc_address]>.002){
                const finger=[8,9,17,18].indexOf(Math.min(u,w))
                const i=Math.max(u,w)-19
                if(finger>=0&&i>=0&&i<word.length)mask[i]|=1<<finger
              }
              c.delete()
            }
            cs.delete()
            mask.forEach((bits,i)=>{if((bits===3||bits===12)&&s.p[i][2]>.065)seen.add(i)})
          }
        }
        const aligned=s.success&&s.placed===word.length&&s.data.qpos[6]>.03&&s.data.qpos[14]>.03
        return {index,test,word,top,yaw,dx,initialVisible,firstPick,misses,held,unsafe,
          droppedOn:drop?.slice(0,2),twoFingerLifts:[...seen],splits:s.eye.events?.map(p=>[p.i,round(p.dz*1000),p.park])||[],
          aligned,time:round(s.time),reason:s.failed||null,trace}
      } finally{s.dispose()}
    }
  })
  while(queue.length){
    const t=queue.shift()
    const {trace,...r}=await page.evaluate(c=>window.run(c),t)
    save(out+'/trace-'+t.index+'.json',JSON.stringify(trace)+'\n')
    results[t.index]=r
    if(t.index%6===0||!r.aligned)console.log(t.index,t.test,t.word,r.aligned,r.misses,r.time,r.reason)
  }
}
try{
  await Promise.all([worker(),worker()])
  save(out+'/results.json',JSON.stringify(results,null,2)+'\n')
  assert.deepEqual(errors,[])
  assert.equal(results.length,cases.length)
  for(const r of results){
    const evidence=JSON.stringify(r)
    if(r.test==='blank'){assert.ok(!r.aligned&&r.time===0&&r.reason==='Markers obscured',evidence);continue}
    if(r.test==='original'){assert.ok(!r.aligned&&r.misses>=5&&r.reason==='Time limit',evidence);continue}
    if(r.test==='partial')assert.ok(!r.unsafe&&r.held>=90,evidence)
    assert.ok(r.aligned&&!r.misses,evidence)
    if(r.test==='clear'){assert.equal(r.splits.length,0);continue}
    const i=r.test==='drag'?0:r.top
    assert.equal(r.splits[0]?.[0],i,evidence)
    if(r.test==='drag')assert.ok(r.droppedOn[0][2]>12&&r.droppedOn[1][2]<6&&r.splits[0][2],evidence)
    else assert.equal(r.firstPick,i,evidence)
    assert.ok(r.twoFingerLifts.includes(i),evidence)
  }
  console.log('Stacked starts, live drags, occlusion controls and clear letters verified.')
}finally{await browser.close();await server.close()}
