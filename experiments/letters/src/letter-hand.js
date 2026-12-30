// Manual interaction in the unscored Playground. MuJoCo owns every pose.
// Hold the robot joints during a lift. A short flick still completes its
// travel, then the piece falls the last millimetres under gravity.
import * as T from 'three'
import {supportedDrop} from './letter-start.js'
import {View} from './view.js'
import {reposition,showTarget} from './reposition.js'

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const near=(x,y,p)=>Math.hypot(x-p[0],y-p[1])
const homeZ=.005
export function pickSupport(points,i,x,y,radius=.033){
  let j=-1,best=radius
  points.forEach((p,k)=>{
    if(k===i||p[2]>.028)return
    const d=near(x,y,p)
    if(d<best-.001 || d<=best+.001&&j>=0&&p[2]>points[j][2]){j=k;best=d}
  })
  return j
}

export class LetterHand {
  constructor(s,i){
    this.i=i
    this.support=-1
    this.x=s.p[i][0]
    this.y=s.p[i][1]
    this.joints=s.data.qpos.slice(0,16)
    this.age=0
    this.lower=false
    this.rest=0
    this.open=false
    if(s.done&&(!s.failed||s.failed==='Time limit')){
      // Moving another piece after a finished trial starts a new interaction.
      if(Number.isFinite(s.limit))s.limit=s.count+25000
      s.failed=null
    }
    s.doneTicks=0
    s.hand=this
  }
  move(s,x,y,px=x,py=y){
    const {i}=this
    let j=pickSupport(s.p,i,x,y)
    if(j<0)j=pickSupport(s.p,i,px,py,.029)
    if(j!==this.support){
      this.support=j
      if(j>=0)this.offset=supportedDrop(s,i,j,s.M.map(m=>Math.atan2(m[3],m[0])))
    }
    this.x=j<0?clamp(x,-.267,.267):s.p[j][0]+this.offset[0]
    this.y=j<0?clamp(y,-.167,.078):s.p[j][1]+this.offset[1]
  }
  release(){
    this.open=true
    this.age=0
  }
  step(s,n){
    const {data:d,model:m,mj}=s,{i}=this
    const body=19+i,at=6*body,mass=m.body_mass[body],k=16+i*6
    const a=d.xfrc_applied,v=d.qvel,p=s.p[i]
    // Position actuators hold the current pose and the gripper command
    // stays unchanged, including when the other hand is carrying a letter.
    for(let j=0;j<2;j++)for(let r=0;r<6;r++)d.ctrl[j*7+r]=this.joints[j*8+r]
    for(let tick=0;tick<n;tick++){
      a.fill(0)
      const dx=this.x-p[0],dy=this.y-p[1],dist=Math.hypot(dx,dy)
      if(this.open&&++this.age>420)this.rest ||= 1
      if(!this.rest){
        if(this.open&&p[2]>.03&&dist<.0015&&Math.hypot(v[k],v[k+1])<.05)this.lower=true
        const z=this.lower?(this.support<0?homeZ:Math.min(.028,s.p[this.support][2])+.010)+.001:.042
        const speed=p[2]<.027&&!this.lower?0:Math.min(47,1.45/Math.max(.0001,dist))
        // A bounded spring applied at the centre of mass. The force never
        // replaces contacts, writes free-joint coordinates or welds objects.
        const servo=(u,vel)=>clamp(150*(u-vel),-55,55)
        a[at]=mass*servo(dx*speed,v[k])
        a[at+1]=mass*servo(dy*speed,v[k+1])
        a[at+2]=mass*(9.81+servo(clamp(55*(z-p[2]),-.48,.76),v[k+2]))
        if(this.lower&&p[2]<z+.0007)this.rest=1
      }else this.rest++
      mj.mj_step(m,d)
      s.time=d.time
      s.count++
      if(this.rest>=105)break
    }
    if(s.auto>=0&&s.auto<s.count)s.auto=s.count
    s.advance(0) // validate solver warnings and refresh actual contacts
    if(this.rest<105)return
    a.fill(0)
    const j=this.support
    const stacked=j>=0&&near(p[0],p[1],s.p[j])<.046&&p[2]>s.p[j][2]+.005
    s.lastDrop={i,j:stacked?j:-1,x:p[0],y:p[1],z:p[2]}
    s.hand=null
    if(s.rgb)s.eye.observe(s.readFrame())
  }
}


