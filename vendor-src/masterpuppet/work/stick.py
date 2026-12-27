import sys; sys.path.insert(0,'/workspace/rose-game/vendor-src/masterpuppet/work')
from solve import *
from PIL import Image,ImageDraw
C={n:load_clip(n) for n in ('male','female')}
CH=[('hips','spine'),('spine','chest'),('chest','upperchest'),('upperchest','neck'),('neck','head')]
for s in 'LR': CH+= [('upperchest',s+'.shoulder'),(s+'.shoulder',s+'.arm'),(s+'.arm',s+'.forearm'),(s+'.forearm',s+'.hand'),('hips',s+'.upleg'),(s+'.upleg',s+'.leg'),(s+'.leg',s+'.foot')]
def poses(t):
    out={}
    for nm,flip,pre in (('male',True,I),('female',False,Y180)):
        W,P=solve(C[nm],flip,pre,t); 
        if nm=='male': P={k:qrot(Y180,v) for k,v in P.items()}   # male local -> positional frame
        out[nm]=P
    return out
views={'front(x,y)':(0,1,1),'side(z,y)':(2,1,1)}
img=Image.new('RGB',(1500,620),'white'); d=ImageDraw.Draw(img)
for ti,t in enumerate((0.0,0.25)):
    pp=poses(t)
    for vi,(vn,(ax,ay,sg)) in enumerate(views.items()):
        ox=190+ (ti*2+vi)*370; 
        for nm,col in (('male','blue'),('female','red')):
            P=pp[nm]
            for a,b in CH:
                if a in P and b in P:
                    pa,pb=P[a],P[b]; f=lambda p:(ox+p[ax]*330, 560-p[ay]*330)
                    d.line([f(pa),f(pb)],fill=col,width=4)
            for k,p in P.items(): 
                x,y=ox+p[ax]*330,560-p[ay]*330; d.ellipse([x-3,y-3,x+3,y+3],fill=col)
        d.text((ox-100,10),f't={t} {vn} (blue=male, red=female)',fill='black')
img.save('/workspace/rose-game/media/mocap-demo/sticks.png')
pp=poses(0.0)
for nm in pp: print(nm,{k:pp[nm][k].round(2).tolist() for k in ('hips','head','L.hand','R.hand','L.foot','R.foot')})
