import * as T from 'three'
import {mat,mesh,box,paint,decal,contactShadow,letterGeometry} from './shapes.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'

import alphabet from './letters.json'
import regular from './outlines.json'
import light from './outlines-light.json'
import bold from './outlines-bold.json'
import {addStickers,TableCamera} from './camera.js'
import {studioMap} from './studio.js'
import {chargingCase} from './airpods.js'

const V=T.Vector3, PI=Math.PI
const metals=[0xe9eff5,0xffffff,0x939fae,0x1b212a,0x303743,0xffffff,0x2359ee,0x0d1523,0x859ecf]
const ink=0x202c40
const blue=0x376bf1

function tube(g,color,r,length,pos,axis='z',open=false) {
  const m=mesh(g,new T.CylinderGeometry(r,r,length,48,1,open),color,...pos)
  if(axis==='z') m.rotation.x=PI/2
  if(axis==='x') m.rotation.z=PI/2
  return m
}
// Link coordinates come directly from the official visual geoms (tools/export.py).
async function readPiper() {
  const response=await fetch('./piper.bin.gz')
  if(!response.ok) throw Error('Could not load Piper meshes')
  const bytes=await response.arrayBuffer()
  const raw=new Uint8Array(bytes)[0]===31
    ?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    :bytes
  const parts=[]
  for(let offset=0;offset<raw.byteLength;) {
    const [link,id,n,k]=new Uint32Array(raw.slice(offset,offset+16))
    offset+=16
    const xyz=new Int16Array(raw,offset,n*3)
    const geom=new T.BufferGeometry()
    geom.setAttribute('position',new T.BufferAttribute(Float32Array.from(xyz,v=>v*1e-5),3))
    offset+=n*6
    geom.setIndex(new T.BufferAttribute(new Uint16Array(raw,offset,k),1))
    offset+=k*2
    geom.computeVertexNormals()
    const metal=mat(metals[id],{roughness:.39,metalness:.27})
    parts.push({link,geom,metal})
  }
  return parts
}

// The outlines and the individual collision bars come from sim/letters.py.
function letters(g,sim,nodes) {
  const shadows=[]
  const outlines={regular,light,bold}[sim.settings?.font]||regular
  for(let i=0;i<sim.word.length;i++) {
    const char=sim.word[i],color=alphabet.colors[i], [x,y]=sim.goals[i]
    const loops=outlines[char],geometry=letterGeometry(loops)
    // Fine moulding lines on the face, no opaque geometry spanning counters.
    const plastic=paint(512,512,(c,w,h)=>{
      c.fillStyle=color
      c.fillRect(0,0,w,h)
      c.rotate(.53)
      c.fillStyle='rgba(255,255,255,.046)'
      for(let j=-w;j<w;j+=2) c.fillRect(0,j,2*w,.52)
    })
    const letter=mesh(nodes[19+i],geometry,mat(0xffffff,{map:plastic,roughness:.53,metalness:0,envMapIntensity:.35}))
    letter.userData.index=i
    function trace(ctx) {
      ctx.translate(256,256)
      ctx.scale(5,-5)
      ctx.beginPath()
      for(const path of loops) {
        ctx.moveTo(...path[0])
        for(const pt of path.slice(1)) ctx.lineTo(...pt)
        ctx.closePath()
      }
    }
    const guide=paint(512,512,ctx=>{
      trace(ctx)
      ctx.fillStyle=color+'16'
      ctx.fill('evenodd')
      ctx.lineWidth=.85
      ctx.strokeStyle=color+'8a'
      ctx.stroke()
    })
    const shade=paint(512,512,ctx=>{
      trace(ctx)
      ctx.filter='blur(12px)'
      ctx.fillStyle='#211c19'
      ctx.fill('evenodd')
    })
    const shadow=decal(g,.1024,.1024,shade,x,y,.00012)
    shadow.userData.guide=decal(g,.1024,.1024,guide,x,y,.00018)
    shadows.push(shadow)
  }
  return shadows
}
function marker(parent,color) {
  // Wrap the print around the barrel so it turns with the physical marker.
  const label=paint(512,896,(c,w,h)=>{
    c.fillStyle='#f8f7ef'
    c.fillRect(0,0,w,h)
    for(const u of [64,320]) {
      c.save()
      c.translate(u,h-34)
      c.rotate(-Math.PI/2)
      c.fillStyle='#252529'
      c.font='800 61px Inter, sans-serif'
      c.fillText('WHITEBOARD',0,1)
      c.font='600 25px Inter, sans-serif'
      c.fillText('LOW ODOR    •    DRY ERASE',4,41)
      c.fillStyle=color
      c.fillRect(469,-52,161,96)
      c.fillStyle='#fafafa'
      c.font='700 36px Inter, sans-serif'
      c.fillText('2 mm',493,8)
      c.restore()
    }
    for(const u of [192,448]){
      c.fillStyle='#36363a'
      for(let i=0;i<165;i+=5) c.fillRect(u-35,645+i,70,i%4===0?4:2)
      for(let i=0;i<5;i++) c.fillRect(u-36+i*16,267,5,320+i%2*37)
    }
  })
  const plastic=mat(color,{roughness:.37,metalness:.015})
  const barrel=tube(parent,mat(0xffffff,{map:label,roughness:.49,metalness:0}),.0085,.084,[-.014,0,0],'x')
  barrel.rotation.z=-PI/2
  tube(parent,plastic,.0086,.005,[-.0585,0,0],'x')
  tube(parent,plastic,.00675,.001,[-.0615,0,0],'x')
  tube(parent,0x353639,.0086,.00055,[-.0558,0,0],'x')
  tube(parent,0xf6f5ee,.0087,.004,[.027,0,0],'x')
  tube(parent,plastic,.00896,.029,[.043,0,0],'x')
  tube(parent,plastic,.00915,.0012,[.0291,0,0],'x')
  tube(parent,plastic,.00855,.002,[.0585,0,0],'x')
  tube(parent,plastic,.0074,.0015,[.06025,0,0],'x')
  box(parent,plastic,[.034,.0052,.002],[.039,0,-.008],.0009)
  box(parent,0xf3f2eb,[.066,.006,.0016],[-.012,0,-.0082],.00065)
}

