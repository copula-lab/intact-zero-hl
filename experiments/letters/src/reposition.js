// Direct start editing for tasks whose grasp sequence is planned at reset.
// Only the display moves during the gesture. On release the caller compiles
// a new workcell with the same seed, options, item rotations and scramble.
import * as T from 'three'
import {readStart} from './starts.js'

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
export function boundStart(task,i,x,y){
  if(task==='rubiks_turn')return [clamp(x,-.025,.025),clamp(y,-.025,.025)]
  if(task==='marker_insert')return [i?clamp(x,.15,.32):clamp(x,-.32,-.15),clamp(y,-.12,.02)]
  return [clamp(x,-.173,-.085),clamp(y,-.067,.067)]
}

// Position the label outside the projected object, including in close-up.
export function showTarget(view,x,y,z,size,label,stack=false){
  const el=document.querySelector('#dropTarget'),cam=view.camera
  const {clientWidth:w,clientHeight:h}=view.canvas
  const pt=new T.Vector3(x,y,z)
  const radius=size*h/(2*cam.position.distanceTo(pt)*Math.tan(cam.fov*Math.PI/360))
  pt.project(cam)
  const left=(1+pt.x)*w/2,top=(1-pt.y)*h/2
  el.style.left=left+'px'
  el.style.top=top+'px'
  el.style.setProperty('--nudge',clamp(left,84,w-84)-left+'px')
  el.style.setProperty('--gap',clamp(radius-10,19,Math.max(19,top-60))+'px')
  el.classList.toggle('stack',stack)
  el.dataset.label=label
  el.hidden=false
}

export function reposition(view){
  const c=view.canvas,ray=new T.Raycaster(),point=new T.Vector3()
  const plane=new T.Plane(new T.Vector3(0,0,1))
  const indicator=document.querySelector('#dropTarget')
  const enabled=()=>view.sim?.manual&&!view.sim.blocks&&(view.sim.full||['marker_insert','airpods_insert'].includes(view.sim.task))
  function locate(e){
    const r=c.getBoundingClientRect()
    ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},view.camera)
  }
  function hit(){
    const s=view.sim
    let choice=-1,best=Infinity
    for(let i=0;i<s.p.length;i++){
      const hit=ray.intersectObject(view.nodes[i+19],true)[0]
      if(hit&&hit.distance<best){choice=i;best=hit.distance}
    }
    if(choice>=0)return choice
    // Also accept a few pixels around a thin barrel on a small touchscreen.
    const radius=s.full?.034:s.task==='marker_insert'?.017:.016
    return s.p.findIndex(([x,y,z])=>ray.ray.distanceToPoint(point.set(x,y,z))<radius)
  }
  function reset(){
    view.preview=null
    c.style.cursor=''
    indicator.hidden=true
    view.controls.enabled=true
    view.dirty=true
  }
  view.cancelPreview=reset
  c.addEventListener('pointerdown',e=>{
    if(!enabled()||e.button!==0)return
    if(!e.isPrimary||view.preview){e.stopImmediatePropagation();return}
    locate(e)
    const i=hit()
    if(i<0)return
    const sim=view.sim,[x,y,z]=sim.p[i]
    plane.constant=-z
    if(!ray.ray.intersectPlane(plane,point))return
    e.stopImmediatePropagation()
    view.preview={i,id:e.pointerId,x,y,px:e.clientX,py:e.clientY,dx:x-point.x,dy:y-point.y,poses:readStart(sim.xml)}
    c.setPointerCapture(e.pointerId)
    c.style.cursor='grabbing'
    view.controls.enabled=false
  },true)
  function move(e){
    const p=view.preview
    if(!p||e.pointerId!==p.id)return
    e.stopImmediatePropagation()
    if(!p.changed&&Math.hypot(e.clientX-p.px,e.clientY-p.py)<3)return
    locate(e)
    if(!ray.ray.intersectPlane(plane,point))return
    const {task,full}=view.sim
    const [x,y]=boundStart(task,p.i,point.x+p.dx,point.y+p.dy)
    p.changed=true
    p.x=x
    p.y=y
    p.z=full?.03:task==='marker_insert'?.009:.008
    p.poses[p.i][0]=x
    p.poses[p.i][1]=y
    view.dirty=true
    showTarget(view,x,y,p.z,full?.054:task==='marker_insert'?.032:.019,
      'New start · '+Math.round(x*1000)+' / '+Math.round(y*1000)+' mm')
  }
  c.addEventListener('pointermove',e=>{
    if(!enabled())return
    if(view.preview)move(e)
    else if(!e.buttons){locate(e);c.style.cursor=hit()>=0?'grab':''}
  },true)
  const finish=e=>{
    const p=view.preview
    if(!p||e.pointerId!==p.id)return
    if(e.type==='pointerup')move(e)
    e.stopImmediatePropagation()
    reset()
    if(p.changed&&e.type==='pointerup')view.onPlace(p.poses,p.i)
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(name,finish,true)
  window.addEventListener('blur',()=>{if(view.preview)reset()})
}
