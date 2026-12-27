import json,numpy as np,sys,itertools
sys.path.insert(0,'/workspace/rose-game/vendor-src/masterpuppet')
from parse_anim import parse
BASE='/workspace/rose-game/vendor-src/masterpuppet/'
FILES={'male':BASE+'demo/pkg/0c5702f193843de45b054843eb493c43/asset','female':BASE+'demo/pkg/328e5897819f87e45bb51e9f98590d13/asset'}
def qmul(a,b):
    ax,ay,az,aw=a[...,0],a[...,1],a[...,2],a[...,3]; bx,by,bz,bw=b[...,0],b[...,1],b[...,2],b[...,3]
    return np.stack([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz],-1)
def qinv(a): return a*np.array([-1,-1,-1,1.])
def qrot(q,v):
    qv=q[...,:3]; w=q[...,3:4]; t=2*np.cross(qv,v); return v+w*t+np.cross(qv,t)
def qaxis(axis,ang):
    axis=np.asarray(axis,float); ang=np.asarray(ang,float)
    n=np.linalg.norm(axis,axis=-1,keepdims=True); axis=axis/np.where(n==0,1,n)
    return np.concatenate([axis*np.sin(ang/2)[...,None],np.cos(ang/2)[...,None]],-1)
def qrv(v):  # rotation vector -> quat
    v=np.asarray(v,float); a=np.linalg.norm(v,axis=-1); ax=v/np.where(a==0,1,a)[...,None]
    q=np.concatenate([ax*np.sin(a/2)[...,None],np.cos(a/2)[...,None]],-1); q[a==0]=[0,0,0,1]; return q
def qfromto(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); c=np.cross(a,b); d=np.dot(a,b)
    if d<-0.999999:
        ax=np.cross(a,[1,0,0]); 
        if np.linalg.norm(ax)<1e-6: ax=np.cross(a,[0,1,0])
        return qaxis(ax,np.pi)
    q=np.array([*c,1+d]); return q/np.linalg.norm(q)
def load_clip(name):
    n,c,s=parse(FILES[name]); N=61 if False else None
    return c
def sample(c,attr,t):
    ts,vs,_,_=c[attr]; return np.interp(t,ts,vs)
def rest():
    b=json.load(open(BASE+'work/anima_bones.json')); d={}
    for x in b:
        if x['name'] not in d: d[x['name']]=x
    P={k:np.array([v['wp'][0],v['wp'][1],-v['wp'][2]])/100 for k,v in d.items()}  # unity-space metres
    return P,d
