// Orthographic calibration in metres. The two spot positions are object-local
// coordinates. Spot hue identifies the pair, never a world coordinate.
// A–Z triples in half-millimetres and quarter turns.
const b=[0, -30, 0.0, -46, -32, 1.0, -46, 0, 1.0, -46, 0, 1.0, -3, 0, 0.0, -5, 0, 0.0, -46, 0, 1.0, 0, 0, 0.0, 0, 0, 1.0, 42, 25, -1.0, -46, -41, 1.0, -42, 5, -1.0, -48, -45, 1.0, -46, -4, 1.0, -46, 0, 1.0, -46, -38, 1.0, -46, 0, 1.0, -46, -38, 1.0, 0, 0, -0.1855471581554847, 0, -5, -1.0, -46, 24, -1.0, -26, 4, -0.800800891533253, -50, 38, -0.9625948815174468, -25, -35, 0.6051369134225069, 0, -38, 1.0, 0, 0, 0.6032589844377457]
export const lenses={
  j:[1440,800,2000,-.045],m:[2120,660,2500,-.048],
  a:[1680,864,4000,0],r:[720,432,4200,0]
}
export const paintColor=k=>(241<<16)+((16+k*18)<<8)+(222-k*17)
export function marks(type,word){
  if(type==='j')return Array.from(word,ch=>{
    const i=3*(ch.charCodeAt(0)-65),x=b[i]/2000,y=b[i+1]/2000,t=b[i+2]*(Math.PI/2)
    return [x,y,t,.0074,.00516,.00245]
  })
  if(type==='a')return [
    [-.010,0,0,.012,[.00028,.0118],.0017],
    [-.013,-.0248,0,.0328,.00392,.00132]
  ]
  if(type==='m')return [0,1].map(()=>[0,0,0,.043,.00925,.003])
  return [[-.010,0,0,.010,.03018,.0038]]
}
