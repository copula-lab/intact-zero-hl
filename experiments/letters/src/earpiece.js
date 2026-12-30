import * as T from 'three'
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js'
import {mat,mesh,paint} from './shapes.js'

const {PI,cos,sin,sqrt,min,max}=Math
const pitch=PI/2-1.02,C=cos(pitch),S=sin(pitch)
const centerX=-2.1,centerZ=.65
const blend=(a,b,k)=>min(a,b)-Math.max(0,k-Math.abs(a-b))**2/(4*k)

// Millimetres in the upright earbud frame. The speaker and the offset stem
// use the ellipsoid, angle and cylinder from the contact model. Blend the
// neck as one continuous surface, then flatten the mouth of the driver.
function shellField(x,y,z) {
  const dx=x-centerX,dz=z-centerZ
  const u=C*dx+S*dz, v=C*dz-S*dx
  const oval=(sqrt((u/10.6)**2+(v/8)**2+(y/8.6)**2)-1)*8
  const driver=-blend(-oval,u+9.22,.85)
  const shaft=sqrt((x-4)**2+y*y)-3.975
  const stem=-blend(-shaft,min(z+27.78,-z),.52)
  return -blend(-blend(driver,stem,2.95),8-x,.12)
}

let mould
function shellGeometry(material) {
  if(mould) return mould.clone()
  const n=86
  const field=new MarchingCubes(n,material,false,false,78000)
  field.isolation=0
  let k=0
  for(let i=0;i<n;i++) for(let j=0;j<n;j++) for(let h=0;h<n;h++) {
    field.field[k++]=-shellField(24*(h/n-.5)-2,21*(j/n-.5),43*(i/n-.5)-9.5)
  }
  field.update()
  const positions=new Float32Array(field.count*3)
  const normals=new Float32Array(positions.length)
  const shade=new Float32Array(positions.length)
  const f=shellField, a=field.positionArray, e=.012
  for(let i=0;i<positions.length;i+=3) {
    let x=a[i]*12-2,y=a[i+1]*10.5,z=a[i+2]*21.5-9.5
    // Reproject to the analytic surface to keep the reflections smooth.
    const nx=f(x+e,y,z)-f(x-e,y,z), ny=f(x,y+e,z)-f(x,y-e,z), nz=f(x,y,z+e)-f(x,y,z-e)
    const s=1/Math.hypot(nx,ny,nz)
    const d=f(x,y,z)*s
    x-=nx*d
    y-=ny*d
    z-=nz*d
    positions.set([x,y,z],i)
    normals.set([nx*s,ny*s,nz*s],i)
    const seam=1-.12*Math.exp(-((x+.4)**2+y*y+(z+7)**2)*.08)
    shade.set([seam,seam,seam],i)
  }
  field.geometry.dispose()
  mould=new T.BufferGeometry()
  mould.setAttribute('position',new T.BufferAttribute(positions,3))
  mould.setAttribute('normal',new T.BufferAttribute(normals,3))
  mould.setAttribute('color',new T.BufferAttribute(shade,3))
  return mould.clone()
}

// The oblong port follows the speaker's curved surface. Mapping the trimmed
// capsule vertex by vertex keeps the dark grille flush at oblique views.
function port(parent,u0,v0,length,radius,sign,material,height) {
  const geo=new T.PlaneGeometry(2,2,40,20)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const t=p.getX(i), w=p.getY(i)
    const du=t*(length/2-radius+radius*sqrt(max(0,1-w*w)))
    const u=u0+du,v=v0+w*radius
    geo.attributes.uv.setXY(i,.5+du/length,.5+w*radius/length)
    const y=sign*(8.6*sqrt(max(0,1-(u/10.6)**2-(v/8)**2))+height)
    p.setXYZ(i,centerX+C*u-S*v,y,centerZ+S*u+C*v)
  }
  if(sign>0) {
    // outward winding on both sides
    for(let i=0;i<geo.index.count;i+=3) {
      const first=geo.index.getX(i)
      geo.index.setX(i,geo.index.getX(i+1))
      geo.index.setX(i+1,first)
    }
  }
  geo.computeVertexNormals()
  return mesh(parent,geo,material)
}

