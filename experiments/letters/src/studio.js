import * as T from 'three'

// Rectangular softboxes make long, uninterrupted reflections across the
// moulded plastic. The blue bounce card represents the bench below it.
export function studioMap(renderer) {
  const room=new T.Scene()
  room.background=new T.Color(.135,.145,.16)
  function card(x,y,z,w,h,energy,tint=0xffffff) {
    const color=new T.Color(tint).multiplyScalar(energy)
    const plane=new T.Mesh(new T.PlaneGeometry(w,h),
      new T.MeshBasicMaterial({color,toneMapped:false,side:T.DoubleSide}))
    plane.position.set(x,y,z)
    plane.up.set(0,0,1)
    plane.lookAt(0,0,0)
    room.add(plane)
  }
  card(0,0,-4,18,18,.64,0x5388c2)
  card(-3,-2,4.1,3.8,2.1,6.8,0xfffcf6)
  card(-4,-.9,.45,1.1,5,4.8)
  card(-3,-1.35,-1.05,.27,2.8,6.5)
  card(.6,-3.6,.38,2.78,.52,3.2)
  card(2.6,-1.55,-.5,.7,3.2,7.2)
  card(3.2,1.8,1.1,1.4,4.8,4.3,0xe6f1ff)
  card(0,3.5,2.95,6.2,1.7,5.4)
  card(.2,2.7,.4,4.6,.36,9.5)
  const pmrem=new T.PMREMGenerator(renderer)
  const map=pmrem.fromScene(room,0,.1,18).texture
  for(const light of room.children) {
    light.geometry.dispose()
    light.material.dispose()
  }
  pmrem.dispose()
  return map
}
