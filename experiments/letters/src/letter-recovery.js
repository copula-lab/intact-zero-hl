// Interactive letter tasks. All measurements here come from RGB pixels or
// finger joints. This extension is independent of the frozen 5 KB trials.
import {Eye} from './vision.js'

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const home=m=>!m.queue.length&&['ready','return','recover','done'].includes(m.phase)
export const sideSlope=.6

// Use a free part of the table if the target is itself on the pile.
// Reserve room for the other letters, including their final placements.
function temporarySpot(i,points,goals){
  const sign=points[i][0]<0?-1:1
  for(const side of [sign,-sign]){
    for(const x of [.20,.09,.25,.145,.025]){
      for(const y of [.018,.067,-.018]){
        const spot=[side*x,y]
        if([...points,...goals].every(p=>!p||distance(p,spot)>.097))return spot
      }
    }
  }
}

// When two pieces touch on the table, move the one that has farther
// to go first if its slot is free. This avoids pushing a nearly aligned
// neighbour off its mark when the fingers descend between the two.
function separateNeighbours(points,goals){
  const offset=points.map((p,i)=>distance(p,goals[i]))
  return points.findIndex((p,i)=>
    points.some((q,j)=>i!==j&&distance(p,q)<.09&&offset[j]>.006&&offset[i]>offset[j]+.015)&&
    points.every((q,j)=>i===j||distance(q,goals[i])>.076))
}

// Only plan with a clear view after the arm has returned. While the arm
// is moving it often hides its own target, so keep the in-flight track.
export class LetterEye extends Eye {
  constructor(task,word,mounts){
    super(task,word,mounts)
    this.side=new Eye(task,word,mounts)
    this.goals=this.policy.g
    this.events=[]
    this.lastView=0
  }
  get index(){return this.pick?.i??this.policy.i}
  get atHome(){return home(this.policy)}
  needsFrame(tick){
    if(this.waiting)return tick%75===0
    return super.needsFrame(tick)
  }
  observe({top,left,right}){
    if(!this.atHome)return super.observe(top)||!!this.pick
    const m=this.policy
    this.lastView=this.frames+1
    if(this.pick){
      m.g=this.goals
      m.i=this.pick.i
      this.pick=null
    }
    this.xy.fill(0)
    this.rot.fill(0)
    const complete=super.observe(top)
    const points=this.xy
    if(!this.visible&&this.frames===1)return false
    const near=points.some((p,i)=>p&&points.some((q,j)=>q&&i!==j&&distance(p,q)<.076))
    let upper
    if(!complete||near||this.miss){
      // The oblique RGB views are registered on the plane of a single
      // letter's tags. A shift of 6 mm corresponds to 10 mm of elevation.
      for(const [frame,sign] of [[left,-1],[right,1]]){
        if(!frame)continue
        this.side.xy.fill(0)
        this.side.observe(frame)
        points.forEach((p,i)=>{
          const q=this.side.xy[i]
          if(!p||!q||Math.abs(p[1]-q[1])>.002)return
          const dz=sign*(p[0]-q[0])/sideSlope
          if(dz>.005&&dz<.026&&(!upper||dz>upper.dz))upper={i,dz}
        })
      }
    }
    const miss=this.miss,p=miss&&points[miss.i]
    if(miss&&(!p||distance(p,miss.p)>.005||Math.abs(this.rot[miss.i][0]-miss.cos)>.04))this.miss=null
    if((!complete&&!upper)||this.miss?.count>=2){
      this.waiting=this.miss?'Move the blocked letter to retry':'Separate the letters to reveal the dots'
      m.phase='recover'
      return true
    }
    this.waiting=null
    if(upper){
      const {i,dz}=upper
      const goal=this.goals[i]
      const park=points.some(p=>p&&distance(p,goal)<.076)
      const place=park?temporarySpot(i,points,this.goals):goal
      if(!place){this.waiting='Make room beside the letters';m.phase='recover';return true}
      this.pick={i,dz,park}
      m.g=[[place[0],place[1],...goal.slice(2)]]
      m.i=-1
      this.events.push(this.pick)
    }else{
      const i=separateNeighbours(points,this.goals)
      if(i>=0){
        this.pick={i,dz:0}
        m.g=[this.goals[i]]
        m.i=-1
      }
    }
    return true
  }
  control(q,v){
    const m=this.policy
    if(this.waiting){
      // Keep the grippers open at home and recheck the image periodically.
      m.queue=[['recover',1,m.home,.035]]
      m.arm=-1
    }
    if(m.phase==='grasp'&&m.n===1){
      const i=this.index
      if(q[8*m.arm+6]<.002){
        const count=this.miss?.i===i?this.miss.count+1:1
        this.miss={i,p:this.xy[i],cos:this.rot[i][0],count}
      }else this.miss=null
    }
    if(this.pick){
      const {i,dz}=this.pick
      const [x,y,z]=this.xy[i]
      return m.step(q,v,[[x,y,z+dz]],[this.rot[i]])
    }
    return super.control(q,v)
  }
}
