import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export function mat(color,opts) {
  return new T.MeshStandardMaterial({color,roughness:.55,metalness:.08,...opts})
}
export function mesh(parent,geo,material,x=0,y=0,z=0) {
  const part=new T.Mesh(geo,material.isMaterial?material:mat(material))
  parent.add(part)
  part.position.set(x,y,z)
  part.castShadow=true
  part.receiveShadow=true
  return part
}
export function box(g,color,size,pos,r=.002) {
  return mesh(g,new RoundedBoxGeometry(...size,3,r),color,...pos)
}
export function paint(w,h,draw) {
  if(typeof document==='undefined') return null
  const el=document.createElement('canvas')
  el.width=w
  el.height=h
  draw(el.getContext('2d'),w,h)
  const map=new T.CanvasTexture(el)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return map
}
export function decal(g,w,h,map,x,y,z) {
  const m=mesh(g,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1
  }),x,y,z)
  m.castShadow=false
  return m
}
export function contactShadow(g,x,y,w,h) {
  const texture=paint(64,64,ctx=>{
    const f=ctx.createRadialGradient(32,32,1,32,32,32)
    f.addColorStop(0,'rgba(9,24,52,.5)')
    f.addColorStop(.6,'rgba(9,24,52,.18)')
    f.addColorStop(1,'rgba(9,24,52,0)')
    ctx.fillStyle=f
    ctx.fillRect(0,0,64,64)
  })
  return decal(g,w,h,texture,x,y,.00027)
}

export function letterGeometry(loops) {
  const vectors=ring=>ring.map(([a,b])=>new T.Vector2(a,b))
  const shape=new T.Shape(vectors(loops[0]))
  shape.holes=loops.slice(1).map(ring=>new T.Path(vectors(ring)))
  const geometry=new T.ExtrudeGeometry(shape,{
    depth:9,bevelSegments:4,bevelThickness:.5,bevelSize:.38,steps:1
  })
  geometry.translate(0,0,-4.5)
  const uv=geometry.attributes.uv
  for(let k=0;k<uv.count;k++) uv.setXY(k,.5+uv.getX(k)/96,.5+uv.getY(k)/96)
  geometry.scale(.001,.001,.001)
  return geometry
}
