// Two calibrated oblique photos of the same scene. No depth or object-ID pass.
import * as T from 'three'
import {LetterEye,sideSlope} from './letter-recovery.js'
import {lenses,marks} from './optics.js'
const cameras=new WeakMap()
function rig(view){
  const [w,h,ppm,cy]=lenses.j
  const plane=.005+marks('j','A')[0][4]
  const x=w/(2*ppm*Math.hypot(1,sideSlope)),y=h/(2*ppm)
  const target=new T.WebGLRenderTarget(w,h,{colorSpace:T.SRGBColorSpace})
  const shots=[-1,1].map(sign=>{
    const camera=new T.OrthographicCamera(-x,x,y,-y,.01,2)
    camera.position.set(sign*sideSlope*(1.1-plane),cy,1.1)
    camera.lookAt(0,cy,plane)
    return {camera,pixels:new Uint8Array(w*h*4)}
  })
  return ()=>{
    const r=view.renderer,previous=r.getRenderTarget(),shadows=r.shadowMap.enabled
    try{
      r.shadowMap.enabled=false
      r.setRenderTarget(target)
      for(const {camera,pixels} of shots){
        r.render(view.scene,camera)
        r.readRenderTargetPixels(target,0,0,w,h,pixels)
      }
    }finally{r.setRenderTarget(previous);r.shadowMap.enabled=shadows}
    return {left:shots[0].pixels,right:shots[1].pixels}
  }
}
export function letterCamera(sim,view){
  if(!sim.blocks||!sim.rgb)return
  const eye=sim.eye=new LetterEye(sim.task,sim.word,sim.base)
  const motor=eye.policy
  sim.policy={
    get i(){return eye.index},
    get home(){return motor.home},
    get phase(){return motor.phase},
    get f(){return motor.f}
  }
  const capture=sim.readFrame
  if(!cameras.has(view))cameras.set(view,rig(view))
  const side=cameras.get(view)
  sim.readFrame=()=>{
    const top=capture()
    if(!eye.atHome)return {top}
    const shots=side()
    sim.sideViews=shots
    return {top,...shots}
  }
}
