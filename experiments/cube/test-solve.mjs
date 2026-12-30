// Node 22. Results cover this model and these starts only.
// A negative control disables the turning wrist without touching the cube.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import load from 'mujoco-js'
import {SolveCell} from './src/solve-cell.js'
import {faces,rotate,solved,solve,countFaces,turns} from './src/facelets.js'
import {seeded} from './src/challenge.js'

assert.deepEqual(solve(solved),[])
assert.equal(rotate(solved,'R'),'UUFUUFUUFRRRRRRRRRFFDFFDFFDDDBDDBDDBLLLLLLLLLUBBUBBUBB')
assert.equal(['R','U',"R'","U'"].reduce(rotate,solved)===solved,false)
assert.equal(Array(6).fill(['R','U',"R'","U'"]).flat().reduce(rotate,solved),solved)
// Cancellation across opposing faces. Reversing this list would take 3 turns.
assert.deepEqual(solve(['R','L',"R'"].reduce(rotate,solved)),["L'"])
for(const f of faces){
  assert.equal(Array(4).fill(f).reduce(rotate,solved),solved)
  assert.equal([f+"'",f].reduce(rotate,solved),solved)
  assert.equal([f,f].reduce(rotate,solved),rotate(solved,f+'2'))
}
const mj=await load(),rows=[]
function run(seed,length,options={},fault=''){
  const sim=new SolveCell(mj,'JEPA',seeded(seed),length,options)
  try{
    const d=sim.data
    const start=[...sim.p[0],Math.atan2(sim.M[0][3],sim.M[0][0])]
    assert.equal(sim.model.nu,14)
    assert.equal(sim.model.nq,29)
    assert.equal(sim.model.neq,2) // finger synchronisation only
    assert.doesNotMatch(sim.xml,/weld|name="stand"|<motor /)
    assert.equal(sim.uniform,options.mix?6:countFaces(sim.scramble.reduce(rotate,solved)))
    if(options.mix)assert.equal(sim.moves.length,sim.mix)
    const step=sim.policy.step
    let target,initialGrip
    if(fault)sim.policy.step=(q,v,p,M)=>{
      const cmd=step(q,v,fault==='blind'?[[0,0,.03]]:p,M)
      if(fault==='wrist')cmd[12]=0
      if(fault==='open')cmd[13]=.035
      return cmd
    }
    let n=0,expected=sim.stickers,checkpoints=0
    while(!sim.done){
      sim.advance([37,83,51,20][checkpoints++%4])
      assert.ok(d.xfrc_applied.every(v=>v===0)&&d.qfrc_applied.every(v=>v===0))
      if(!initialGrip&&sim.phase==='grasp')initialGrip=sim.policy.q.flat()
      if(sim.history.length>n){
        const event=sim.history[n++]
        const goal=-turns(event.move)*Math.PI/2
        assert.ok(Math.abs(event.angle-goal)<.022)
        assert.ok(Math.abs(event.travel-goal)<Math.abs(goal)*.05)
        assert.ok(event.contact>=250)
        expected=rotate(expected,event.move)
        assert.equal(sim.stickers,expected)
        if(sim.mix===n)assert.equal(expected,sim.scramble.reduce(rotate,solved))
        target=event.move
      }
    }
    const row={seed,length,mode:sim.mix?'robot scramble':'scrambled',start,
      scramble:sim.scramble,solution:sim.moves.slice(sim.mix),completed:sim.history.length,
      turns:sim.history,seconds:sim.time,settled:sim.rest*.002,
      maxReleaseErrorDeg:sim.maxDrift,faces:sim.uniform,success:sim.success,reason:sim.failed||null,fault}
    rows.push(row)
    if(fault){
      assert.ok(!sim.success&&!target&&sim.uniform<6,JSON.stringify(row))
    }else{
      if(!sim.success)console.error('Miss',seed,sim.failed,sim.phase,sim.history.length)
      assert.ok(sim.success,JSON.stringify(row))
      assert.equal(expected,solved)
      assert.equal(sim.uniform,6)
      assert.ok(sim.rest>=150&&sim.faceError<2)
      assert.ok(sim.status.every(v=>!v)&&d.qpos[6]>.033&&d.qpos[14]>.033)
      assert.ok(Math.abs(d.qpos[18]-.030)<.001)
    }
    return initialGrip
  }finally{sim.dispose()}
}
for(const f of faces)for(const suffix of ['',"'","2"])run(729+rows.length,1,{moves:[f+suffix]})
const targets=new Set()
for(let i=0;i<8;i++){
  const start=[i&1 ? .025 : -.025,i&2 ? .025 : -.025,(i&4?1:-1)*Math.PI/30]
  const first=run(10601,3,{moves:['F','L','U'],start})
  targets.add(first.map(a=>a.toFixed(3)).join(','))
}
assert.ok(targets.size>=4,'Pickup targets did not follow changed starts')
for(let i=0;i<24;i++)run(1587314219+185391*i,[5,3,8][i%3],{mix:i%2===0})
for(const fault of ['blind','wrist','open'])run(81,1,{moves:['U'],start:[.021,.022,.03]},fault)
const good=rows.filter(r=>r.success)
const summary={passed:good.length,negativeControls:rows.length-good.length,
  turns:good.reduce((n,r)=>n+r.completed,0),worstReleaseErrorDeg:Math.max(...good.map(r=>r.maxReleaseErrorDeg))}
console.log(summary)
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({summary,rows},null,2)+'\n')
