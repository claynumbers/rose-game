import sys,json; sys.path.insert(0,'/workspace/rose-game/vendor-src/masterpuppet/work')
from solve import *
C={n:load_clip(n) for n in ('male','female')}
F0=np.array([sample(C['male'],'RightFootQ.'+a,0.0) for a in 'xyzw']); F0/=np.linalg.norm(F0)
NAMES={'hips':'Hips','spine':'Spine','chest':'Spine1','upperchest':'Spine2','neck':'Neck','head':'Head'}
for s,S in (('L','Left'),('R','Right')):
    for r_,n in (('shoulder','Shoulder'),('arm','Arm'),('forearm','ForeArm'),('hand','Hand'),('upleg','UpLeg'),('leg','Leg'),('foot','Foot')): NAMES[f'{s}.{r_}']=f'mixamorig{S}{n}'
    NAMES[f'{s}.toes']=f'mixamorig{S}ToeBase'
for k in ('hips','spine','chest','upperchest','neck','head'): NAMES[k]='mixamorig'+NAMES[k]
PAR={'mixamorigHips':None,'mixamorigSpine':'mixamorigHips','mixamorigSpine1':'mixamorigSpine','mixamorigSpine2':'mixamorigSpine1','mixamorigNeck':'mixamorigSpine2','mixamorigHead':'mixamorigNeck'}
for S in ('Left','Right'):
    PAR.update({f'mixamorig{S}Shoulder':'mixamorigSpine2',f'mixamorig{S}Arm':f'mixamorig{S}Shoulder',f'mixamorig{S}ForeArm':f'mixamorig{S}Arm',f'mixamorig{S}Hand':f'mixamorig{S}ForeArm',
      f'mixamorig{S}UpLeg':'mixamorigHips',f'mixamorig{S}Leg':f'mixamorig{S}UpLeg',f'mixamorig{S}Foot':f'mixamorig{S}Leg',f'mixamorig{S}ToeBase':f'mixamorig{S}Foot'})
def mirror_q(q): return np.array([q[0],-q[1],-q[2],q[3]])      # unity numerics -> three (x mirrored)
def finalize(W):
    out={}
    for k,v in W.items():
        if isinstance(v,tuple) and v[0]=='GOALQ':
            _,fq,Rb,Qs=v; v=qmul(Rb,qmul(fq,qinv(F0)))
        out[NAMES[k]]=v
    # toes follow foot
    for s in ('L','R'): out[NAMES[s+'.toes']]=out[NAMES[s+'.foot']]
    return out
res={}
times=[float(i)/60 for i in range(31)]
for nm,flip,pre in (('male',True,I),('female',False,Y180)):
    frames=[]
    for t in times:
        W,P=solve(C[nm],flip,pre,t); out=finalize(W); hips=P['hips']
        frames.append({'hips':[float(-hips[0]),float(hips[1]),float(hips[2])],'q':{k:[float(x) for x in mirror_q(v)] for k,v in out.items()}})
    res[nm]={'times':times,'frames':frames}
json.dump({'par':PAR,'clips':res},open('lotus_world.json','w'))
print('ok',len(times))
# diagnostics: feet heights, hips
for nm,flip,pre in (('male',True,I),('female',False,Y180)):
    W,P=solve(C[nm],flip,pre,0.0); print(nm,'hips',P['hips'].round(3),'feet',P['L.foot'].round(3),P['R.foot'].round(3),'hands',P['L.hand'].round(3),P['R.hand'].round(3),'knees',P['L.leg'].round(3),P['R.leg'].round(3))