export function earpiece(item,enamel,steel) {
  const b=new T.Group()
  b.rotation.y=PI/2
  b.scale.setScalar(.001)
  item.add(b)
  const plastic=enamel.clone()
  plastic.vertexColors=true
  // Local occlusion as the lower speaker settles into its matching recess.
  const seating={value:0}
  plastic.onBeforeCompile=shader=>{
    shader.uniforms.seating=seating
    shader.vertexShader='varying float height;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nheight=position.z;')
    shader.fragmentShader='varying float height; uniform float seating;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>', 'outgoingLight*=mix(1.,.26+.74*smoothstep(-7.,.5,height),seating);\n#include <opaque_fragment>')
  }
  mesh(b,shellGeometry(plastic),plastic)
  const seal=mat(0x171a1f,{metalness:.18,roughness:.36})
  const screen=paint(384,384,ctx=>{
    ctx.fillStyle='#494d51'
    ctx.fillRect(0,0,384,384)
    for(let i=0;i<=26;i++) for(let j=0;j<=26;j++){
      ctx.beginPath()
      ctx.arc((i+.5*(j%2))*14.77,14.77*j,6.1,0,PI*2)
      ctx.fillStyle='#07080b'
      ctx.fill()
    }
  })
  const grille=mat(screen?0xffffff:0x151619,{map:screen,roughness:.55,metalness:.12})
  const driver=new T.Group()
  driver.position.set(centerX-C*9.22,0,centerZ-S*9.22)
  driver.rotation.y=-PI/2-pitch
  b.add(driver)
  mesh(driver,new T.TorusGeometry(3.47,.16,12,72),seal)
  mesh(driver,new T.CircleGeometry(3.42,72),grille,0,0,.045)
  const seam=mesh(driver,new T.TorusGeometry(5.973,.038,8,96),mat(0xbcbebf,{roughness:.38}),0,0,-2.14)
  seam.scale.y=8.6/8

  // Two layers separate the polished window border and fine acoustic mesh.
  for(const [u,v,l,r,s] of [[3.3,2.28,7.12,1.71,-1],[2.5,-.4,6.6,1.34,1],[-4.7,1.2,2.1,1.05,1]]) {
    port(b,u,v,l+.18,r+.09,s,seal,.068)
    port(b,u,v,l-.3,r-.15,s,grille,.125)
  }
  // An inset force sensor on the narrow, straight portion of the stem.
  function inset(w,h,m,depth) {
    const geo=new T.PlaneGeometry(2,2,20,50)
    const p=geo.attributes.position
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i)*w,y=p.getY(i)
      p.setXYZ(i,4+x,-sqrt(3.975**2-x*x)-depth,-15+y*(h-w+sqrt(max(0,w*w-x*x))))
    }
    geo.computeVertexNormals()
    mesh(b,geo,m)
  }
  inset(1.05,4.14,mat(0xbfc4c8),.015)
  inset(.94,4.03,mat(0xe4e5e6,{roughness:.32}),.045)
  const info=paint(128,128,c=>{
    c.font='500 86px Arial'
    c.textAlign='center'
    c.fillStyle='#747880'
    c.fillText('R',64,95)
  })
  if(info){
    const stamp=mesh(b,new T.PlaneGeometry(3.1,3.1),new T.MeshBasicMaterial({
      map:info,transparent:true,depthWrite:false}),4,-3.99,-23.25)
    stamp.rotation.x=PI/2
    stamp.castShadow=false
  }
  // The conducting ring rolls under the base around the microphone.
  mesh(b,new T.CylinderGeometry(3.94,3.86,.94,80),steel,4,0,-28.06).rotation.x=PI/2
  mesh(b,new T.TorusGeometry(3.42,.457,16,80),steel,4,0,-28.54)
  mesh(b,new T.CircleGeometry(3.43,72),steel,4,0,-28.94).rotation.x=PI
  const mic=mesh(b,new T.CircleGeometry(2.16,48),grille,4,0,-28.96)
  mic.rotation.x=PI
  mic.scale.x=.42
  return seating
}
