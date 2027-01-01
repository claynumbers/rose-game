import json, struct, re
from pathlib import Path
root=Path('build-output')
# Keep joint nodes and animation data, discard all geometry and textures.
for name,new in [('Xbot','movement'),('Michelle','samba')]:
    raw=(root/f'models/{name}.glb').read_bytes()
    size=struct.unpack_from('<I',raw,12)[0]
    g=json.loads(raw[20:20+size])
    data=raw[28+size:]
    for node in g['nodes']:
        for key in ['mesh','skin','weights']: node.pop(key,None)
    for key in ['meshes','materials','images','textures','samplers','extensions','extensionsRequired','extensionsUsed']:
        g.pop(key,None)
    for skin in g['skins']: skin.pop('inverseBindMatrices',None)
    fallback=0; acc=[]; views=[]; out=bytearray(); mapping={}; byview={}
    for a in g['animations']:
        for s in a['samplers']:
            for k in ['input','output']:
                i=s[k]
                if i not in mapping:
                    item=dict(g['accessors'][i])
                    vi=item['bufferView']
                    if vi in byview:
                        item['bufferView']=byview[vi]
                        mapping[i]=len(acc)
                        acc.append(item)
                        s[k]=mapping[i]
                        continue
                    byview[vi]=len(views)
                    view=json.loads(json.dumps(g['bufferViews'][vi]))
                    ext=view.get('extensions',{}).get('EXT_meshopt_compression')
                    part=ext or view
                    assert part['buffer']==0,view
                    start=part.get('byteOffset',0)
                    part['byteOffset']=len(out)
                    out.extend(data[start:start+part['byteLength']])
                    if ext:
                        view['buffer']=1
                        view['byteOffset']=fallback
                        fallback+=(view['byteLength']+3)//4*4
                    out.extend(bytes(-len(out)%4))
                    item['bufferView']=len(views)
                    views.append(view)
                    mapping[i]=len(acc)
                    acc.append(item)
                s[k]=mapping[i]
    g.update(accessors=acc,bufferViews=views,buffers=[dict(byteLength=len(out))])
    if fallback:
        g['extensionsUsed']=g['extensionsRequired']=['EXT_meshopt_compression']
        g['buffers'].append(dict(byteLength=fallback,extensions={'EXT_meshopt_compression':{'fallback':True}}))
    j=json.dumps(g).encode()
    j+=b' '*(-len(j)%4)
    (root/f'animations/{new}.glb').write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(j)+len(out),len(j),0x4E4F534A)+j+struct.pack('<II',len(out),0x004E4942)+out)
for name in ['Soldier','Xbot','Michelle']: (root/f'models/{name}.glb').unlink()
for p in root.rglob('*'):
    if p.suffix not in ['.html','.js','.css','.json']:continue
    s=p.read_text().replace('/models/Xbot.glb','/animations/movement.glb').replace('/models/Michelle.glb','/animations/samba.glb')
    p.write_text(s.replace('rosegame.save.v1','rosegame.preview.save.v1').replace('rosegame.age18','rosegame.preview.age18'))
assert len(json.loads((root/'characters/roster.json').read_text())['characters'])==11

# Cache each deployed roster and updated GLB by content.
from hashlib import sha256
manifest=root/'characters/roster.json'
roster=json.loads(manifest.read_text())
for c in roster['characters']:
    if c.get('model'):
        model=root/c['model'].removeprefix('/')
        fresh=model.with_name('model-'+sha256(model.read_bytes()).hexdigest()[:12]+'.glb')
        model.rename(fresh)
        c['model']='/'+fresh.relative_to(root).as_posix()
manifest.write_text(json.dumps(roster))
version='roster-'+sha256(manifest.read_bytes()).hexdigest()[:12]+'.json'
manifest.with_name(version).write_bytes(manifest.read_bytes())
for js in (root/'assets').glob('*.js'):
    code=js.read_text()
    if '/characters/roster.json' in code:
        js.write_text(code.replace('/characters/roster.json','/characters/'+version))

from shutil import copyfile
copyfile('scripts/publish.py',root/'publish.py')
assert sha256((root/'animations/rose-pairs.bin').read_bytes()).hexdigest()=='3d5dd0eab9ce1e37e2c30906253ad485354781b6702a0132efc3b4033ba4f590'
assert '/preview/assets/' not in (root/'index.html').read_text()