function cup(parent) {
  // A single glazed cup with a rolled lip, a recessed foot and a shaded interior.
  const profile=[[0,0],[34,0],[35,1],[35,2],[36.8,2.4],[37.6,3.8],[38,6],
    [38,64],[37.73,65],[37,65.73],[36,66],[35,65.73],[34.27,65],[34,64],
    [34,8],[33.5,6],[32,4.5],[30,4],[0,4]]
  const geometry=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r/1000,h/1000)),112)
  const colors=[]
  for(let i=0;i<geometry.attributes.position.count;i++) {
    const j=i%profile.length
    const light=j<2?.55:j<7?.89:j<12?1:.27+profile[j][1]*.0105
    colors.push(...new T.Color(0x9cbc9e).multiplyScalar(light).toArray())
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const mug=mesh(parent,geometry,mat(0xffffff,{vertexColors:true,roughness:.34,metalness:0}))
  mug.rotation.x=PI/2
  contactShadow(parent,0,0,.123,.123)
}

function cube(scene,base,face) {
  box(scene,ink,[.034,.056,.14],[-.01,0,.07])
  box(scene,0x43506a,[.078,.09,.009],[-.01,0,.004])
  box(scene,blue,[.035,.057,.003],[-.01,0,.12])
  // The six colors are fixed in the two bodies' own coordinate frames.
  // Three's box groups follow +X, -X, +Y, -Y, +Z, -Z.
  const palette=[0x1558d7,0x40b848,0xe52338,0xff6911,0xffdb14,0xffffff]
  for(let i=0;i<3;i++) for(let j=0;j<3;j++) for(let k=0;k<3;k++){
    const parent=i===2?face:base
    const v=[i===2?0:(i-1)*.02,(j-1)*.02,(k-1)*.02]
    const resin=mat(0xffffff,{vertexColors:true,metalness:0,roughness:.42})
    const part=box(parent,resin,[.0196,.0196,.0196],v,.00185)
    const geom=part.geometry, colors=new Float32Array(geom.attributes.position.count*3)
    for(const {start,count,materialIndex:f} of geom.groups) {
      const outer=[i,j,k][f>>1]===(f%2?0:2)
      const tint=new T.Color(outer?palette[f]:0x242526)
      for(let q=start;q<start+count;q++) tint.toArray(colors,3*q)
    }
    geom.setAttribute('color',new T.BufferAttribute(colors,3))
  }
}
function table(g,sim,dark) {
  const grid=paint(2048,1182,(ctx,w,h)=>{
    const fabric=sim.task[0]==='a'
    const palette=fabric?['#19427a','#2a578e','#183a6e']:
      sim.blocks?['#bcb7b0','#d7d2ca','#b8b2ae']:
      dark?['#485766','#596777','#414e60']:['#c8c6c1','#d4d1cb','#bdbbb9']
    const grad=ctx.createLinearGradient(0,0,w*.9,h)
    for(const [i,t] of [0,.58,1].entries()) grad.addColorStop(t,palette[i])
    ctx.fillStyle=grad
    ctx.fillRect(0,0,w,h)
    const grain=ctx.getImageData(0,0,w,h)
    let seed=2178
    for(let i=0;i<grain.data.length;i+=4) {
      seed=1664525*seed+1013904223>>>0
      const n=((seed>>>16)/65536-.5)*(fabric?10:4)
      for(let j=0;j<3;j++) grain.data[i+j]+=n
    }
    ctx.putImageData(grain,0,0)
  })
  const surface=mat(0xffffff,{map:grid,roughness:.88})
  if(sim.task[0]==='a') {
    // At macro distance the mat shows a fine, lightly textured grain.
    const texture=paint(512,512,(ctx,w,h)=>{
      let seed=1808
      const pixels=ctx.createImageData(w,h)
      for(let y=0;y<h;y++) for(let x=0;x<w;x++){
        seed=1664525*seed+1013904223>>>0
        const n=(seed>>>24)*.46+56+22*Math.sin(PI*x*.5)*Math.cos(PI*y*.5)
        const i=(y*w+x)*4
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=n
        pixels.data[i+3]=255
      }
      ctx.putImageData(pixels,0,0)
    })
    texture.colorSpace=T.NoColorSpace
    texture.wrapS=texture.wrapT=T.RepeatWrapping
    texture.repeat.set(28,16)
    surface.bumpMap=texture
    surface.bumpScale=.000036
  }
  mesh(g,new T.PlaneGeometry(1.56,.90),surface).castShadow=false
  box(g,dark?0x34425c:0xb8c3d4,[1.561,.901,.039],[0,0,-.020],.008)
  box(g,ink,[1.55,.89,.02],[0,0,-.043],.007)
  for(const [x,y,h] of sim.base) {
    contactShadow(g,x,y,.23,.23)
    tube(g,ink,.071,.009,[x,y,.0045])
    tube(g,0x8795ab,.063,.008,[x,y,.009])
    if(h) {
      tube(g,0x344156,.055,h-.009,[x,y,(h+.008)/2])
      tube(g,0x242c38,.060,.012,[x,y,h-.006])
      tube(g,mat(0x497cf9,{emissive:0x113dc8}),.0555,.004,[x,y,h-.02])
      tube(g,0x79849b,.058,.005,[x,y,.016])
    }
    for(let i=0;i<8;i++){
      const a=i*PI/4
      tube(g,ink,.0026,.002,[x+.06*Math.cos(a),y+.06*Math.sin(a),.013])
    }
  }
}

