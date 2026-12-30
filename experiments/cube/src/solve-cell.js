import templates from './scenes.json' with {type:'json'}
import {compileStart} from './starts.js'
import {wrist} from './cube-policy.js'
import {faces,normals,dot,solved,rotate,scramble,solve,countFaces,turns} from './facelets.js'

const {PI,abs,round,atan2,sin,cos}=Math,Q=PI/2
const wrap=x=>atan2(sin(x),cos(x))
const coord=(n,a,m=[0,0,0],b=0)=>n.map((v,k)=>v*a+m[k]*b).join(' ')
// Reduced-order model. The free core supports the six centre pads and rests
// on a table-only box. Each unpowered layer has four edge pads. Adjacent
// layers share a *logical* corner but never duplicate its collision mass.
function puzzle(x,y,yaw){
  const patch=(n,p)=>`<geom type="box" pos="${p}" size="${n.map(a=>a ? .001 : .0086).join(' ')}" contype="16" conaffinity="6"/>`
  const layers=normals.map((n,i)=>`<body name="layer${faces[i]}">
    <inertial pos="0 0 0" mass=".006" diaginertia=".000004 .000004 .000004"/>
    <joint name="turn${faces[i]}" type="hinge" axis="${n.join(' ')}" frictionloss=".0025" damping=".0007"/>
    ${normals.filter(v=>!dot(v,n)).map(v=>patch(v,coord(n,.020,v,.029))).join('')}
  </body>`)
  return `<body name="item0" pos="${x} ${y} .0301" euler="0 0 ${yaw}">
    <freejoint/><inertial pos="0 0 0" mass=".063" diaginertia=".000035 .000035 .000035"/>
    <geom name="envelope" type="box" size=".03 .03 .03" contype="8" conaffinity="1"/>
    ${normals.map(n=>patch(n,coord(n,.029))).join('')}
    ${layers.join('')}
  </body></worldbody>`
}
const bases=[[-.66,-.0014165,0,0],[.35,.0014165,.08,PI]]
const P=[9,9,9,10,26,26],D=[.22,.28,.16,.03,.10,.045],F=[.0625,.0625,.0625,.125,.15,.15]
function reach(j,x,y,z,roll=0){
  const q=wrist(bases[j],x,y,z,j*Q,roll)
  if(j)q[5]+=q[0]
  return q
}
// A horizontal grasp has an independent heading. Solve for the wrist
// centre, then use the last three joints to keep both pads parallel
// to the observed cube faces. The 1.4165 mm joint offset rotates with
// axis 5, so update its direction as the wrist-centre estimate converges.
function sidePickup([X,Y,Z,A],x,y,z,heading){
  const hx=cos(heading),hy=sin(heading)
  const dx=x-X-.219*hx,dy=y-Y-.219*hy,dz=z-Z-.123
  let tx=-hy,ty=hx,tz=0,q
  for(let k=0;k<3;k++){
    const rx=dx-.0014165*tx,ry=dy-.0014165*ty,h=dz-.0014165*tz
    const a=atan2(ry,rx),r=Math.hypot(rx,ry),b=.285031,c=.251714
    const t=Math.acos(Math.min(1,(r*r+h*h-b*b-c*c)/(2*b*c)))
    const u=PI-.10095-atan2(h,r)-atan2(c*sin(t),b+c*cos(t))
    const v=t-PI+.27567
    const pitch=u+v-.08725,delta=heading-a
    const swivel=atan2(-sin(delta),sin(pitch)*cos(delta))
    const bend=-Math.acos(cos(pitch)*cos(delta))
    const lateral=cos(swivel),radial=sin(pitch)*sin(swivel)
    tx=cos(a)*radial-sin(a)*lateral
    ty=sin(a)*radial+cos(a)*lateral
    tz=cos(pitch)*sin(swivel)
    q=[wrap(a-A),u,v,swivel,bend,-atan2(tz,ty*hx-tx*hy)]
  }
  return q
}
const home=[reach(0,-.085,0,.126),reach(1,.095,0,.167)]
const world=(M,n)=>[0,3,6].map(i=>M[i]*n[0]+M[i+1]*n[1]+M[i+2]*n[2])

