import * as T from 'three'
import {mat,mesh,box,paint,decal} from './shapes.js'
import {earpiece} from './earpiece.js'

// All profiles are in millimetres. Axis +Y points to the hinge.
const {PI,cos,sin,abs}=Math, count=128, turn=PI*2
const group=(parent,x=0,y=0,z=0)=>{
  const child=new T.Group()
  child.position.set(x,y,z)
  parent.add(child)
  return child
}
function disc(g,m,x,y,z,r,h,sides=64) {
  const part=mesh(g,new T.CylinderGeometry(r,r,h,sides),m,x,y,z)
  part.rotation.x=PI/2
  return part
}
function rim(rx,ry,n=2.65,bite=0) {
  return Array.from({length:count},(_,i)=>{
    const a=turn*i/count, x=cos(a), y=sin(a)
    const r=(abs(x)**n+abs(y)**n)**(-1/n)
    const lip=y<0 ? bite*(1-T.MathUtils.smoothstep(abs(r*x*rx),10.5,14)) : 0
    return new T.Vector2(rx*r*x,ry*r*y+lip)
  })
}

// Rings in ascending order form a shell. Descending rings form a recess.
// Sharing normals around the last edge prevents a visible line at the join.
function loft(parent,material,sections) {
  const positions=[],indices=[],colors=[]
  sections.forEach(([height,points,shade=1],j)=>{
    points.forEach(({x,y},i)=>{
      positions.push(x,y,height)
      colors.push(shade,shade,shade)
      if(!j) return
      const a=(j-1)*count+i,b=(j-1)*count+(i+1)%count
      indices.push(a,b,a+count,b,b+count,a+count)
    })
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const finish=material.clone()
  finish.vertexColors=true
  return mesh(parent,g,finish)
}
function housing(g,m,rows,n=2.65) {
  return loft(g,m,rows.map(([z,w,d,s,b])=>[z,rim(w,d,n,b),s]))
}

// The mould widens near each stem and narrows toward the acoustic outlet.
// Both sides follow the same spline, mirrored about the centre of the case.
function pocket(side,lid) {
  const controls=lid?[
    [1.32,-1.7],[3.3,-5.7],[9.2,-9.6],[15.4,-11.2],[20,-10],[23.6,-5.4],
    [25.1,.2],[24.4,6.1],[21,9.12],[15.1,9.86],[8.65,8.5],[3.1,5.1]
  ]:[
    [1.17,-1.7],[3.18,-5.5],[8.87,-8.04],[13.8,-8.24],[18.82,-7.12],
    [21.76,-4.85],[23.38,-1.04],[23.06,3.32],[21.05,6.51],[16.92,7.58],
    [11.81,8.98],[5.63,7.27],[2.3,4.52]
  ]
  const path=new T.CatmullRomCurve3(controls.map(([x,y])=>new T.Vector3(x,y,0)),true)
  return Array.from({length:count},(_,i)=>{
    const p=path.getPointAt((count+i*side)%count/count)
    return new T.Vector2(p.x*side,p.y)
  })
}

function liner(parent,inside,shadow,lid=false,seating=null) {
  const z=lid?0:30
  const edge=rim(27.27,13.07)
  const shape=new T.Shape(edge)
  const wells=[]
  for(const s of [-1,1]) {
    const lip=pocket(s,lid)
    shape.holes.push(new T.Path(lip))
    if(lid) {
      // A low-slope fillet at the rim and a deeper, asymmetric clearance
      // for the crown. The printed side indicator follows this surface.
      const rings=[[0,1,1],[.09,.976,.985],[.39,.956,.97],[1.3,.933,.96],[3.5,.9,.95],
        [6.45,.828,.93],[8.84,.7,.915],[10.62,.525,.89],[11.52,.352,.875],[12.06,.185,.86],[12.18,.0001,.855]]
      const surface=loft(parent,inside,rings.map(([h,k,shade])=>[h,lip.map(p=>
        new T.Vector2(14.2*s+(p.x-14.2*s)*k,-.24+(p.y+.24)*k)),shade]).reverse())
      if(typeof document!=='undefined') {
        const label=paint(512,512,c=>{
          c.fillStyle='#ffffff'
          c.fillRect(0,0,512,512)
          c.strokeStyle='#c2c6c9'
          c.lineWidth=2
          c.beginPath()
          c.arc(256,209,29,0,turn)
          c.stroke()
          c.font='500 38px Arial'
          c.textAlign='center'
          c.fillStyle='#a5a9ae'
          c.fillText(s===1?'R':'L',256,222)
        })
        const geo=surface.geometry,p=geo.attributes.position,uv=[]
        for(let i=0;i<p.count;i++) uv.push(.5+(p.getX(i)-13*s)/28,.5-p.getY(i)/24)
        geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
        surface.material.map=label
      }
    } else {
      // Morph from the asymmetric dished seat to an offset cylindrical
      // bore. Its bottom coincides with the 6 mm physical contact surface.
      const bore=lip.map(p=>{
        const angle=Math.atan2(p.y,p.x-13*s)
        return new T.Vector2(s*17+5.45*cos(angle),5.45*sin(angle))
      })
      const rows=[[30,0,1],[29.94,.019,.96],[29.78,.031,.93],[29.49,.05,.875],
        [28.85,.078,.83],[27.9,.13,.79],[27.18,.188,.72],[26.49,.31,.71],
        [26,.48,.665],[25.72,.69,.59],[25.48,.852,.52],[25.19,.942,.448],
        [24.7,.986,.4],[24,1,.32],[20,1,.23],[12,1,.093],[6,1,.032]]
      wells.push(loft(parent,inside,rows.map(([h,f,shade])=>[h,lip.map((p,i)=>{
        const outer=T.MathUtils.smoothstep(Math.abs(p.x),9,18)
        return p.clone().lerp(bore[i],f+outer*.56*f*(1-f))
      }),shade])))
      disc(parent,shadow,s*17,0,5.95,5.5,.1)
      for(const y of [-1.9,1.9]) disc(parent,mat(0xc69c50,{metalness:.78}),s*17,y,6,1.52,.09)
    }
  }
  const face=mesh(parent,new T.ShapeGeometry(shape),inside.clone(),0,0,z)
  // Rotate only the normals and winding. The asymmetry of the left and
  // right pockets needs to line up with the exact edge of the inner panel.
  if(lid) {
    face.geometry.index.array.reverse()
    face.geometry.computeVertexNormals()
  } else {
    face.material.onBeforeCompile=shader=>{
      shader.uniforms.seating=seating
      shader.vertexShader='varying vec2 deck;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\ndeck=position.xy;')
      shader.fragmentShader='varying vec2 deck; uniform float seating;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>', `
          float nearPod=length((deck-vec2(11.,0.))*vec2(.91,1.08));
          float occlusion=seating*(1.-smoothstep(6.5,13.2,nearPod));
          float nearHinge=smoothstep(8.,13.2,deck.y)*(1.-smoothstep(10.,16.,abs(deck.x)));
          outgoingLight*=1.-.33*occlusion-.23*nearHinge;
          #include <opaque_fragment>`)
    }
  }
  return wells
}

