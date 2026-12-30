// Additional tabletop motion for the unscored demonstration.
const {PI,cos,sin,atan2,asin,acos,hypot,min}=Math
const wrap=a=>atan2(sin(a),cos(a))
// Wrist IK for a side grasp with downward pitch. The contact point is
// 7 mm behind the distal edge of the 58 mm finger pad.
export function wrist([X,Y,Z,A],x,y,z,pitch,roll){
  x-=X;y-=Y
  const a=atan2(y,x)-asin(.0014165/hypot(x,y))
  const r=hypot(x,y)*cos(a-atan2(y,x))-.219*cos(pitch)
  const w=z-Z-.123+.219*sin(pitch)
  const b=.285031,c=.251714
  const t=acos(min(1,(r*r+w*w-b*b-c*c)/(2*b*c)))
  const u=PI-.10095-atan2(w,r)-atan2(c*sin(t),b+c*cos(t))
  const v=t-PI+.27567
  return [wrap(a-A),u,v,0,pitch-u-v+.08725,roll]
}
// Receives only the estimated centre and robot mount calibration. Pitch the
// grippers down near the table, then level them for the airborne face turn.
function plan([x,y]){
  const low=.03,high=.12,down=.0282,pitch=.15,turn=-1.583
  const q=(z,a,roll=0,back=0)=>this.b.map((base,i)=>wrist(base,x+(i ? .0245+back : -.016),y,z,a,i?roll:0))
  const go=(phase,n,target,f=.035)=>this.queue.push([phase,n,target,f])
  this.i=0
  this.arm=-1
  go('approach',290,q(.085,pitch))
  go('lower',225,q(low,pitch))
  go('grasp',195,q(low,pitch),0)
  go('lift',385,q(high,0),0)
  go('turn',695,q(high,0,turn),0)
  // A quarter turn leaves one finger under the cube. Maintain the left
  // grasp, withdraw the right fingers, then return to a lateral grip.
  go('open right',135,q(high,0,turn),0)
  go('clear',165,q(high,0,turn,.042),0)
  go('unwind',265,q(high,0,0,.042),0)
  go('reach',175,q(high,0,0),0)
  go('regrip',135,q(high,0,0),0)
  go('place',405,q(down,pitch),0)
  go('release',185,q(down,pitch))
  go('retract',245,q(.112,pitch))
  go('return',340,this.home)
}

const rightOpen=new Set(['open right','clear','unwind','reach'])
export function sideGrasp(policy){
  const step=policy.step.bind(policy)
  policy.plan=p=>plan.call(policy,p[0])
  policy.step=(...args)=>{
    const action=step(...args)
    if(rightOpen.has(policy.phase))action[13]=policy.f[1]=.035
    return action
  }
}