// Read the free body's position and orientation again at every pickup.
// Left wrist advances along +X and right along -Z. Present other faces
// to these wrists with a physical pickup, roll, set-down and regrasp.
function controller(moves){
  const queue=[]
  let q=home,start,left=0,f=[.035,.035],index=0,attempts=0
  const motor={home,q,f,phase:'ready',step}
  function plan([x,y,z],M,angles){
    const move=moves[index]
    if(!move)return
    if(++attempts>3){motor.error='Regrasp did not present requested layer';return}
    const face=faces.indexOf(move[0]),axis=world(M,normals[face])
    const vertical=abs(axis[2])>.8,hold=vertical?0:1,tool=1-hold
    const yaw=atan2(y,x-bases[0][0])
    const bearing=wrap(atan2(axis[1],axis[0])-yaw-PI)
    const orient=vertical?(axis[2]<0?2:0):round(bearing/Q)
    const heading=normals.map(n=>world(M,n)).sort((a,b)=>b[0]-a[0])[0]
    const offset=wrap(atan2(heading[1],heading[0])-yaw)
    const open=.035,closed=0,high=.093
    const hand=(h,roll=0)=>reach(hold,x,y,h+(hold?0:.0038),hold?roll-yaw:roll)
    const finger=(h,r=0)=>tool?reach(1,x,y,high+h,r-yaw):reach(0,x-h,y,high,r)
    let pair=q.slice(),width=f.slice()
    function go(label,n,j,target,grip){
      pair=pair.slice();width=width.slice()
      pair[j]=target;width[j]=grip
      queue.push({label,n,pair,width})
    }
    const body=(label,n,h,grip,r)=>go(label,n,hold,hand(h,r),grip)
    const layer=(label,n,h,grip,r)=>go(label,n,tool,finger(h,r),grip)
    const pre=hold?-offset:0
    let post=0
    if(hold){
      body('approach',150,.114,open,pre)
      body('align',128,z,open,pre)
      body('grasp',100,z,closed,pre)
    }else{
      const direction=atan2(heading[1],heading[0])
      const pickup=sidePickup(bases[0],x,y,z+.0038,direction)
      const approach=sidePickup(bases[0],x-.048*cos(direction),y-.048*sin(direction),.046,direction)
      go('approach',165,0,approach,open)
      go('align',128,0,pickup,open)
      go('grasp',100,0,pickup,closed)
    }
    body('lift',205,high,closed,0)
    if(orient){
      post=orient===2?3.124:orient===-2?-3.124:orient*Q
      if(hold&&abs(post-yaw+hand(high)[0])>3.14)post=-post
      body('reorient',abs(orient)===2?485:315,high,closed,post)
      body('steady',65,high,closed,post)
    }else{
      const from=round(angles[face]/Q)*Q,delta=-turns(move)*Q
      const first=turns(move)===2?-Q:0,last=first-delta+angles[face]-from
      motor.turn={index,face,from,delta,tool,move}
      layer('reach',170,.054,open,first)
      layer('engage',105,.020,open,first)
      layer('pinch',100,.020,closed,first)
      layer('turn',turns(move)===2?545:345,.020,closed,last)
      layer('check',85,.020,closed,last)
      layer('unpinch',95,.020,open,last)
      layer('clear',115,.065,open,last)
      go('withdraw',190,tool,home[tool],open)
      index++
      attempts=0
    }
    // Allow the inverted wrist housing to clear the deck on a body flip.
    const landing=!hold&&orient ? .0328 : .0297
    body('place',225,landing,closed,post)
    body('release',105,landing,open,post)
    go('retract',135,hold,hold?hand(.105,post):reach(0,x-.048,y,.045,post),open)
    go('reset',abs(post)>2?325:190,hold,home[hold],open)
  }
  function step(state,v,p,M){
    if(!queue.length)plan(p[0],M[0],state.subarray(23,29))
    const old=q
    if(queue.length){
      const x=queue[0]
      if(!left){start=q;left=x.n}
      motor.phase=x.label
      const r=--left/x.n
      q=motor.q=x.pair.map((a,j)=>a.map((u,k)=>u+(start[j][k]-u)*r*r*(3-2*r)))
      f=motor.f=x.width
      if(!left)queue.shift()
    }else motor.phase='done'
    const ctrl=[]
    for(let j=0;j<2;j++){
      q[j].forEach((a,k)=>{
        const u=(a-old[j][k])*500
        ctrl.push(a+P[k]*(a-state[8*j+k])+D[k]*(u-v[8*j+k])+F[k]*u)
      })
      ctrl.push(f[j])
    }
    return ctrl
  }
  return motor
}

