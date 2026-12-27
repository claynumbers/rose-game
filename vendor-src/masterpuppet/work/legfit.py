import sys; sys.path.insert(0,'/workspace/rose-game/vendor-src/masterpuppet/work')
from mlib import *
RNG={'ulFB':(-90,50),'ulIO':(-60,60),'ulT':(-60,60),'llS':(-80,90),'llT':(-90,90),'fUD':(-50,50),'fT':(-30,30)}
def ang(k,m):
    lo,hi=RNG[k]; m=np.asarray(m); return np.where(m>=0,m*hi,-m*lo)*np.pi/180
C={n:load_clip(n) for n in ('male','female')}
times=[0,0.1,0.2,0.3,0.4]
def gv(c,names,t): return np.array([sample(c,n,t) for n in names])
def leg_data(c,side,t):
    S='Left' if side=='L' else 'Right'
    m={k:sample(c,f'{S} {nm}',t) for k,nm in [('ulFB','Upper Leg Front-Back'),('ulIO','Upper Leg In-Out'),('ulT','Upper Leg Twist In-Out'),('llS','Lower Leg Stretch'),('llT','Lower Leg Twist In-Out'),('fUD','Foot Up-Down'),('fT','Foot Twist In-Out')]}
    rq=np.array([sample(c,'RootQ.'+a,t) for a in 'xyzw']); rt=np.array([sample(c,'RootT.'+a,t) for a in 'xyz'])
    g=np.array([sample(c,f'{S}FootT.'+a,t) for a in 'xyz'])
    return m,rq/np.linalg.norm(rq),rt,g
L1,L2=0.462,0.388; HIPX=0.085; HIPDY=-0.049
def leg_fk(m,sg,side,rq,rt,hs,c,perm):
    # sg: signs dict for left-leg; right leg mirrored
    a={k:ang(k,m[k])*sg[k] for k in m}
    mir=1 if side=='L' else -1
    # swing about X (FB) and Z (IO) ; twist about Y ; for right leg mirror: rv=(vx,-vy,-vz)
    def rvq(vx,vy,vz): return qrv(np.array([vx,vy*mir,vz*mir]))
    FBax,IOax=perm  # which world axis index for FB and IO swing
    v=np.zeros(3); v[FBax]=a['ulFB']; v[IOax]+=a['ulIO']
    swing=qrv(np.array([v[0],v[1]*mir,v[2]*mir])) if True else None
    tw=qrv(np.array([0,a['ulT']*mir,0]))
    Wth=qmul(rq,qmul(swing,tw))
    # knee: stretch about X, twist about Y
    kn=qmul(qrv(np.array([a['llS'],0,0])),qrv(np.array([0,a['llT']*mir,0])))
    Wsh=qmul(Wth,kn)
    fo=qmul(qrv(np.array([a['fUD'],0,0])),qrv(np.array([0,0,a['fT']*mir*0])))
    hips=rt*hs-qrot(rq,c)
    hj=hips+qrot(rq,np.array([-HIPX*mir*-1*-1,HIPDY,0]))   # left x=-0.085
    hj=hips+qrot(rq,np.array([-HIPX if side=='L' else HIPX,HIPDY,0]))
    knee=hj+qrot(Wth,np.array([0,-L1,0])); ank=knee+qrot(Wsh,np.array([0,-L2,0]))
    return ank,rt*hs+qrot(rq,g*hs),hips
best=[]
keys=['ulFB','ulIO','ulT','llS','llT','fUD','fT']
for perm in [(0,2)]:
  for sgv in itertools.product([1,-1],repeat=4):
    sg={'ulFB':sgv[0],'ulIO':sgv[1],'ulT':1,'llS':sgv[2],'llT':1,'fUD':1,'fT':1}
    for hs in np.arange(0.9,1.25,0.025):
      for cy in np.arange(0.0,0.25,0.025):
        err=0;n=0
        for nm in ('male','female'):
          for t in times:
            for side in 'LR':
              m,rq,rt,g=leg_data(C[nm],side,t)
              a,gl,h=leg_fk(m,sg,side,rq,rt,hs,np.array([0,cy,0]),perm)
              err+=np.sum((a-gl)**2);n+=1
        best.append((np.sqrt(err/n),sgv,round(hs,3),round(cy,3),perm))
best.sort(key=lambda x:x[0])
for b in best[:12]: print(b)
