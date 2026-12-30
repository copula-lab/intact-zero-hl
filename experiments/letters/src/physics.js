import templates from './scenes.json' with {type:'json'}
import alphabet from './letters.json' with {type:'json'}
import {Policy} from './policy.js'
import {Policy as Updated} from './policy-v2.js'
import {Eye} from './telemetry.js'
import {alter,standard} from './challenge.js'

export const tasks=['jepa_arrange','jepa_perturb','marker_insert','airpods_insert','rubiks_turn']
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi))
const norm=Math.hypot
function workcell(task,word,random,settings) {
  const c=settings||standard, scale=c.scale/100
  const blocks=task.startsWith('jepa')
  const [base,template]=templates[blocks?tasks[0]:task]
  const u=(a,b)=>a+(b-a)*random()
  let xml=template, goals
  function pose(source,key,x,y,z,yaw) {
    if(settings && key!=='case'){
      x+=c.x/1000
      y+=c.y/1000
      yaw+=c.yaw*Math.PI/180
      z+=(scale-1)*(blocks?.005:task===tasks[2]?.009:task===tasks[3]?.008:.03)
      if(task===tasks[4]) goals[0]=[x,y,z-.0001]
    }
    return source.replace(key+'_xyz',[x,y,z].join(' ')).replace(key+'_rot',[0,0,yaw].join(' '))
  }
  if(blocks) {
    const n=word.length, mid=(n-1)/2
    const order=Array.from(word,(_,i)=>i)
    for(let i=n-1;i>0;i--) {
      const j=Math.floor(random()*(i+1))
      ;[order[i],order[j]]=[order[j],order[i]]
    }
    if(order.every((x,i)=>x===i)) order.reverse()
    goals=order.map((_,i)=>[(i-mid)*.079,-.112,.005,...alphabet.strokes[word[i]].bar.map((v,k)=>k===2?v:v*scale)])
    xml=xml.replace(/<body name="item@"[^]*?<\/body>/,item=>order.map((slot,i)=>
      pose(item,'item@',(slot-mid)*.107+u(-.006,.006),u(-.003,.03),.0051,u(-.30,.30))
        .replace('<strokes />',alphabet.strokes[word[i]].xml)
        .replaceAll('@',i)).join('')).replace('jepa_arrange',task)
  } else if(task==tasks[2]) {
    goals=[[-.017,0,.004+.062*scale],[.017,0,.004+.062*scale]]
    for(const i of [0,1]) {
      xml=pose(xml,'item'+i,(2*i-1)*u(.248,.304),u(-.094,-.012),.0091,i*Math.PI+u(-.4,.4))
    }
  } else if(task==tasks[3]) {
    const x=u(.126,.165),y=u(-.061,.061),a=Math.atan2(y,x+.49)+u(-.035,.035)
    goals=[[x,y,.035,a]]
    xml=pose(xml,'case',x,y,0,a)
    xml=pose(xml,'item0',u(-.156,-.104),u(-.048,.052),.0081,u(-.61,.61))
  } else {
    goals=[[0,0,.17]]
    xml=pose(xml,'item0',u(-.0008,.0008),u(-.001,.001),.1701,u(-.018,.018))
  }
  if(settings) xml=alter(xml,task,c)
  return {xml,base,goals,blocks,scale,settings:c}
}

