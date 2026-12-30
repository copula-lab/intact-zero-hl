// Narrow letter grip. Follow measured cube origin.
const {PI, sin, cos, atan2, asin, acos, hypot, min} = Math
const wrap = a => atan2(sin(a),cos(a))
function ik([X,Y,Z,A],x,y,z,yaw=0,h=false,reach=.214) {
  x-=X
  y-=Y
  const a=atan2(y,x)-asin(.0014165/hypot(x,y))
  const r=hypot(x,y)*cos(a-atan2(y,x))-reach*h
  const w=z-Z-.123+reach*(1-h), b=.285031, c=.251714
  const t=acos(min(1,(r*r+w*w-b*b-c*c)/(2*b*c)))
  const u=PI-.10095-atan2(w,r)-atan2(c*sin(t),b+c*cos(t))
  const v=t-PI+.27567
  const roll=wrap(a-yaw+(X<0 && A<0 ? PI : 0))
  return [wrap(a-A),u,v,0,PI/2*(1-h)-u-v+.08725,h?yaw:roll]
}
const P=[9,9,9,10,26,26], D=[.22,.28,.16,.03,.10,.045]
const F=[.0625,.0625,.0625,.125,.15,.15]
const dist=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])

export class Policy {
  constructor(task,b,g) {
    this.task=task[0]
    this.b=b
    this.g=g
    this.queue=[]
    this.n=0
    this.i=-1
    this.phase='ready'
    this.home=this.task=='m'?Array(2).fill(ik(b[0],-.432,0,.12)):
      this.task=='a'?[ik(b[0],-.245,-.12,.12),ik(b[1],.18,.225,.12)]:
      b.map((m,i)=>m[3]<0?ik(m,m[0]+(i ? .18 : -.18),.116,.134):
        ik(m,m[0]+.5*(1-2*i),0,.205,0,true,.219))
    this.q=this.home.slice()
    this.f=[.035,.035]
  }
  blocked(p,i) {
    return p.some((x,k)=>k!==i && dist(x,this.g[i])<.075)
  }
  plan(p,M) {
    const s=this
    const go=(phase,n,q,f=.035)=>s.queue.push([phase,n,q,f])
    if(s.task=='r') {
      s.arm=-1
      const pair=(t=0)=>s.b.map((b,i)=>ik(b,[-.016,.021][i]+p[0][0],p[0][1],.17,-t*i,true,.219))
      go('approach',280,pair())
      go('grasp',160,pair(),0)
      go('turn',600,pair(1.61),0)
      go('release',190,pair(1.61))
      const q=ik(s.b[0],-.10,0,.17,0,true,.219)
      go('retract',240,[q,[...q.slice(0,5),-1.61]])
      go('return',300,s.home)
      s.i=0
      return
    }
    let i=s.i+1
    if(s.task=='j') {
      const todo=s.g.map((_,k)=>k).filter(k=>dist(p[k],s.g[k])>.006 || M[k][0]<.998)
      const rank=k=>20*s.blocked(p,k)+10*(k===s.i && s.phase!=='recover')+p.filter(x=>dist(x,p[k])<.071).length
      i=todo.sort((a,b)=>rank(a)-rank(b))[0] ?? -1
    }
    if(i<0) return
    s.i=i
    s.src=p[i].slice()
    let [x,y,z]=s.src
    let a=atan2(M[i][3],M[i][0])
    const j=s.arm=+(x>0), b=s.b[j]
    const pen=s.task=='m', bud=s.task=='a'
    if(pen) {
      x+=.025*cos(a)
      y+=.025*sin(a)
    }
    z+=.005*pen+.007*bud
    const side=pen||bud
    let [X,Y,Z]=s.g[i], A=0, width=bud ? .0107 : .035
    if(s.task=='j') {
      const [u,v,t]=s.g[i].slice(3)
      x+=u*cos(a)-v*sin(a)
      y+=u*sin(a)+v*cos(a)
      X+=u
      Y+=v
      z+=.010
      Z+=.010
      A=(t%PI+PI)%PI
      if(j && A) A-=PI
      a+=A
      width=.007
    }
    const pick=dz=>ik(b,x,y,z+dz,a)
    const drop=dz=>ik(b,X,Y,Z+dz+.025*pen,A,side,.214+.005*pen+.0077*bud)
    s.above=pick(.084)
    if(s.task==='j'&&s.phase==='ready') go('approach',250,s.above.map((a,i)=>.7*s.home[j][i]+.3*a),width)
    go('approach',350,s.above,width)
    go('lower',185,pick(0),width)
    go('grasp',225,pick(0),0)
    go('lift',235,pick(pen ? .106 : .084),0)
    s.finish=p=>{
      if(s.task=='j' && s.blocked(p,i)) X+=.28*(2*j-1)-s.g[i][0]
      go('transfer',side?580:370,drop(side ? .134 : .084),0)
      if(bud) go('align',210,drop(.039),0)
      go('place',225,drop(.002),0)
      go('release',215,drop(.002),width)
      go('retract',200,drop(pen ? .15 : .084),width)
      go('return',310,s.home[j])
    }
  }
  step(q,v,p,M) {
    const s=this
    if(s.task=='j' && ['approach','lower','grasp'].includes(s.phase)
        && (dist(p[s.i],s.src)>.013 || (s.phase==='grasp'&&s.n===1&&q[s.arm*8+6]<.002))) {
      s.queue=[['recover',350,s.home[s.arm],.035]]
      if(s.phase!='approach') s.queue.unshift(['recover',200,s.above,.035])
      s.n=0
    }
    if(!s.queue.length && s.phase=='lift') s.finish(p)
    if(!s.queue.length && (s.i+1<s.g.length || s.task=='j')) s.plan(p,M)
    const old=s.q.slice()
    if(s.queue.length) {
      const [phase,n,d,f]=s.queue[0]
      if(!s.n) {
        s.start=old
        s.n=n
      }
      s.phase=phase
      const r=--s.n/n
      for(let j=0;j<2;j++) if(s.arm<0 || s.arm==j) {
        const target=s.arm<0?d[j]:d
        s.q[j]=target.map((a,k)=>a+(s.start[j][k]-a)*r*r*(3-2*r))
        s.f[j]=f
      }
      if(!s.n) s.queue.shift()
    } else s.phase='done'
    const ctrl=[]
    for(let j=0;j<2;j++) {
      s.q[j].forEach((a,k)=>{
        const u=(a-old[j][k])*500
        ctrl.push(a+P[k]*(a-q[8*j+k])+D[k]*(u-v[8*j+k])+F[k]*u)
      })
      ctrl.push(s.f[j])
    }
    return ctrl
  }
}
