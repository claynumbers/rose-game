import { launch, startAs, st, sleep } from './lib.mjs';
const { browser, page, errors } = await launch({ width: 900, height: 560 });
await startAs(page, 'rose', '?debug=1'); await sleep(1500);
const outs=[]; for (let k=0;k<6;k++){ const out = await page.evaluate(()=>{ const g=window.__game.G; const a=g.npcs.find(n=>n.id==='nia'); const ch=a.ch, f=ch.face; ch.root.updateMatrixWorld(true); const p=ch.root.position; const Q=f.eyes[0].restQ.constructor, V=p.constructor; const res=[];
 for (const off of [[0,30,1],[0,-30,1],[30,1.6,0],[30,1.6,0]]) { const cam=new V(p.x+off[0],p.y+off[1],p.z+off[2]); f.look(cam,0);
  res.push(f.eyes.map(e=>{ const b=e.bone, pq=new Q(); b.parent.getWorldQuaternion(pq); const fr=new V(0,1,0).applyQuaternion(pq.clone().multiply(e.restQ)), d=new V(0,1,0).applyQuaternion(pq.clone().multiply(b.quaternion)); const up=new V(0,1,0).applyQuaternion(pq); up.addScaledVector(fr,-up.dot(fr)).normalize(); const sd=new V().crossVectors(fr,up).normalize();
   return [b.name, +(Math.asin(d.dot(up))*57.3).toFixed(1), +(Math.atan2(d.dot(sd),d.dot(fr))*57.3).toFixed(1)]; })); }
 return {res, root: p.toArray(), parent: ch.root.parent && ch.root.parent.type, rotY: ch.root.rotation.y, a:[a.x,a.z,a.heading]}; });
outs.push(out); await sleep(700);} for (const o of outs) console.log(JSON.stringify(o.res.map(r=>r[0].slice(1)).join('|')), o.a.join(','), o.res[2].map(e=>e[2]).join('/')); await browser.close();
