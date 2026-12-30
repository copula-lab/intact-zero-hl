// Compare the measured orientation of the first side grip against the cube.
// Only observations sent to the policy are changed for the negative control.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import init from 'mujoco-js'
import {seeded} from './src/challenge.js'
import {SolveCell} from './src/solve-cell.js'

const mj=await init()
const deg=180/Math.PI,seed=2429992
const rounded=x=>Number(x.toFixed(5))
const angle=(x,y)=>Math.atan2(y,x)*deg
function measure(s,ids,body){
  const d=s.data,g=d.geom_xpos
  const M=d.xmat.subarray(9*body,9*body+9),p=d.xpos.subarray(3*body,3*body+3)
  const [a,b]=ids.map(i=>3*i)
  const cube=angle(M[0],M[3])
  // The line between both pad centers is perpendicular to the grasped faces.
  const wrist=angle(g[b+1]-g[a+1],g[a]-g[b])
  const tangent=(x,y,z)=>1000*(M[0]*(x-p[0])+M[3]*(y-p[1])+M[6]*(z-p[2]))
  const pads=ids.map(id=>({normal:0,weighted:0,offset:tangent(...g.subarray(3*id,3*id+3))}))
  const contacts=d.contact
  for(let i=0;i<d.ncon;i++){
    const c=contacts.get(i)
    for(const [j,id] of ids.entries()){
      const other=c.geom1===id?c.geom2:c.geom2===id?c.geom1:-1
      if(other<0||s.geomBodies[other]!==body||c.efc_address<0)continue
      // With an elliptic friction cone the first constraint is the normal.
      const f=d.efc_force[c.efc_address]
      if(f>.002){
        pads[j].normal+=f
        pads[j].weighted+=f*tangent(...c.pos)
      }
    }
    c.delete()
  }
  contacts.delete()
  return {cubeDeg:rounded(cube),jawDeg:rounded(wrist),errorDeg:rounded(Math.abs(cube-wrist)),
    padOffsetMm:pads.map(r=>rounded(r.offset)),normalN:pads.map(r=>rounded(r.normal)),
    loadOffsetMm:pads.map(r=>r.normal?rounded(r.weighted/r.normal):null)}
}

function trial(x,y,yaw,mode){
  const start=[x/1000,y/1000,yaw/deg],masked=mode==='masked'
  const options={start,mix:true}
  if(mode==='grid')options.moves=['U']
  const s=new SolveCell(mj,'JEPA',seeded(seed),5,options)
  try{
    assert.equal(s.model.opt.cone,1)
    assert.equal(s.scramble[0],'U')
    const ids=['L7','L8'].map(name=>mj.mj_name2id(s.model,mj.mjtObj.mjOBJ_GEOM.value,name))
    const body=mj.mj_name2id(s.model,mj.mjtObj.mjOBJ_BODY.value,'item0')
    assert.ok(body>0&&ids.every(i=>i>=0))
    if(masked){
      const step=s.policy.step
      s.policy.step=(q,v,p)=>step(q,v,p,[[1,0,0,0,1,0,0,0,1]])
    }
    let snapshot,peak=0,off=0,samples=0,minLoad=Infinity,limits=0
    while(!s.done&&s.count<600){
      s.advance(1)
      for(let j=0;j<6;j++){
        const q=s.policy.q[0][j],r=s.model.jnt_range
        if(q<r[j*2]-1e-6||q>r[j*2+1]+1e-6)limits++
      }
      if(s.count>=330&&s.count<=390){
        assert.equal(s.phase,'grasp')
        const hit=measure(s,ids,body)
        if(s.count===360)snapshot=hit
        samples++
        peak=Math.max(peak,hit.errorDeg)
        off=Math.max(off,...hit.padOffsetMm.map(Math.abs))
        minLoad=Math.min(minLoad,...hit.normalN)
      }
      if(masked&&s.count===390)break
    }
    assert.equal(samples,61)
    assert.ok(snapshot)
    const aligned=peak<.25&&off<1&&minLoad>.002&&limits===0
    const result={mode,startMmDeg:[x,y,yaw],at720ms:snapshot,peakErrorDeg:peak,
      maxPadOffsetMm:off,minNormalN:minLoad,jointTargetLimitViolations:limits,aligned}
    if(masked){
      assert.ok(!aligned&&peak>5,'Missed a deliberately incorrect yaw observation')
      return result
    }
    assert.ok(aligned,JSON.stringify(result))
    while(!s.done)s.advance(50)
    assert.ok(s.success,s.failed||'Failed the release checks')
    assert.equal(s.uniform,6)
    assert.equal(s.history.length,mode==='grid'?2:10)
    return {...result,turns:s.history.length,elapsedMs:Math.round(1000*s.time),restored:s.success}
  }finally{s.dispose()}
}

const rows=[]
for(const x of [-25,0,25])for(const y of [-25,0,25])for(const yaw of [-6,0,6]){
  rows.push(trial(x,y,yaw,'grid'))
}
for(const [x,y,a] of [[-25,-25,6],[25,25,-6]])rows.push(trial(x,y,a,'filmed'))
const controls=[trial(-25,-25,6,'masked'),trial(25,25,-6,'masked')]
const summary={grid:27,filmed:2,masked:controls.length,peakErrorDeg:Math.max(...rows.map(r=>r.peakErrorDeg)),
  maxPadOffsetMm:Math.max(...rows.map(r=>r.maxPadOffsetMm)),minNormalN:Math.min(...rows.map(r=>r.minNormalN)),
  turns:rows.reduce((n,r)=>n+r.turns,0)}
console.log(summary)
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({summary,rows,controls},null,2)+'\n')
