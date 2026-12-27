import sys; sys.path.insert(0,'/workspace/rose-game/vendor-src/masterpuppet/work')
from mlib import *
C={n:load_clip(n) for n in ('male','female')}
hs,cy=1.0,0.04
t=0.0
info={}
for nm in C:
    c=C[nm]; rq=np.array([sample(c,'RootQ.'+a,t) for a in 'xyzw']); rq/=np.linalg.norm(rq); rt=np.array([sample(c,'RootT.'+a,t) for a in 'xyz'])
    hips=rt*hs-qrot(rq,np.array([0,cy,0]))
    fwd=qrot(rq,np.array([0,0,1.])); up=qrot(rq,np.array([0,1,0.]))
    hg={s:np.array([sample(c,f'{S}HandT.'+a,t) for a in 'xyz']) for s,S in (('L','Left'),('R','Right'))}
    hw={s:rt*hs+qrot(rq,hg[s]*hs) for s in 'LR'}
    print(nm,'hips',hips.round(3),'fwd',fwd.round(2),'up',up.round(2))
    print('  hand goals rel root',{s:hg[s].round(3) for s in 'LR'}); print('  hands world',{s:hw[s].round(3) for s in 'LR'})
    info[nm]=(hips,fwd,hw)
print('hips delta f-m',(info['female'][0]-info['male'][0]).round(3))
# are male hands near female hips/back?
for s in 'LR':
  for nm,o in (('male','female'),('female','male')):
    print(nm,s,'hand -> other hips dist',np.linalg.norm(info[nm][2][s]-info[o][0]).round(3))
