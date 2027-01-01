import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {readFileSync as read} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {detectRoles} from '../src/retarget.js';
const json=f=>JSON.parse(read('build-output/data/'+f+'.json'));
for(const src of json('animation-library').sources.slice(0,2)){
 const model=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(read('build-output'+src.url.slice(8))).buffer,'');
 const roles=detectRoles(model.scene,json('bonemap-presets'));
 if(!roles.hips||!roles['L.foot'])throw Error('Missing joints');
 model.scene.traverse(o=>{if(o.isMesh)throw Error('Stand-in mesh')});
 for(const clip of Object.values(src.clips))if(!model.animations.some(a=>a.name===clip))throw Error(clip);
}