export class Simulation {
  constructor(mj,task,word,random=Math.random,options={}) {
    const cell=workcell(task,word,random,options.settings)
    Object.assign(this,{mj,task,word,random,...cell})
    this.rgb=options.mode==='rgb'
    if(this.rgb)this.eye=new Eye(task,word,this.base)
    const Motor=options.mode==='updated'?Updated:Policy
    const policy=this.policy=this.eye?.status||new Motor(task,this.base,this.goals)
    this.limit=options.limit||Infinity
    mj.FS.writeFile('/cell.xml',this.xml)
    const m=this.model=mj.MjModel.loadFromXML('/cell.xml')
    const d=this.data=new mj.MjData(m)
    this.geomBodies=m.geom_bodyid
    // Set just the two robots to their initial configurations, before time zero.
    for(let j=0;j<2;j++) d.qpos.set([...policy.home[j],.035,-.035],8*j)
    mj.mj_forward(m,d)
    this.time=0
    this.count=0
    this.doneTicks=0
    this.p=this.goals.map((_,i)=>d.xpos.subarray(57+3*i,60+3*i))
    this.M=this.goals.map((_,i)=>d.xmat.subarray(171+9*i,180+9*i))
    this.kicks=0
    this.status=[false,false]
    this.auto=task===tasks[1]?(options.settings?Math.round(this.settings.kick/2):Math.floor(100+random()*140)):-1
  }
  dispose() {
    this.data.delete()
    this.model.delete()
  }
  get done() { return Boolean(this.failed)||this.doneTicks>=175 && !this.drag && !this.push }
  get success() {
    if(this.failed||!this.done || this.status.some(Boolean)) return false
    if(this.blocks) return this.placed===this.word.length && this.M.every(m=>m[8]>.998)
    if(this.task===tasks[2]) return this.upright===2
    const [x,y,z]=this.p[0], [u,v,w]=this.goals[0]
    const angle=this.data.qpos.at(-1)
    if(norm(x-u,y-v,z-w)>.005) return false
    if(this.task===tasks[4]) return angle>=Math.PI/2 && this.faceError<1 && this.M[0][8]>.995
    return this.seated
  }
  get upright() {
    return this.p.filter(([x,y,z],i)=>{
      const [a,b,c]=this.goals[i]
      const released=!this.status[i] && this.data.qpos[8*i+6]>.02
      return released && this.M[i][6]>.995 && Math.abs(z-c)<.001 && norm(x-a,y-b,z-c)<.005
    }).length
  }
  get faceError() {
    // Compare the actual transverse axes of the two rigid bodies.
    const C=this.M[0], F=this.data.xmat.subarray(180,189)
    const dot=i=>C[i]*F[1]+C[i+3]*F[4]+C[i+6]*F[7]
    return Math.abs(Math.atan2(dot(2),dot(1)))*180/Math.PI
  }
  get seated() {
    const [x,y,z]=this.p[0], [u,v,w,a]=this.goals[0], M=this.M[0]
    return norm(x-u,y-v,z-w)<.004 && Math.abs(z-w)<.001 && M[6]>.998 &&
      Math.abs(Math.atan2(-M[1],M[4])-a)<.06
  }
  get phase() {
    return this.policy.phase==='done' && !this.done?'settling':this.policy.phase
  }
  get placed() {
    return this.p.filter(([x,y,z],i)=>{
      const [a,b,c]=this.goals[i]
      return norm(x-a,y-b,z-c)<.006 && this.M[i][0]>.998
    }).length
  }
  kick() {
    if(!this.blocks || this.push || this.drag) return
    const {phase,i}=this.policy
    const safe=this.p.map((p,j)=>j).filter(j=>this.p[j][2]<.010 &&
      (i!==j || ['ready','approach','return','done','recover'].includes(phase)))
    if(!safe.length) return
    const target=phase==='approach' && safe.includes(i)?i:safe[Math.floor(this.random()*safe.length)]
    const [,y]=this.p[target]
    this.push={target,left:55,fx:(this.random()-.5)*.021,fy:(y<-.15||y>-.06&&y<.046?1:-1)*.193}
    this.kicks++
    this.doneTicks=0
    this.auto=-1
  }
  // The only external disturbance is a bounded horizontal user force.
  disturb() {
    const force=this.data.xfrc_applied, ratio=alphabet.mass/.019
    force.fill(0)
    if(this.push) {
      const k=this.push, at=(19+k.target)*6
      force[at]=k.fx*ratio
      force[at+1]=k.fy*ratio
      if(!--k.left) this.push=null
    }
    if(this.drag) {
      const {i,x,y}=this.drag
      const dx=clamp(x,-.265,.265)-this.p[i][0], dy=clamp(y,-.175,.076)-this.p[i][1]
      const v=this.data.qvel, off=16+i*6, at=(19+i)*6
      // Slow a drag near adjacent pieces so they can slide past each other.
      const close=this.p.some(([u,v],j)=>j!==i && norm(u-this.p[i][0],v-this.p[i][1])<.093)
      const scale=Math.min(13,(close ? .135 : .44)/Math.max(.00001,norm(dx,dy)))
      const fx=(dx*scale-v[off])*.84, fy=(dy*scale-v[off+1])*.84
      const m=norm(fx,fy)
      const k=m>.008?Math.min(close ? .166 : .24,m+.119)/m:0
      force[at]=fx*k*ratio
      force[at+1]=fy*k*ratio
      this.doneTicks=0
    }
  }
  advance(ticks) {
    const d=this.data,agent=this.policy
    for(let t=0;t<ticks;t++) {
      if(this.done) break
      if(this.count===this.auto) this.kick()
      if(this.blocks) this.disturb()
      if(this.rgb) {
        if(this.eye.needsFrame(this.count)){
          const pixels=this.readFrame()
          if(!this.eye.observe(pixels)){
            this.failed='Markers obscured'
            break
          }
        }
        // Only robot proprioception crosses this boundary. The object part
        // of qpos / qvel and all scored poses stay on the simulator side.
        d.ctrl.set(this.eye.control(d.qpos.slice(0,16),d.qvel.slice(0,16)))
      } else d.ctrl.set(agent.step(d.qpos,d.qvel,this.p,this.M))
      this.mj.mj_step(this.model,d)
      this.count++
      if(this.count>=this.limit)this.failed="Time limit"
      this.time=d.time
      this.doneTicks=agent.phase==='done'?this.doneTicks+1:0
      if(!d.qpos.every(Number.isFinite)||!d.qvel.every(Number.isFinite)||!d.qacc.every(Number.isFinite))
        throw new Error('Non-finite physics state')
    }
    const warnings=d.warning
    let bad=false
    for(let i=0;i<warnings.size();i++) {
      const w=warnings.get(i)
      bad ||= w.number>0
      w.delete()
    }
    warnings.delete()
    if(bad) throw new Error('MuJoCo solver warning')
    const cs=d.contact
    this.status.fill(false)
    for(let i=0;i<d.ncon;i++) {
      const c=cs.get(i)
      const a=this.geomBodies[c.geom1], b=this.geomBodies[c.geom2]
      if(Math.max(a,b)>=19) {
        const id=Math.min(a,b)
        if(id===8||id===9) this.status[0]=true
        if(id===17||id===18) this.status[1]=true
      }
      c.delete()
    }
    cs.delete()
  }
}
