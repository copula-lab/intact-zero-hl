// All changes are made to MJCF before compilation. No edits to a running state.
export function seeded(seed) {
  let s=Number(seed)>>>0
  return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
}
export const standard={x:0,y:0,yaw:0,mass:100,grip:100,scale:100,font:'regular',kick:320}
export const weights={regular:1,light:.84,bold:1.14}
export function sample(task,seed,hard=false) {
  const rand=seeded(seed^0xbce572e5)
  const r=n=>Math.round((rand()*2-1)*n)
  const j=task[0]==='j', cube=task[0]==='r'
  const d=hard?2:1, span=cube?2:j?13:18
  return {x:r(span*d),y:r(span*d),yaw:r((cube?2:10)*d),mass:100+r(14*d),
    grip:100+r(17*d),scale:100+r(2*d),font:j?['regular','light','bold'][Math.floor(rand()*3)]:'regular',
    kick:120+Math.round(rand()*435)}
}
export function alter(xml,task,c) {
  const scale=c.scale/100
  const w=weights[c.font], f=c.grip/100
  const mult=(s,k)=>s.split(' ').map(v=>Number(v)*k).join(' ')
  xml=xml.replace(/friction="2.2 /g,'friction="'+(2.2*f)+' ')
    .replace('friction=".65 .003','friction="'+(.65*f)+' .003')
  if(task[0]==='j') xml=xml.replace(/(name="letter[^"]+"[^>]+size="[^ ]+ )0\.00525 /g,(_,s)=>s+(.00525*w)+' ')
  return xml.replace(/<body name="(?:item\d+|face)"[^>]*>|<geom name="(?:letter[^"]+|(?:pen|clip|grip|cap)\d|stem|contact|earpiece|band|core|slab)"[^>]*>/g,tag=>{
    if(tag.startsWith('<body name="item')) return tag
    return tag.replace(/(size|pos|mass)="([^"]+)"/g,(_,key,val)=>key+'="'+mult(val,key==='mass'?c.mass/100:scale)+'"')
  })
}