export class PlaygroundView extends View {
  dragControls(){
    const c=this.canvas,ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,0,1),-homeZ)
    const point=new T.Vector3()
    let grab
    const pointer=e=>{
      const r=c.getBoundingClientRect()
      ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},this.camera)
      return ray.ray.intersectPlane(plane,point)
    }
    const hit=s=>{
      const direct=ray.intersectObjects(this.nodes.slice(19,19+s.word.length),true)
        .find(h=>h.object.userData.index!==undefined)?.object.userData.index
      const i=direct??pickSupport(s.p,-1,point.x,point.y,.036)
      if(i<0)return -1
      // In a stack a press through a hole in the upper letter should
      // still lift that letter, not pull out the one below it.
      let top=i
      s.p.forEach((p,j)=>{
        if(p[2]<.03&&p[2]>s.p[top][2]+.005&&near(p[0],p[1],s.p[i])<.033)top=j
      })
      return top
    }
    const target=(s,hand)=>{
      const {x,y,i,support:j}=hand
      showTarget(this,x,y,j<0?0:s.p[j][2]+homeZ,.062,
        j>=0?s.word[i]+' on '+s.word[j]:'Move '+s.word[i],j>=0)
    }
    const clear=()=>{
      grab=null
      this.grabbed=false
      this.controls.enabled=true
      c.style.cursor=''
      document.querySelector('#dropTarget').hidden=true
    }
    this.cancelHand=clear
    const follow=e=>{
      if(!grab||e.pointerId!==grab.id||!pointer(e))return
      const {s,i,dx,dy}=grab
      if(!s.hand){
        if(Math.hypot(e.clientX-grab.px,e.clientY-grab.py)<2)return
        new LetterHand(s,i)
      }
      s.hand.move(s,point.x+dx,point.y+dy,point.x,point.y)
      target(s,s.hand)
    }
    c.addEventListener('pointerdown',e=>{
      const s=this.sim
      if(!s?.manual||!s.blocks||e.button!==0||e.shiftKey)return
      if(s.hand?.open)s.hand.step(s,540)
      if(grab||s.hand||!e.isPrimary){e.stopImmediatePropagation();return}
      if(!pointer(e))return
      const i=hit(s)
      if(i<0)return
      e.stopImmediatePropagation()
      if(s.p[i][2]>.029||s.policy.i===i&&s.status.some(Boolean)){
        this.onBusy?.('The robot is holding '+s.word[i])
        return
      }
      const [x,y]=s.p[i]
      grab={s,i,dx:x-point.x,dy:y-point.y,px:e.clientX,py:e.clientY,id:e.pointerId}
      this.grabbed=true
      c.setPointerCapture(e.pointerId)
      c.style.cursor='grabbing'
      this.controls.enabled=false
    },true)
    c.addEventListener('pointermove',e=>{
      if(!grab){
        if(this.sim?.manual&&this.sim.blocks&&!e.buttons&&pointer(e)){
          c.style.cursor=hit(this.sim)>=0?'grab':''
          e.stopImmediatePropagation()
        }
        return
      }
      e.stopImmediatePropagation()
      follow(e)
    },true)
    const finish=e=>{
      if(!grab||e.pointerId!==grab.id)return
      e.stopImmediatePropagation()
      if(e.type==='pointerup')follow(e)
      grab.s.hand?.release()
      clear()
    }
    for(const name of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(name,finish,true)
    window.addEventListener('blur',()=>{if(grab){grab.s.hand?.release();clear()}})
    reposition(this)
    super.dragControls() // Shift-drag slides a piece. Challenge remains unchanged.
  }
  follow(){
    super.follow()
    // Keeping the earbud centered would undo the visible motion on release.
    // Retain the old framing within the pickup area, then follow the lift.
    if(!this.earbudAnchor)return
    const [x,,z]=this.sim.p[0]
    if(x>-.05||z>.045){this.earbudAnchor=null;return}
    const offset=this.earbudAnchor.clone().sub(this.controls.target)
    offset.z=0
    offset.clampLength(0,.028).multiplyScalar(1-T.MathUtils.smoothstep(z,.01,.045))
    this.camera.position.add(offset)
    this.controls.target.add(offset)
  }
  draw(){
    this.drawing=true
    try{super.draw()}finally{this.drawing=false}
  }
  sync(){
    super.sync()
    if(this.drawing&&this.preview?.changed){
      const {i,x,y,z,poses}=this.preview
      const node=this.nodes[19+i]
      node.position.set(x,y,z)
      const yaw=poses[i][2]
      node.rotation.set(0,0,yaw)
      if(this.budShadow){
        this.budShadow.position.set(x-.008*Math.cos(yaw),y-.008*Math.sin(yaw),.0001)
        this.budShadow.rotation.z=yaw
      }
    }
  }
  bind(sim,dark){
    this.earbudAnchor=null
    this.cancelPreview()
    this.cancelHand()
    super.bind(sim,dark)
  }
}
