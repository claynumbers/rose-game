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

import * as Love from '../src/relationships.js';
import {context,effects} from '../src/talk.js';
const legacy={npcs:{nia:{charm:90,mood:30},sam:{charm:95,mood:40}}};
const l=Love.book(legacy,'rose'),nia=l.npcs.nia,sam=l.npcs.sam;
assert.ok(Love.agree(l,'nia','exclusive',nia));
assert.ok(!Love.agree(l,'sam','poly',sam));
assert.deepEqual(Love.encounter(l,'nia'),[]);
assert.deepEqual(Love.encounter(l,'sam'),['nia']);
assert.equal(nia.charm,65);assert.equal(nia.mood,0);
assert.ok(!Love.agree(l,'nia','open',nia));
assert.ok(Love.apologize(l,'nia'));
assert.ok(Love.agree(l,'nia','open',nia));
assert.deepEqual(Love.encounter(l,'sam'),[]);
assert.ok(!Love.agree(l,'sam','poly',sam));
assert.ok(Love.agree(l,'nia','poly',nia));
assert.ok(Love.agree(l,'sam','poly',sam));
assert.deepEqual(Love.encounter(l,'max'),[]);
assert.ok(!Love.agree(l,'nia','exclusive',nia));
const actors=[{id:'nia',st:nia},{id:'sam',st:sam}];
Love.tick(l,actors,600,'sam');assert.equal(nia.charm,60);assert.equal(sam.charm,95);
Love.tick(l,actors,300);assert.equal(nia.charm,55);
Love.care(l,'nia');Love.tick(l,actors,599);assert.equal(nia.charm,55);
assert.equal(Love.book(legacy,'max').npcs.nia.charm,90);
assert.deepEqual(Love.book(JSON.parse(JSON.stringify(legacy)),'rose'),l);
for(const phase of ['tip','relay','check','letter','date','jealous']){
 const b={event:{phase,source:'Nia',to:'Sam',a:'Rose',c:'Max',admirer:'Sam',other:'Max',claim:'friends'}};
 assert.ok(!context(b,name).includes('undefined'));assert.equal(question(b,name).length-1,effects(b,name).length);
}
console.log('Relationship agreements, consequences, decay, saves and story context passed');
