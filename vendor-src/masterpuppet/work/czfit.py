import sys; sys.path.insert(0,'/workspace/rose-game/vendor-src/masterpuppet/work')
from mlib import *
C={n:load_clip(n) for n in ('male','female')}
LEN=0.462+0.388
def res(cy,cz,nm,s,t):
    c=C[nm]; rq=np.array([sample(c,'RootQ.'+a,t) for a in 'xyzw']); rq/=np.linalg.norm(rq); rt=np.array([sample(c,'RootT.'+a,t) for a in 'xyz'])
    S='Left' if s=='L' else 'Right'; g=np.array([sample(c,f'{S}FootT.'+a,t) for a in 'xyz'])
    hips=rt-qrot(rq,np.array([0,cy,cz])); hj=hips+qrot(rq,np.array([-0.085 if s=='L' else 0.085,-0.049,0]))
    return np.linalg.norm(rt+qrot(rq,g)+np.array([0,0.09,0])-hj)-LEN
rows=[]
for cy in np.arange(0,0.12,0.01):
  for cz in np.arange(-0.1,0.16,0.01):
    r=[res(cy,cz,nm,s,t) for nm,s in (('male','L'),('male','R'),('female','R')) for t in (0,0.15,0.3,0.45)]
    rows.append((np.sqrt(np.mean(np.square(r))),max(r),round(cy,2),round(cz,2)))
rows.sort(); print(rows[:8])
for cz in (-0.05,0,0.03,0.05,0.08): print(cz,min(r for r in rows if r[3]==round(cz,2)))
