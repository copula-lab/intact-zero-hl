"""Joint targets only. q, v, p and M are read-only observations at 500 Hz."""
from math import acos, asin, atan2, cos, hypot, pi, sin

import numpy as np


def ik(base,x,y,z,yaw=0,h=False,reach=.214):
    # Two-link triangle after tool and lateral offsets.
    X,Y,Z,A=base
    x-=X
    y-=Y
    a=atan2(y,x)-asin(.0014165/hypot(x,y))
    r=hypot(x,y)*cos(a-atan2(y,x))-reach*h
    w=z-Z-.123+reach*(1-h)
    b=.285031
    c=.251714
    t=acos(min(1,(r*r+w*w-b*b-c*c)/(2*b*c)))
    u=pi-.10095-atan2(w,r)-atan2(c*sin(t),b+c*cos(t))
    v=t-pi+.27567
    roll=a-yaw
    if X<0 and A<0: roll+=pi
    roll=(roll+pi)%(2*pi)-pi
    return [(a-A+pi)%(2*pi)-pi,u,v,0,pi/2*(1-h)-u-v+.08725,yaw if h else roll]

P=np.array([9,9,9,10,26,26])
D=np.array([.22,.28,.16,.03,.10,.045])
class Policy:
    def blocked(s,p,i):
        return any(k!=i and np.linalg.norm(x-s.g[i][:3])<.075 for k,x in enumerate(p))

    def __init__(s,task,b,g):
        s.task=task[0]
        s.g=g
        s.b=b
        s.queue=[]
        s.n=0
        s.phase='ready'
        s.i=-1
        s.q=np.array([ik(m,m[0]+(-.18 if i==0 else .18),-.052,.134) if m[3]<0 else
          ik(m,m[0]+.5*(1-2*i),0,.205,0,True,.219) for i,m in enumerate(b)])
        if s.task=='a':
            s.q=np.array([ik(b[0],-.15,-.09,.12),ik(b[1],.18,.225,.12)])
        if s.task=='m':s.q[:]=ik(b[0],-.31,0,.12)
        s.home=s.q.copy()
        s.f=np.full(2,.035)

    def plan(s,p,M):
        def go(phase,n,q,f=.035):
            s.queue.append((phase,n,np.array(q),f))
        if s.task=='r':
            s.arm=slice(None)
            def pair(t=0):
                return [ik(s.b[i],[-.016,.021][i],0,.17,-t*i,True,.219) for i in range(2)]
            go('approach',280,pair())
            go('grasp',160,pair(),0)
            go('turn',600,pair(1.61),0)
            go('release',190,pair(1.61))
            q=s.home.copy()
            q[:,1:5]=np.array(ik(s.b[0],-.10,0,.17,0,True,.219)[1:5])
            q[1,5]=-1.61
            go('retract',240,q)
            go('return',300,s.home)
            s.i=0
            return
        i=s.i
        if s.task=='j':
            todo=[k for k,g in enumerate(s.g)
                  if np.linalg.norm(p[k]-g[:3])>.006 or M[k,0]<.998]
            def rank(k):
                return s.blocked(p,k),k==s.i and s.phase!='recover',sum(np.linalg.norm(x-p[k])<.071 for x in p)
            i=min(todo,key=rank,default=-1)
        else: i+=1
        if i<0: return
        s.i=i
        x,y,z=s.src=p[i].copy()
        a=atan2(M[i,3],M[i,0])
        j=s.arm=int(x>0)
        b=s.b[j]
        pen=s.task=='m'
        bud=s.task=='a'
        if pen:
            x+=.025*cos(a)
            y+=.025*sin(a)
        z+=.005*pen+.007*bud
        side=pen or bud
        X,Y,Z,*A=s.g[i]
        width=.0107 if bud else .035
        if bud:A=[]
        if s.task=='j':
            # Pinch at the centre of a rotated stroke.
            u,v,t=A
            x+=u*cos(a)-v*sin(a)
            y+=u*sin(a)+v*cos(a)
            X+=u
            Y+=v
            z+=.010
            Z+=.010
            t%=pi
            if j and t:t-=pi
            a+=t
            A=[t]
            width=.011
        pick=lambda dz:ik(b,x,y,z+dz,a)
        drop=lambda dz:ik(b,X,Y,Z+dz+.025*pen,*A,h=side,reach=.214+.005*pen+.0077*bud)
        s.above=np.array(pick(.084))
        go('approach',350,s.above,width)
        go('lower',185,pick(0),width)
        go('grasp',225,pick(0),0)
        go('lift',235,pick(.106 if pen else .084),0)
        def finish(p):
            nonlocal X
            if s.task=='j' and s.blocked(p,i):
                X+=.28*(2*j-1)-s.g[i][0]
            go('transfer',580 if side else 370,drop(.134 if side else .084),0)
            if bud:go('align',210,drop(.039),0)
            go('place',225,drop(.002),0)
            go('release',215,drop(.002),width)
            go('retract',200,drop(.15 if pen else .084),width)
            go('return',310,s.home[j])
        s.finish=finish

    def step(s,q,v,p,M):
        if s.phase in ('approach','lower','grasp') and s.task=='j' and np.linalg.norm(p[s.i]-s.src)>.013:
            s.queue=[('recover',350,s.home[s.arm],.035)]
            if s.phase!='approach':
                s.queue.insert(0,('recover',200,s.above,.035))
            s.n=0
        if not s.queue and s.phase=='lift':
            s.finish(p)
        if not s.queue and (s.i+1<len(s.g) or s.task=='j'):
            s.plan(p,M)
        old=s.q.copy()
        if s.queue:
            phase,n,d,f=s.queue[0]
            if not s.n:
                s.start=s.q[s.arm].copy()
                s.n=n
            s.phase=phase
            s.n-=1
            r=s.n/n
            s.q[s.arm]=d+(s.start-d)*r*r*(3-2*r)
            s.f[s.arm]=f
            if not s.n: s.queue.pop(0)
        else: s.phase='done'
        # PD correction plus velocity feedforward through stock position gains.
        a=q[:16].reshape(2,8)[:,:6]
        w=v[:16].reshape(2,8)[:,:6]
        u=(s.q-old)*500
        ctrl=s.q+P*(s.q-a)+D*(u-w)+u*[.0625,.0625,.0625,.125,.15,.15]
        return np.column_stack((ctrl,s.f)).ravel()
