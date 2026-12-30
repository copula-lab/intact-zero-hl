import * as T from 'three'
import {marks,paintColor,lenses} from './optics.js'

// The capture uses the SAME scene and materials as the spectator. Robot meshes
// can occlude the markers. No auxiliary ID layer, depth readback or hidden pass.
export function addStickers(nodes,task,word){
  marks(task[0],word).forEach(([x,y,theta,d,z,r],i)=>{
    for(let j=0;j<2;j++){
      const along=(j?1:-1)*d
      const stamp=new T.Mesh(new T.CircleGeometry(r,48),new T.MeshBasicMaterial({
        color:paintColor(i*2+j),toneMapped:false,side:T.DoubleSide
      }))
      stamp.position.set(x+along*Math.cos(theta),y+along*Math.sin(theta),Array.isArray(z)?z[j]:z)
      nodes[19+i].add(stamp)
    }
  })
}
export class TableCamera {
  constructor(view){
    this.view=view
    this.cam=new T.OrthographicCamera(-1,1,1,-1,.01,2)
    this.target=new T.WebGLRenderTarget(1,1,{colorSpace:T.SRGBColorSpace})
  }
  capture(task){
    const [w,h,p,cy]=lenses[task[0]],v=this.view,r=v.renderer,c=this.cam
    this.target.setSize(w,h)
    if(this.pixels?.length!==4*w*h)this.pixels=new Uint8Array(4*w*h)
    const x=w/(2*p),y=h/(2*p)
    Object.assign(c,{left:-x,right:x,top:y,bottom:-y})
    c.position.set(0,cy,1.1)
    c.updateProjectionMatrix()
    v.sync()
    const old=r.getRenderTarget(), update=r.shadowMap.enabled
    try {
      r.shadowMap.enabled=false
      r.setRenderTarget(this.target)
      r.render(v.scene,c)
      r.readRenderTargetPixels(this.target,0,0,w,h,this.pixels)
    }finally{
      r.setRenderTarget(old)
      r.shadowMap.enabled=update
    }
    return this.pixels
  }
  display(canvas){
    const {width:w,height:h}=this.target
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(this.pixels.buffer),w,h),0,0)
    canvas.style.transform='scaleY(-1)'
  }
}
