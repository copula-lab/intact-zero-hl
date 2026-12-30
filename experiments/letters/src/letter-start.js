// Geometry for the pointer and initial layout only. Never passed to the controller.
import {compileStart,readStart} from './starts.js'

// Compare the projected collision bars rather than blocking a large disc
// around every letter. This lets closely spaced letters sit side by side.
function bars(sim,poses){
  const model=sim.model
  const pieces=poses.map(()=>[])
  for(let k=0;k<model.ngeom;k++){
    const i=sim.geomBodies[k]-19
    if(!pieces[i])continue
    const [x,y,a]=poses[i],c=Math.cos(a),s=Math.sin(a)
    const u=model.geom_pos[3*k],v=model.geom_pos[3*k+1]
    const b=a+2*Math.atan2(model.geom_quat[4*k+3],model.geom_quat[4*k])
    const h=Math.cos(b),t=Math.sin(b)
    pieces[i].push({x:x+c*u-s*v,y:y+s*u+c*v,axes:[[h,t],[-t,h]],
      w:model.geom_size[3*k],d:model.geom_size[3*k+1]})
  }
  return pieces
}

// A centre-to-centre drop can leave a narrow hook balanced on an edge.
// Try the nearest small offset whose contact area surrounds the upper
// piece's centre of mass. Only the pointer target moves. On release all
// forces from the hand stop, so the result must stand under gravity.
const step=.002
const offsets=[]
for(let x=-9;x<=9;x++)for(let y=-9;y<=9;y++)if(x*x+y*y<=81)offsets.push([x,y])
offsets.sort(([a,b],[c,d])=>a*a+b*b-c*c-d*d)
const directions=Array.from({length:32},(_,i)=>[Math.cos(i*Math.PI/16),Math.sin(i*Math.PI/16)])
export function supportedDrop(sim,top,base,angles){
  const poses=angles.map(a=>[0,0,a])
  const pieces=bars(sim,poses),pos=sim.model.body_ipos,idx=(19+top)*3
  const c=Math.cos(angles[top]),s=Math.sin(angles[top])
  const cx=c*pos[idx]-s*pos[idx+1],cy=s*pos[idx]+c*pos[idx+1]
  function covers(piece,x,y){
    return piece.some(b=>{
      const [u,v]=b.axes[0],dx=x*step-b.x,dy=y*step-b.y
      return Math.abs(u*dx+v*dy)<b.w-.0004&&Math.abs(u*dy-v*dx)<b.d-.0004
    })
  }
  const upper=[],lower=new Set()
  for(let x=-24;x<=24;x++)for(let y=-24;y<=24;y++){
    if(covers(pieces[top],x,y))upper.push([x*96+y,x*step-cx,y*step-cy])
    if(covers(pieces[base],x,y))lower.add(x*96+y)
  }
  for(const [u,v] of offsets){
    const patch=upper.filter(([k])=>lower.has(k+u*96+v))
    if(patch.length>=6&&directions.every(([a,b])=>patch.some(([,x,y])=>a*x+b*y>.0018)))return [u*step,v*step]
  }
  return [0,0]
}

export function letterLayers(sim,poses,top){
  const pieces=bars(sim,poses)
  const span=(p,x,y)=>Math.abs(p.axes[0][0]*x+p.axes[0][1]*y)*p.w+
    Math.abs(p.axes[1][0]*x+p.axes[1][1]*y)*p.d
  const overlap=(a,b)=>[...a.axes,...b.axes].every(([x,y])=>
    Math.abs((a.x-b.x)*x+(a.y-b.y)*y)<span(a,x,y)+span(b,x,y)+.0003)
  const order=poses.map((_,i)=>i).sort((a,b)=>(a===top)-(b===top)||(poses[a][3]||0)-(poses[b][3]||0))
  const placed=[]
  for(const i of order){
    let layer=0
    for(const j of placed){
      if(pieces[i].some(a=>pieces[j].some(b=>overlap(a,b))))layer=Math.max(layer,poses[j][3]+1)
    }
    poses[i][3]=layer
    placed.push(i)
  }
}

export function stackedStart(sim,edited){
  const layout=edited||readStart(sim.xml)
  if(!edited&&sim.word==='JEPA'){
    const [jx,jy]=sim.goals[0],[x,y]=sim.goals[3]
    layout[0]=[jx,jy,0]
    layout[1]=[-.144,-.009,-.16]
    layout[2]=[x-.012,y,Math.PI]
    layout[3]=[x,y,0,1]
  }else if(!edited){
    const [x,y,yaw]=layout[0]
    layout[1]=[x,y,yaw+Math.PI,1]
  }
  sim.startLayers=layout.map(p=>p[3]||0)
  const xml=sim.xml.replace(/(<body name="item(\d+)" pos="[^ ]+ [^ ]+ )([^"]+)/g,
    (_,prefix,i,z)=>prefix+(Number(z)+sim.startLayers[i]*.01015))
  compileStart(sim,xml,layout)
  sim.stackedStart=sim.startLayers.some(Boolean)
}
