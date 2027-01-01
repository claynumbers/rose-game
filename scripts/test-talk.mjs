import assert from 'node:assert/strict';
import {book,tick,answer,flirt,question} from '../src/talk.js';
import {mulberry32} from '../src/social.js';
const ids=['nia','taylor','kira','max','olivia','rose','sam'];
const name=id=>id;
const cases=new Set(),states=new Set();
for(let seed=1;seed<=100;seed++){
 const save={gameTime:0},rand=mulberry32(seed);
 const b=book(save,'chloe');
 tick(b,ids,4,rand);cases.add(b.event.truth);
 assert.equal(b.event.phase,'tip');
 const original=structuredClone(b.event);
 flirt(b,'nia',4);flirt(b,'rose',5);
 assert.equal(b.event.phase,'jealous');
 answer(b,1,6,name);
 assert.equal(b.event.to,original.to);
 assert.equal(b.event.phase,'tip');
 answer(b,2,7,name);
 assert.equal(b.event.phase,'relay');
 answer(b,1,8,name);
 assert.equal(b.event.phase,'check');
 assert.ok(question(b,name)[0].includes(original.truth?'true':'Nope'));
 answer(b,1,9,name);
 const copy=book(JSON.parse(JSON.stringify(save)),'chloe');
 assert.deepEqual(copy,b);
 answer(copy,1,10,name);
 assert.equal(copy.event.to,original.admirer);
 const result=answer(copy,1,11,name);
 assert.ok(result.party && result.gifts===2);
 assert.equal(copy.event,null);
 assert.equal(answer(copy,1,11,name),undefined);
 assert.equal(book(save,'kira').event,null);
 for(let j=1;j<=12;j++){
   tick(copy,ids,j*50,rand);
   states.add(copy.news.state);
   answer(copy,3,j*50,name);answer(copy,2,j*50,name);
   assert.equal(copy.event,null);
 }
}
assert.equal(states.size,5);assert.equal(cases.size,2);
console.log('Everybody Talks passed',states);
