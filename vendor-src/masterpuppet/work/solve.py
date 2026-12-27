import sys,json; sys.path.insert(0,'/workspace/rose-game/vendor-src/masterpuppet/work')
from mlib import *
D=np.pi/180
HS,CY,CZ=1.0,0.04,0.04
Y180=qaxis([0,1,0],np.pi)
I=np.array([0,0,0,1.])
# canonical T-pose rest (Unity numerics, character-left = -x)
REST={'hips':(0,0.988,0),'spine':(0,0.139,0),'chest':(0,0.124,0),'upperchest':(0,0.1015,0),'neck':(0,0.129,0),'head':(0,0.041,0),
 'shoulder':(0.04,0.0764,0),'arm':(0.107,0,0),'forearm':(0.271,0,0),'hand':(0.226,0,0),'upleg':(0.085,-0.049,0),'leg':(0,-0.462,0),'foot':(0,-0.388,0),'toes':(0,-0.07,0.12)}
L1,L2=0.271,0.226; T1,T2=0.462,0.388
def V(*a): return np.array(a,float)
def rot_basis(x,y):
    x=x/np.linalg.norm(x); y=y-x*np.dot(x,y); y/=np.linalg.norm(y); z=np.cross(x,y); return np.stack([x,y,z],1)  # columns
def mat2q(M):
    t=np.trace(M)
    if t>0:
        s=np.sqrt(t+1)*2; return np.array([(M[2,1]-M[1,2])/s,(M[0,2]-M[2,0])/s,(M[1,0]-M[0,1])/s,s/4])
    i=np.argmax(np.diag(M)); j,k=(i+1)%3,(i+2)%3
    s=np.sqrt(M[i,i]-M[j,j]-M[k,k]+1)*2; q=np.zeros(4); q[i]=s/4; q[3]=(M[k,j]-M[j,k])/s; q[j]=(M[j,i]+M[i,j])/s; q[k]=(M[k,i]+M[i,k])/s; return q
def two_bone(S,W,l1,l2,pole):
    d=W-S; dist=np.linalg.norm(d); dist=min(dist,(l1+l2)*0.9995); u=d/np.linalg.norm(d); W=S+u*dist
    a=(l1*l1-l2*l2+dist*dist)/(2*dist); h=np.sqrt(max(l1*l1-a*a,0))
    p=pole-u*np.dot(pole,u)
    if np.linalg.norm(p)<1e-4: p=np.cross(u,[1,0,0]) 
    p/=np.linalg.norm(p); E=S+u*a+p*h; return E,W,p,u