function stand(c,rubber,steel){
  const aluminum=mat(0x74767b,{roughness:.48,metalness:.5})
  box(c,aluminum,[76,62,3.1],[0,0,1.93],1.28)
  box(c,rubber,[74.85,60.9,.95],[0,0,.49],.41)
  const shadow=paint(512,512,ctx=>{
    ctx.filter='blur(12px)'
    ctx.fillStyle='rgba(10,18,29,.72)'
    ctx.beginPath()
    ctx.roundRect(56,60,400,392,14)
    ctx.fill()
  })
  decal(c,100,83,shadow,0,0,.13)
  const contact=paint(512,320,ctx=>{
    ctx.filter='blur(14px)'
    ctx.fillStyle='rgba(12,14,18,.86)'
    ctx.beginPath()
    ctx.roundRect(36,42,440,236,108)
    ctx.fill()
  })
  decal(c,76,45,contact,0,0,3.53)
  for(const x of [-32.8,32.8]) for(const y of [-25.5,25.5]) {
    disc(c,rubber,x,y,3.5,1.87,.06)
    disc(c,steel,x,y,3.54,1.62,.095)
    mesh(c,new T.TorusGeometry(1.46,.115,8,48),steel,x,y,3.54)
    disc(c,rubber,x,y,3.6,.79,.055,6).rotation.y=x*y*.0004
  }
  housing(c,rubber,[
    [3.48,31.64,17.1],[3.67,32.1,17.7],[4.16,32.17,17.78],[6.02,31.7,17.52],
    [6.7,31.25,17.14],[6.9,30.85,16.76],[6.9,28.42,14.55],[6.57,27.8,14.29],
    [5.9,25.94,11.86],[5.3,24.3,10.36]
  ])
}

