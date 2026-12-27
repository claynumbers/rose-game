import sys; sys.path.insert(0,'/workspace/rose-game/vendor-src/masterpuppet/work')
from mlib import *
C={n:load_clip(n) for n in ('male','female')}
def get(c,t):
    rq=np.array([sample(c,'RootQ.'+a,t) for a in 'xyzw']); rq/=np.linalg.norm(rq)
    rt=np.array([sample(c,'RootT.'+a,t) for a in 'xyz'])
    g={s:np.array([sample(c,f'{S}FootT.'+a,t) for a in 'xyz']) for s,S in (('L','Left'),('R','Right'))}
    return rq,rt,g
LEN=0.462+0.388
rows=[]
for hs in np.arange(0.9,1.2,0.02):
  for cy in np.arange(-0.05,0.25,0.02):
    for off in (0.0,0.09):  # goal at ankle (0) or sole (0.09 below ankle)
      worst=0;resid=[]
      for nm in ('male','female'):
        for t in (0.0,0.25):
          rq,rt,g=get(C[nm],t)
          hips=rt*hs-qrot(rq,np.array([0,cy,0]))
          for s in 'LR':
            gp=rt*hs+qrot(rq,g[s]*hs)+np.array([0,off,0])   # ankle~ sole+off (approx world up)
            hj=hips+qrot(rq,np.array([-0.085 if s=='L' else 0.085,-0.049,0]))
            resid.append(np.linalg.norm(gp-hj)-LEN)
      resid=np.array(resid); rows.append((np.abs(resid).max(),resid.max(),resid.min(),round(hs,2),round(cy,2),off))
rows.sort(key=lambda r:r[0])
# prefer: max(resid)<=~0.01 (reachable) 
ok=[r for r in rows if r[1]<0.02]; ok.sort(key=lambda r:-r[2]); 
print('best abs',rows[:6]); print('reachable, least slack',ok[:8])
print('--- per-foot')
def resid(hs,cy,off,nm,s,t=0.0):
    rq,rt,g=get(C[nm],t); hips=rt*hs-qrot(rq,np.array([0,cy,0]))
    gp=rt*hs+qrot(rq,g[s]*hs)+np.array([0,off,0]); hj=hips+qrot(rq,np.array([-0.085 if s=='L' else 0.085,-0.049,0]))
    return np.linalg.norm(gp-hj)-LEN
for hs,cy,off in [(1.0,0.05,0.09),(1.0,0.0,0.09),(1.05,0.05,0.09),(1.05,0.1,0.0),(1.0,0.1,0.09),(0.95,0.05,0.09),(1.1,0.1,0.09)]:
    print(hs,cy,off,[ (nm,s,round(resid(hs,cy,off,nm,s),3)) for nm,s in (('male','L'),('male','R'),('female','R'),('female','L'))])
