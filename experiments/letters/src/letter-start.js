// A physical test fixture, compiled before time zero. The JEPA layout
// approximates a reported overlap. Only this scene setup knows the order.
import {compileStart,readStart} from './starts.js'
export function stackedStart(sim,edited){
  const layout=edited||readStart(sim.xml)
  const top=sim.word==='JEPA'?3:1
  if(!edited&&top===3){
    const [jx,jy]=sim.goals[0],[x,y]=sim.goals[3]
    layout[0]=[jx,jy,0]
    layout[1]=[-.144,-.009,-.16]
    layout[2]=[x-.012,y,Math.PI]
    layout[3]=[x,y,0]
  }else if(!edited){
    const [x,y,yaw]=layout[0]
    layout[1]=[x,y,yaw+Math.PI]
  }
  const a=layout[top-1],b=layout[top]
  if(Math.hypot(a[0]-b[0],a[1]-b[1])>=.094){
    compileStart(sim,sim.xml,layout)
    return
  }
  const item=new RegExp('(<body name="item'+top+'" pos="[^ ]+ [^ ]+ )([^"]+)')
  const xml=sim.xml.replace(item,(_,prefix,z)=>prefix+(Number(z)+.01015))
  compileStart(sim,xml,layout)
  sim.stackedStart=true
}
