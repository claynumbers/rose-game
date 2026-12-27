import re,json,sys
def parse(path):
    t=open(path).read()
    name=re.search(r'm_Name: (.*)',t).group(1)
    i=t.index('m_FloatCurves:'); body=t[i:]
    curves={}
    # split into curve entries
    for m in re.finditer(r'- serializedVersion: 2\n    curve:\n      serializedVersion: 2\n      m_Curve:\n(.*?)      m_PreInfinity.*?attribute: (.*?)\n    path: (.*?)\n    classID: (\d+)',body,re.S):
        keys=m.group(1)
        times=[float(x) for x in re.findall(r'time: (\S+)',keys)]
        vals=[float(x) for x in re.findall(r'\n\s+value: (\S+)',keys)]
        curves[m.group(2)]=(times,vals,m.group(3),m.group(4))
    settings={k:re.search(k+r': (\S+)',t).group(1) for k in ('m_SampleRate','m_StartTime','m_StopTime','m_LoopTime','m_KeepOriginalPositionY','m_KeepOriginalOrientation','m_HeightFromFeet','m_LoopBlendOrientation','m_LoopBlendPositionY','m_LoopBlendPositionXZ','m_CycleOffset','m_AdditiveReferencePoseTime') if re.search(k+r': (\S+)',t)}
    return name,curves,settings
if __name__=='__main__':
    for p in sys.argv[1:]:
        n,c,s=parse(p); print(n,len(c),s)
        for k,(ts,vs,pa,cl) in list(c.items()):
            print(f'{k:40s} n={len(ts)} t=[{ts[0]:.2f},{ts[-1]:.2f}] min={min(vs):.3f} max={max(vs):.3f} v0={vs[0]:.3f} vN={vs[-1]:.3f} cls={cl} path={pa!r}')