def ang(m,lo,hi): m=np.asarray(m,float); return np.where(m>=0,m*hi,-m*lo)*D
def solve(c,flip_pos,body_pre,t):
    g=lambda n: sample(c,n,t)
    rq=np.array([g('RootQ.'+a) for a in 'xyzw']); rq/=np.linalg.norm(rq); rt=np.array([g('RootT.'+a) for a in 'xyz'])
    Rb=qmul(body_pre,rq)                    # local body rotation
    proot=rt*HS
    if flip_pos: proot=qrot(Y180,proot)    # male local frame = Y180 * positional
    hips=proot-qrot(Rb,V(0,CY,CZ))
    out={'hips':(hips,Rb)}; J={}
    # spine chain (forward bend = about +X by -m*range ; twist about Y ; side about Z)
    def sp(prefix,rngFB,rngLR,rngT):
        fb=-g(prefix+' Front-Back'); lr=g(prefix+' Left-Right'); tw=g(prefix+' Twist Left-Right')
        return qmul(qmul(qrv(V(ang(fb,-rngFB,rngFB),0,0)),qrv(V(0,0,-ang(lr,-rngLR,rngLR)))),qrv(V(0,-ang(tw,-rngT,rngT),0)))
    Wsp=qmul(Rb,sp('Spine',40,40,40)); Wch=qmul(Wsp,sp('Chest',20,20,20)); Wuc=qmul(Wch,sp('UpperChest',20,20,20))
    Pq={'hips':hips}
    Psp=hips+qrot(Rb,V(*REST['spine'])); Pch=Psp+qrot(Wsp,V(*REST['chest'])); Puc=Pch+qrot(Wch,V(*REST['upperchest'])); Pnk=Puc+qrot(Wuc,V(*REST['neck']))
    def nh(prefix,r): 
        nod=-g(prefix+' Nod Down-Up'); tilt=g(prefix+' Tilt Left-Right'); turn=g(prefix+' Turn Left-Right')
        return qmul(qmul(qrv(V(nod*r*D,0,0)),qrv(V(0,0,-tilt*r*D))),qrv(V(0,-turn*r*D,0)))
    Wnk=qmul(Wuc,nh('Neck',40)); Phd=Pnk+qrot(Wnk,V(*REST['head'])); Whd=qmul(Wnk,nh('Head',40))
    W={'hips':Rb,'spine':Wsp,'chest':Wch,'upperchest':Wuc,'neck':Wnk,'head':Whd}
    P={'hips':hips,'spine':Psp,'chest':Pch,'upperchest':Puc,'neck':Pnk,'head':Phd}
    # root-space goals -> local world
    def goal(name):  return proot+qrot(Rb,np.array([g(name+'.'+a) for a in 'xyz'])*HS)
    for side,S,sgn in (('L','Left',-1),('R','Right',1)):
        # shoulder (clavicle)  front-back: neg = forward ; down-up: neg = down
        sfb=g(f'{S} Shoulder Front-Back'); sdu=g(f'{S} Shoulder Down-Up')
        phi=-ang(sfb,-15,15)*(1 if side=='L' else -1)*-1   # forward-> left +phi about Y
        phi=ang(-sfb,-15,15)*(1 if side=='L' else -1) if False else -ang(sfb,-15,15)*(-1 if side=='L' else 1)*(-1)
        # forward amount f (deg, + = forward)
        fwd=-ang(sfb,-15,15)*(1 if False else 1)  # sfb<0 -> forward positive
        fwd=np.where(sfb<0,-sfb*15,-sfb*15)*D*(-1)*-1
        fwd=-sfb*15*D
        up=ang(sdu,-15,30)           # + = up
        yaw=fwd*(1 if side=='L' else -1)            # left: +about Y => forward
        roll=-up*(1 if side=='L' else -1)           # left: +about Z => down  => minus for up
        Wsh=qmul(Wuc,qmul(qrv(V(0,yaw,0)),qrv(V(0,0,roll))))
        sh0=Puc+qrot(Wuc,V(sgn*0.04,0.0764,0)); arm0=sh0+qrot(Wsh,V(sgn*0.107,0,0))
        Pg=goal(f'{S}HandT')
        # pole: elbow points down/back/out in body frame rotated by upperchest
        pole=qrot(Wuc,V(sgn*0.4,-1.0,-0.6))
        E,Wr,p,u=two_bone(arm0,Pg,L1,L2,pole)
        N=np.cross(p,Wr-arm0); N=N/np.linalg.norm(N)
        d1=(E-arm0)/L1; d2=(Wr-E)/L2
        x0=V(sgn,0,0); y0=V(0,1,0) if side=='L' else V(0,-1,0)
        B0=rot_basis(x0,y0); Qa=mat2q(rot_basis(d1,N)@B0.T); Qf=mat2q(rot_basis(d2,N)@B0.T)
        W[side+'.shoulder']=Wsh; W[side+'.arm']=Qa; W[side+'.forearm']=Qf; W[side+'.hand']=Qf
        P[side+'.shoulder']=sh0; P[side+'.arm']=arm0; P[side+'.forearm']=E; P[side+'.hand']=Wr
        # leg
        hj=hips+qrot(Rb,V(sgn*0.085,-0.049,0))
        gf=goal(f'{S}FootT'); ank=gf+V(0,0.09,0)
        pole=qrot(Rb,V(sgn*0.25,0,1.0))
        K,A,p,u=two_bone(hj,ank,T1,T2,pole)
        N=np.cross(p,A-hj); N=N/np.linalg.norm(N)
        d1=(K-hj)/T1; d2=(A-K)/T2
        x0=V(0,-1,0); y0=V(1,0,0); B0=rot_basis(x0,y0)
        Qt=mat2q(rot_basis(d1,N)@B0.T); Qs=mat2q(rot_basis(d2,N)@B0.T)
        W[side+'.upleg']=Qt; W[side+'.leg']=Qs
        # foot orientation from goal quaternion relative to neutral
        fq=np.array([g(f'{S}FootQ.'+a) for a in 'xyzw']); fq/=np.linalg.norm(fq)
        W[side+'.foot']=('GOALQ',fq,Rb,Qs)
        P[side+'.upleg']=hj; P[side+'.leg']=K; P[side+'.foot']=A
    return W,P
if __name__=='__main__':
    C={n:load_clip(n) for n in ('male','female')}
    # neutral foot goal orientation from planted feet
    fqs=[]
    for nm,s in (('male','Right'),('female','Right')):
        for t in np.linspace(0,0.5,6):
            q=np.array([sample(C[nm],f'{s}FootQ.'+a,t) for a in 'xyzw']); fqs.append(q/np.linalg.norm(q))
    F0=fqs[0]; 
    print('F0 spread deg',[round(2*np.degrees(np.arccos(min(1,abs(np.dot(F0,q))))),1) for q in fqs])
    for nm in ('male','female'):
        for s in ('Left','Right'):
            for t in (0.0,0.25):
                q=np.array([sample(C[nm],f'{s}FootQ.'+a,t) for a in 'xyzw']); q/=np.linalg.norm(q)
                print(nm,s,t,'angle from F0',round(2*np.degrees(np.arccos(min(1,abs(np.dot(F0,q))))),1))
