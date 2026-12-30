// The editor describes a *new* workcell. Give MuJoCo the initial poses in
// its model file, before the first step. The policy never sees the editor.
const item=/<body name="item(\d+)" pos="([^"]+)" euler="([^"]+)">/g
export function readStart(xml){
  return Array.from(xml.matchAll(item),([,,pos,euler])=>{
    const [x,y]=pos.split(' ').map(Number)
    return [x,y,Number(euler.split(' ')[2])]
  })
}
export function compileStart(sim,xml,layout){
  if(sim.count!==0)throw Error('Start already in motion')
  if(layout){
    if(layout.length!==sim.goals.length||!layout.flat().every(Number.isFinite))throw Error('Invalid start')
    xml=xml.replace(item,(_,i,pos)=>{
      const [x,y,yaw]=layout[i]
      return '<body name="item'+i+'" pos="'+[x,y,pos.split(' ')[2]].join(' ')+'" euler="0 0 '+yaw+'">'
    })
    sim.edited=true
  }
  const {mj,policy}=sim
  sim.dispose()
  sim.xml=xml
  mj.FS.writeFile('/preview.xml',xml)
  const model=sim.model=mj.MjModel.loadFromXML('/preview.xml')
  const d=sim.data=new mj.MjData(model)
  sim.geomBodies=model.geom_bodyid
  for(let j=0;j<2;j++)d.qpos.set([...policy.home[j],.035,-.035],8*j)
  mj.mj_forward(model,d)
  sim.p=sim.goals.map((_,i)=>d.xpos.subarray(57+3*i,60+3*i))
  sim.M=sim.goals.map((_,i)=>d.xmat.subarray(171+9*i,180+9*i))
}