function hinge(c,steel,rubber) {
  // Coaxial knuckles with dark bushing gaps on either side of the pin.
  box(c,steel,[26.1,3.6,3.25],[0,14.71,30.41],.52)
  box(c,rubber,[25.94,.5,.32],[0,12.79,30.17],.12)
  for(const [x,w] of [[-10.23,5.18],[0,14.95],[10.23,5.18]]) {
    disc(c,steel,x,14.1,31.12,1.48,w).rotation.set(0,0,PI/2)
  }
  box(c,steel,[14.8,1.24,2.62],[0,12.92,29.55],.32)
}

export function chargingCase(item,fixture,scene) {
  const enamel=new T.MeshPhysicalMaterial({
    color:0xeeefef,roughness:.183,clearcoat:.75,clearcoatRoughness:.105
  })
  const lining=new T.MeshPhysicalMaterial({
    color:0xebedef,roughness:.245,clearcoat:.38,clearcoatRoughness:.165
  })
  const steel=mat(0xc4c6c8,{roughness:.24,metalness:.86})
  const rubber=mat(0x272a30,{roughness:.69,metalness:.06})
  const seam=mat(0x64666a,{roughness:.44,metalness:.09})
  const seating=earpiece(item,enamel,steel)

  // The goal is at the centre of the right earbud, 13 mm off the case axis.
  const c=group(fixture,-.013)
  c.scale.setScalar(.001)
  stand(c,rubber,steel)
  housing(c,enamel,[
    [3.56,20.2,7.6,.26],[4.4,23.1,9.3,.41],[5.24,24.49,10.47,.54],[6.71,26.24,12.11,.63],
    [8.44,27.38,13.17,.82],[10.65,28.19,14.04,.95],[13.84,28.75,14.67],[18.6,29.02,14.96],
    [23.9,29.04,15.03],[26.65,29.01,15.03],[27.17,29,15.02,1,.12],
    [27.64,29,15.02,.92,.58],[28.17,28.99,15.02,.9,.98],[28.77,28.97,15.01,.935,1.23],
    [29.46,28.93,14.94,.97,1.32],[29.78,28.8,14.81,1,1.28],[29.94,28.51,14.52,1,1.19],
    [29.96,28.29,14.34,1,1.1],[29.96,27.56,13.34,1,.16],[29.91,27.37,13.19]
  ])
  housing(c,seam,[[29.91,27.37,13.19],[29.93,27.22,13.02]])
  housing(c,lining,[[29.93,27.22,13.02],[30,27.27,13.07]])
  const wells=liner(c,lining,rubber,false,seating)
  hinge(c,steel,rubber)
  const pivot=group(c,0,15.38,30.05)
  pivot.rotation.x=-PI/2-.555
  const lid=group(pivot,0,-15.38)
  housing(lid,enamel,[
    [.11,27.39,13.21],[.06,27.54,13.41,1,.18],[.06,28.29,14.34,1,1.02],
    [.14,28.62,14.69,1,1.06],[.32,28.86,14.9,1,1],[.68,29,15,1,.82],
    [1.21,29,15,1,.44],[1.8,29,15,1,.05],[3.26,28.95,14.95],[5.42,28.71,14.8],
    [7.28,28.26,14.46],[9.14,27.48,13.83],[10.93,26.14,12.7],[12.53,23.7,11.02],
    [13.66,20.73,9.3],[14.45,16.53,7.24],[14.96,10.7,4.64],[15.2,.001,.001]
  ])
  housing(lid,seam,[[.059,27.24,13.03],[.11,27.39,13.21]])
  housing(lid,lining,[[0,27.27,13.07],[.059,27.24,13.03]])
  liner(lid,lining,rubber,true)
  const socket=mesh(c,new T.SphereGeometry(.762,40,20),seam,0,-15,21.7)
  socket.scale.y=.25
  const lamp=mesh(c,new T.SphereGeometry(.59,40,20),
    mat(0x48cb78,{emissive:0x28eb5f,emissiveIntensity:.8}),0,-15.15,21.7)
  lamp.scale.y=.24
  const occlusion=paint(512,256,ctx=>{
    ctx.filter='blur(21px)'
    ctx.fillStyle='rgba(7,15,28,.76)'
    ctx.beginPath()
    ctx.ellipse(327,128,73,55,0,0,turn)
    ctx.fill()
    ctx.fillRect(74,108,214,40)
  })
  const shadow=decal(scene,.056,.028,occlusion,0,0,.0001)
  shadow.userData.well=wells[1].material
  shadow.userData.seating=seating
  shadow.userData.led=lamp.material
  return shadow
}