function disposeGroup(group) {
  group.traverse(o=>{
    if(o.isMesh){
      o.geometry.dispose()
      o.material.map?.dispose()
      o.material.bumpMap?.dispose()
      o.material.dispose()
    }
  })
  group.removeFromParent()
}

export class View {
  constructor(canvas,onOrbit) {
    this.canvas=canvas
    const renderer=this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio))
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.VSMShadowMap
    const scene=this.scene=new T.Scene()
    const camera=this.camera=new T.PerspectiveCamera(31,1,.005,12)
    camera.up.set(0,0,1)
    const controls=this.controls=new OrbitControls(camera,canvas)
    controls.maxPolarAngle=PI*.49
    controls.minDistance=.10
    controls.maxDistance=3.3
    controls.enableDamping=true
    controls.dampingFactor=.15
    controls.addEventListener('change',()=>this.dirty=true)
    controls.addEventListener('start',()=>{this.preset=null;onOrbit()})
    const pmrem=new T.PMREMGenerator(renderer)
    const studio=new RoomEnvironment()
    scene.environment=this.standardMap=pmrem.fromScene(studio,.04).texture
    scene.environmentIntensity=.48
    studio.dispose()
    pmrem.dispose()
    const key=this.key=new T.DirectionalLight(0xfffaf4,1.73)
    key.position.set(-.75,-.55,1.8)
    key.castShadow=true
    key.shadow.mapSize.set(2048,2048)
    Object.assign(key.shadow.camera,{near:.05,far:4,left:-.925,right:.925,bottom:-.8,top:.8})
    key.shadow.radius=6
    key.shadow.blurSamples=8
    key.shadow.normalBias=.0007
    key.shadow.bias=-.00015
    const rim=this.rim=new T.DirectionalLight(0xcddfff,.62)
    rim.position.set(1,2,1.5)
    this.sky=new T.HemisphereLight(0xfafcff,0xe3edff,.47)
    scene.add(key,rim,this.sky)
    this.nodes=Array.from({length:25},()=>{
      const g=new T.Group()
      scene.add(g)
      return g
    })
    this.fingers=[]
    this.ready=readPiper().then(parts=>{
      for(const {link,geom,metal} of parts) {
        for(const i of [link,link+9]) {
          const part=mesh(this.nodes[i],geom,metal)
          if(link>=8) this.fingers.push({part,link})
        }
      }
    })
    new ResizeObserver(()=>{
      const w=canvas.clientWidth,h=canvas.clientHeight
      this.dirty=true
      renderer.setSize(w,h,false)
      camera.aspect=w/h
      camera.updateProjectionMatrix()
      if(this.sim&&this.preset) this.frame(this.preset)
    }).observe(canvas)
    this.dragControls()
  }
  bind(sim,dark) {
    this.sim=sim
    this.controls.enabled=true
    if(this.props) disposeGroup(this.props)
    const g=this.props=new T.Group()
    this.scene.add(g)
    this.nodes.slice(19).forEach(n=>{
      while(n.children.length) disposeGroup(n.children[0])
    })
    this.dark(dark)
    const [a,b]=this.nodes.slice(19)
    const bud=sim.task[0]==='a', fine=bud||sim.blocks
    const light=this.key, size=bud ? .38:sim.blocks ? .58:sim.task[0]==='m' ? .61:.36
    Object.assign(light.shadow.camera,{left:-size,right:size,bottom:-size,top:size})
    light.shadow.camera.updateProjectionMatrix()
    if(bud && !this.productMap) this.productMap=studioMap(this.renderer)
    this.scene.environment=bud?this.productMap:this.standardMap
    this.rim.intensity=bud ? .42 : .62
    this.sky.intensity=bud ? .23 : .47
    this.renderer.toneMapping=sim.blocks ? T.NoToneMapping : T.NeutralToneMapping
    this.renderer.toneMappingExposure=bud ? 1.01 : 1
    this.scene.environmentIntensity=bud ? .71 : .48
    light.intensity=bud?1.47:sim.blocks?1.46:1.73
    light.position.set(...(fine?[-.82,-.15,1.95]:[-.75,-.55,1.8]))
    if(bud) light.position.set(-1.21,-.85,1.68)
    light.shadow.normalBias=bud ? .00017:.00045
    light.shadow.bias=bud?-.0001:-.00012
    light.shadow.radius=bud?4:6
    for(const {part,link} of this.fingers) {
      if(part.userData.pad) { disposeGroup(part.userData.pad); delete part.userData.pad }
      part.position.set(0,0,0)
      part.scale.setScalar(1)
      if(!fine) continue
      // Precision fingers end at the live pad tip, with the gripping face at z=0.
      const sign=link===8?-1:1, span=bud ? .009:.013
      part.scale.set(span/.026,.93,bud ? .53 : .8)
      part.position.set(0,sign*.00463,bud ? -.00075 : -.001)
      const shoe=part.userData.pad=new T.Group()
      part.parent.add(shoe)
      const depth=bud ? .0035 : .005
      box(shoe,0x191a1c,[span,.023,depth],[0,sign*.0115,-depth/2],.0005)
      for(const y of [.006,.017]) {
        tube(shoe,0x5d6167,.00155,.00045,[0,sign*y,-depth])
        tube(shoe,0x1d2125,.0008,.00048,[0,sign*y,-depth-.0001])
      }
    }
    this.budShadow=null
    this.shadows=[]
    if(sim.blocks) this.shadows=letters(g,sim,this.nodes)
    else if(sim.task[0]==='m') {
      marker(a,'#193d9a')
      marker(b,'#cd221e')
      cup(this.nodes[21])
    }
    else if(bud) this.budShadow=chargingCase(a,b,g)
    else cube(g,a,b)
    for(const node of this.nodes.slice(19))node.scale.setScalar(1)
    if(sim.rgb){
      addStickers(this.nodes,sim.task,sim.word)
      this.sensor??=new TableCamera(this)
      sim.readFrame=()=>this.sensor.capture(sim.task)
    }
    for(let i=0;i<sim.goals.length+(sim.task[0]==='r'?1:0);i++)this.nodes[19+i].scale.setScalar(sim.scale||1)
    this.frame(this.preset||'front')
  }
  dark(dark) {
    this.dirty=true
    if(this.deck) disposeGroup(this.deck)
    this.deck=new T.Group()
    this.scene.add(this.deck)
    table(this.deck,this.sim,dark)
  }
  frame(preset) {
    this.preset=preset
    const aspect=this.camera.aspect
    const key=this.sim.task[0]
    if(preset==='close' && key==='m') {
      this.followMarkers()
      return
    }
    if(preset==='close' && key==='a') {
      this.follow()
      return
    }
    const [target,offset,width]={
      front:{
        j:[[0,.01,.208],[.077,-1.03,1.085],.94],
        r:[[0,0,.184],[.36,-1.15,.54],1.52],
        m:[[0,.01,.182],[.21,-1.21,.89],1.58],
        a:[[0,.012,.16],[.27,-1.14,.77],1.09]
      },
      top:{
        j:[[0,.048,0],[0,-.001,1.52],1.07],
        r:[[0,0,.18],[0,-.001,1.48],1.6],
        m:[[0,0,0],[0,-.001,1.55],1.5],
        a:[[-.05,.02,0],[0,-.001,1.30],.96]
      },
      close:{
        j:[[0,-.053,.032],[.038,-.34,.545],.107*this.sim.word.length+.058],
        r:[[0,0,.166],[.17,-.28,.13],.22],
      }
    }[preset][key]
    const v=new V(...offset)
    v.setLength(Math.max(v.length(),width/(aspect*.55)))
    if(preset==='front' && key!=='r') {
      target[2]+=.01
      if(aspect<1.46) v.multiplyScalar(1.055)
      if(this.canvas.clientHeight<390) v.multiplyScalar(1.045)
    }
    this.controls.target.set(...target)
    this.camera.position.copy(this.controls.target).add(v)
    this.controls.update()
  }
  followMarkers() {
    // Frame both pickups, then follow the red marker into the shared cup.
    const [x,,z]=this.sim.p[1]
    const f=1-T.MathUtils.smoothstep(x,.029,.254)
    const high=T.MathUtils.smoothstep(z,.068,.201)
    const target=this.controls.target
    target.set(.085*f*(1-f),-.038*(1-f),.064+.026*(1-f)+.045*f*high)
    const delta=new V(.12,-.75,.65-.31*f)
    const width=.851-.58*f+.08*f*high
    delta.setLength(Math.max(1.05-.65*f+.26*f*high,width/(.55*this.camera.aspect)))
    this.camera.position.copy(target).add(delta)
  }
  follow() {
    // Follow the measured position during pick and pitch. Blend into a
    // fixed view of both wells as the stem enters, even after release.
    const [x,y,z]=this.sim.p[0], [u,v,w]=this.sim.goals[0]
    const f=T.MathUtils.smoothstep(x,-.11,u)
    const high=T.MathUtils.smoothstep(z,.02,.14)
    const dock=f*(1-high)
    const t=this.controls.target
    const yaw=this.sim.goals[0][3]
    t.set(x+(u-x)*dock-.008-.005*f,y+(v-y)*dock-.013*f*Math.sin(yaw),z+(w-z)*dock+.002-.010*f)
    const delta=new V(.035-.081*f,-.152,.106)
    delta.applyAxisAngle(new V(0,0,1),yaw*f)
    const scale=1+.64*high
    delta.setLength(Math.max(.144+.078*f,(.105+.021*f)/(.55*this.camera.aspect))*scale)
    this.camera.position.copy(t).add(delta)
  }
  draw() {
    if(this.preset==='close' && this.sim.task[0]==='m') this.followMarkers()
    if(this.budShadow){
      const [x,y,z]=this.sim.p[0],s=this.budShadow
      s.rotation.z=Math.atan2(this.sim.M[0][3],this.sim.M[0][0])
      s.position.set(x-.008*this.sim.M[0][0],y-.008*this.sim.M[0][3],.0001)
      s.material.opacity=T.MathUtils.clamp(1-(z-.008)*80,0,1)
      const [u,v,w]=this.sim.goals[0]
      const clear=T.MathUtils.smoothstep(Math.hypot(x-u,y-v,z-w),.001,.018)
      s.userData.well.color.setHex(0xebedef).multiplyScalar(.46+.54*clear)
      s.userData.seating.value=1-clear
      const on=this.sim.seated&&!this.sim.status.some(Boolean)
      s.userData.led.color.setHex(on?0x48cb78:0x555859)
      s.userData.led.emissiveIntensity=on ? .8:0
      if(this.preset==='close') this.follow()
    }
    this.controls.update()
    if(!this.dirty && this.lastStep===this.sim.count) return
    this.lastStep=this.sim.count
    this.dirty=false
    this.sync()
    this.shadows.forEach((s,i)=>{
      const [x,y,z]=this.sim.p[i]
      s.rotation.z=Math.atan2(this.sim.M[i][3],this.sim.M[i][0])
      s.position.set(x+.0005,y+.0004,.0002)
      s.material.opacity=Math.max(0,1-(z-.005)/.023)*.59
      const guide=s.userData.guide
      guide.visible=Math.hypot(x-guide.position.x,y-guide.position.y,z-.005)>.006
    })
    this.renderer.render(this.scene,this.camera)
  }
  sync() {
    const d=this.sim.data, p=d.xpos, q=d.xquat
    for(let i=1;i<this.sim.model.nbody;i++){
      const node=this.nodes[i]
      node.position.fromArray(p,3*i)
      node.quaternion.set(q[4*i+1],q[4*i+2],q[4*i+3],q[4*i])
    }
  }
  dragControls() {
    const ray=new T.Raycaster(), plane=new T.Plane(new V(0,0,1),-.005), pt=new V()
    const c=this.canvas
    function pointing(e,camera) {
      const r=c.getBoundingClientRect()
      ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},camera)
    }
    const hit=()=>{
      const direct=ray.intersectObjects(this.nodes.slice(19,19+this.sim.word.length),true)
        .find(h=>h.object.userData.index!==undefined)
      if(direct) return direct.object.userData.index
      if(!ray.ray.intersectPlane(plane,pt)) return
      // A pointer inside the counter of O, P, etc. can still drag the part.
      const index=this.sim.p.findIndex(([x,y,z])=>z<.012 && Math.hypot(pt.x-x,pt.y-y)<.028)
      if(index!==-1) return index
    }
    c.addEventListener('pointerdown',e=>{
      if(!this.sim?.blocks||e.button!==0) return
      pointing(e,this.camera)
      const i=hit()
      if(i===undefined) return
      const [x,y]=this.sim.p[i]
      ray.ray.intersectPlane(plane,pt)
      this.sim.drag={i,x,y,dx:x-pt.x,dy:y-pt.y}
      c.setPointerCapture(e.pointerId)
      c.style.cursor='grabbing'
      this.controls.enabled=false
      e.stopImmediatePropagation()
    },true)
    c.addEventListener('pointermove',e=>{
      if(!this.sim?.blocks) return
      pointing(e,this.camera)
      const drag=this.sim.drag
      if(!drag) c.style.cursor=hit()!==undefined?'grab':''
      else if(ray.ray.intersectPlane(plane,pt)) {
        drag.x=pt.x+drag.dx
        drag.y=pt.y+drag.dy
      }
    })
    const end=()=>{
      if(this.sim?.drag) this.sim.drag=null
      this.controls.enabled=true
      c.style.cursor=''
    }
    for(const ev of ['pointerup','pointercancel','lostpointercapture']) c.addEventListener(ev,end)
  }
}
