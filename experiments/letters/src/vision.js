// Strict input boundary. This module has no scene, model, simulator, seed,
// object pose, depth, camera transform, kick events or success flags.
import {Policy} from './policy-v2.js'
import {lenses,marks} from './optics.js'

const {cos,sin,atan2,hypot}=Math
export class Eye {
  constructor(task,word,mounts){
    this.type=task[0]
    this.lens=lenses[this.type]
    this.pattern=marks(this.type,word)
    const n=this.type==='a'?1:this.pattern.length
    this.xy=Array(n).fill(0)
    this.rot=Array(n).fill(0)
    this.frames=0
    // Fixed task instructions and robot calibration. The case is localized
    // from the second tag pair at reset. Never supply its actual pose.
    const goals=this.type==='j'?this.pattern.map(([x,y,a],i)=>[(i-(n-1)/2)*.079,-.112,.005,x,y,a]):
      this.type==='m'?[[-.017,0,.066],[.017,0,.066]]:this.type==='r'?[[0,0,.17]]:[[0,0,.035,0]]
    this.policy=new Policy(task,mounts.map(b=>b.slice()),goals)
  }
  observe(pixels){
    const [w,h,ppm,cy]=this.lens
    const sums=this.pattern.flatMap(()=>[[0,0,0],[0,0,0]])
    // Accumulate the centroids of the colored stickers. Row zero is at the
    // bottom, as returned by the camera. Ignore alpha entirely.
    for(let i=0;i<pixels.length;i+=4){
      if(Math.abs(pixels[i]-241)>1) continue
      const k=Math.round((pixels[i+1]-16)/18)
      if(!sums[k]||Math.abs(pixels[i+1]-16-18*k)>1||Math.abs(pixels[i+2]-222+17*k)>1)continue
      const j=i>>2, b=sums[k]
      b[0]+=j%w+.5
      b[1]+=Math.floor(j/w)+.5
      b[2]++
    }
    const blobs=sums.map(([x,y,n])=>[(x/n-w/2)/ppm,(y/n-h/2)/ppm+cy,n])
    this.frames++
    this.visible=0
    this.pattern.forEach(([u,v,t,d,,radius],i)=>{
      const [x,y,n]=blobs[2*i], [X,Y,N]=blobs[2*i+1]
      const area=Math.PI*(radius*ppm)**2
      const scale=hypot(X-x,Y-y)/(2*d)
      if(Math.min(n,N)<area*.78||Math.max(n,N)>area*1.25||Math.abs(scale-1)>.095)return
      const a=atan2(Y-y,X-x)-t,c=cos(a),s=sin(a)
      const px=(x+X)/2-u*c+v*s,py=(y+Y)/2-u*s-v*c
      this.visible++
      if(this.type==='a'&&i===1){
        this.policy.g[0]=[px,py,.035,a]
        this.dock=true
        return
      }
      const z=({j:.005,a:.0081,m:.0091,r:.17})[this.type]
      this.xy[i]=[px,py,z]
      this.rot[i]=[c,0,0,s]
    })
    return this.xy.every(Boolean)&&(this.type!=='a'||this.dock)
  }
  needsFrame(tick){
    if(!this.frames)return true
    if(this.type!=='j')return false
    const {phase,n,queue}=this.policy
    return (['return','recover'].includes(phase)&&!queue.length) ||
      (phase==='approach' && [248,156,56].includes(n)) ||
      (phase==='lower' && n===110) || (phase==='done'&&tick%70===0) || (phase==='lift' && n===1)
  }
  control(joints,velocity){
    return this.policy.step(joints,velocity,this.xy,this.rot)
  }
}