export class SolveCell{
  constructor(mj,word,random,length=5,options={}){
    this.mj=mj
    this.task='rubiks_turn'
    this.word=word
    this.count=this.time=this.doneTicks=0
    this.status=[false,false]
    this.kicks=0
    const sample=[(random()-.5)*.036,(random()-.5)*.036,(random()-.5)*.08]
    this.full=true
    this.scramble=options.moves??scramble(random,length)
    this.mix=options.mix?this.scramble.length:0
    this.initial=this.mix?[]:this.scramble
    this.stickers=this.initial.reduce(rotate,solved)
    this.moves=this.mix?this.scramble.slice():solve(this.stickers)
    this.policy=controller(this.moves)
    const [x,y,yaw]=options.start??sample
    this.edited=Boolean(options.start)
    this.base=bases
    this.goals=[[x,y,.03]]
    const xml=templates[this.task][1].replace(/<geom name="stand"[^>]*\/>/,'')
      .replace(/(<body name="([LR])base_link"[^>]*?)pos="[^"]+"/g,(_,s,id)=>s+'pos="'+bases[Number(id==='R')].slice(0,3).join(' ')+'"')
      .replace(/<body name="item0"[^]*?<\/worldbody>/,puzzle(x,y,yaw))
      .replaceAll('class="finger" kp="40" kv="5"','class="finger" kp="190" kv="5"')
      .replaceAll('0.029 -0.0035" size="0.012 0.029 0.0035"','0.00703 -0.0035" size="0.0055 0.0055 0.0035"')
    compileStart(this,xml)
    if(this.model.nq!==29||this.model.nu!==14)throw Error('Unexpected cube model')
    this.history=[]
    this.targets=Array(6).fill(0)
    this.mixed=!this.mix
    this.maxDrift=0
    this.rest=0
  }
  dispose(){
    this.data?.delete()
    this.model?.delete()
  }
  get done(){return Boolean(this.failed)||this.doneTicks>=175}
  get phase(){return this.policy.phase==='done'&&!this.done?'settling':this.policy.phase}
  get uniform(){return countFaces(this.stickers)}
  get faceError(){return Math.max(...this.targets.map((a,i)=>abs(this.data.qpos[23+i]-a)))*180/PI}
  get success(){
    return this.done&&!this.failed&&this.mixed&&this.history.length===this.moves.length&&this.uniform===6&&
      this.stickers===solved&&this.rest>=150&&this.faceError<2&&abs(this.p[0][2]-.03)<.001&&
      this.data.qvel.slice(16).every(a=>abs(a)<.01)&&this.data.qpos[6]>.031&&this.data.qpos[14]>.031&&!this.status.some(Boolean)
  }
  advance(ticks){
    while(ticks>0&&!this.done){
      const n=Math.min(5-this.count%5,ticks)
      const d=this.data
      for(let i=0;i<n&&!this.done;i++){
        // All controls go to the PiPER position actuators. Do not expose
        // writable engine buffers or the evaluator to the motion planner.
        d.ctrl.set(this.policy.step(d.qpos.slice(),d.qvel.slice(0,16),[this.p[0].slice()],[this.M[0].slice()]))
        this.mj.mj_step(this.model,d)
        this.count++
        this.time=d.time
        this.doneTicks=this.policy.phase==='done'?this.doneTicks+1:0
        if(this.count>=95000)this.failed='Time limit'
        if(this.policy.error)this.failed=this.policy.error
        if(!d.qpos.every(Number.isFinite)||!d.qvel.every(Number.isFinite)||!d.qacc.every(Number.isFinite))
          this.failed='Non-finite physics state'
      }
      ticks-=n
      if(this.count%5&&!this.done)continue
      const warnings=d.warning
      for(let i=0;i<warnings.size();i++){
        const w=warnings.get(i)
        if(w.number>0)this.failed='MuJoCo solver warning'
        w.delete()
      }
      warnings.delete()
      const cs=d.contact,t=this.policy.turn,forces=d.efc_force
      this.status.fill(false)
      let table=false,hands=0
      for(let k=0;k<d.ncon;k++){
        const c=cs.get(k),u=this.geomBodies[c.geom1],v=this.geomBodies[c.geom2]
        const a=Math.min(u,v),b=Math.max(u,v)
        const loaded=c.efc_address>=0&&forces[c.efc_address]>.002
        if(a===0&&b===19&&loaded)table=true
        if(b<19)this.failed=a===0?'Arm touched the table':'Arms collided'
        if(loaded&&b>=19)for(let j=0;j<2;j++){
          const finger=a-8-9*j
          if(finger!==0&&finger!==1)continue
          this.status[j]=true
          if(t&&b===(j===t.tool?20+t.face:19))hands|=1<<(2*j+finger)
        }
        c.delete()
      }
      cs.delete()
      const quiet=d.qvel.subarray(16).every(a=>abs(a)<.01)
      this.rest=quiet&&table&&!this.status.some(Boolean)?this.rest+(this.count%5||5):0
      if(t&&t.index===this.history.length){
        const a=d.qpos[23+t.face]-t.from
        const held=hands===15&&!table&&this.p[0][2]>.07
        if(this.phase==='turn'||this.phase==='check'){
          if(held&&t.wasHeld){
            t.held=(t.held||0)+5
            t.travel=(t.travel||0)+(a-t.previous)
          }
          t.previous=a
          t.wasHeld=held
        }
        // The simulation samples four contacts every 10 ms. Count only
        // signed travel with all four pads engaged on the intended bodies.
        if(this.phase==='check'&&held&&t.held>=250&&abs(t.travel-t.delta)<.05*abs(t.delta)&&abs(a-t.delta)<.022){
          this.targets[t.face]+=t.delta
          this.stickers=rotate(this.stickers,t.move)
          this.history.push({move:t.move,angle:a,travel:t.travel,contact:t.held,time:this.time})
        }
        if(this.phase==='unpinch')this.failed='Layer missed its target'
      }
      if(!this.mixed&&this.history.length===this.mix&&this.phase==='reset'&&this.rest>=50){
        // Wait for release, then search the actual observed net. The solver
        // has no access to the seed, scramble history or the robot planner.
        this.moves.push(...solve(this.stickers))
        this.mixed=true
      }
      if(this.phase==='place'||this.phase==='reset'){
        this.maxDrift=Math.max(this.maxDrift,this.faceError)
        if(this.faceError>2)this.failed='Layer slipped after release'
      }
    }
  }
}
