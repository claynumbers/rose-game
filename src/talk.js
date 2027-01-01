// Everything here uses resident IDs and simulation time, never wall time.
const stories = {
 friends:['are inseparable','I taught her to swim. She taught me how to float without panicking.','We shared an umbrella once. People are already planning matching tattoos.'],
 rivals:['won’t share a stage','She stole my opening song. Even copied the little pause.','We were arguing about who gets to introduce the other one.'],
 dating:['have a standing date on the pier','Every Thursday. She brings the fries, I bring the terrible poetry.','We’re rehearsing a duet. That’s all.'],
 split:['called it quits','I gave her key back this morning. Still have her beach towel, though.','We just wanted one night out with our own friends.'],
 reunited:['made up at sunrise','She turned up with coffee and an actual apology. I missed her.','Two coffees on a table don’t fix a broken promise.']
};
const next = {friends:['dating','rivals'],rivals:['reunited'],dating:['split'],split:['reunited','rivals'],reunited:['friends','dating']};
const pick=(list,r)=>list[Math.floor(r()*list.length)];
export function book(save,player){
 const all=save.everybodyTalks ??= {};
 return all[player] ??= {due:save.gameTime+3,change:0,edges:{},memory:{},round:0,history:[],event:null};
}
function note(b,line){b.history.unshift(line);b.history.length=Math.min(6,b.history.length)}
export function tick(b,ids,now,r=Math.random){
 if(ids.length<4)return;
 if(now>=b.change){
   const edges=Object.keys(b.edges).filter(k=>k.split('|').every(id=>ids.includes(id)));
   let pair=edges.length && (edges.length>=5 || r()<.65) ? pick(edges,r) : null;
   if(!pair){
     const x=pick(ids,r),y=pick(ids.filter(i=>i!==x),r);
     pair=[x,y].sort().join('|');
   }
   const state=pick(next[b.edges[pair]]||['friends','rivals','dating'],r);
   b.edges[pair]=state;b.last=pair;b.change=now+48;
   const [a,c]=pair.split('|');
   b.news={a,c,state};
 }
 if(b.event && !ids.includes(b.event.to))b.event=null;
 if(b.event || now<b.due)return;
 const [a,c]=b.last.split('|');
 const source=pick(ids.filter(i=>i!==a&&i!==c).slice(0,3),r);
 const admirer=pick(ids.filter(i=>i!==source&&i!==a&&i!==c),r);
 const real=b.edges[b.last],truth=r()<.6;
 const claim=truth?real:pick(Object.keys(stories).filter(s=>s!==real),r);
 b.event={phase:'tip',to:source,source,a,c,admirer,truth,claim,real,at:now};
}
export function flirt(b,id,now){
 const old=b.crush;b.crush=id;
 if(old && old!==id && b.event?.phase!=='jealous'){
   b.pending=b.event;
   b.event={phase:'jealous',to:old,other:id,at:now};
 }
}
export function question(b,name){
 const e=b.event;if(!e)return;
 const n=name;
 switch(e.phase){
 case 'tip':return ['Keep this between us? I heard '+n(e.a)+' and '+n(e.c)+' '+stories[e.claim][0]+'.','Ask '+n(e.a)+' privately','Pass it on to '+n(e.admirer),'Keep it to yourself'];
 case 'relay':return ['You heard something about '+n(e.a)+' and '+n(e.c)+'?', 'Repeat the rumor','Change the subject'];
 case 'check':return [(e.spread?'It got back to me. ':'')+(e.truth?'It’s true. ':'Nope. ')+stories[e.claim][e.truth?1:2],e.spread?'Own up and apologize':'I’ll keep it private','Tell '+n(e.source)+' what happened'];
 case 'letter':return ['Someone slipped a note into my bag for you. “I saved you the last dance.” The signature starts with '+n(e.admirer)[0]+'.','Who wrote it?','Leave it sealed'];
 case 'date':return ['Okay, it was me. I was hoping you’d come to my house party. Just us and a couple of friends.','Go to the party','Let’s stay friends'];
 case 'jealous':return ['I saw you flirting with '+n(e.other)+'. Where does that leave us?', 'I still like you','I want to see other people'];
 }
}
export function answer(b,index,now,name){
 const e=b.event,q=question(b,name);
 if(!q||!q[index])return;
 const actor=e.to,phase=e.phase;
 let party=false,gifts=0,delta=0,line='';
 function go(phase,to){Object.assign(e,{phase,to,at:now})}
 function end(){b.event=null;b.round++;b.due=now+18}
 switch(phase){
 case 'tip':
   if(index===1){go('check',e.a);line='Hear her side before you decide.'}
   if(index===2){go('relay',e.admirer);line='I hope you know who you can trust.'}
   if(index===3){delta=4;go('letter',actor);line='I knew you could keep a secret.'}
   break;
 case 'relay':
   e.spread=index===1;go('check',e.a);
   line=e.spread?'Wait. I already texted her.':'Good call. Ask her yourself.';break;
 case 'check':
   delta=index===1?(e.spread?1:6):-4;
   line=(e.truth?'Confirmed. ':'False rumor. ')+(index===1?'Thanks for being straight with me.':'Next time let me tell my own story.');
   b.memory[e.source]=index===1?'You kept the details between you two. I respect that.':'You told me everything. Would you tell them my secrets too?';
   go('letter',e.source);break;
 case 'letter':
   if(index===1){go('date',e.admirer);line='It was '+name(e.admirer)+'. Go find her.'}
   else{line='Your secret is safe with me.';end()}break;
 case 'date':
   party=index===1;delta=party?6:2;gifts=party?2:0;
   line=party?'You showed up. I saved you that dance.':'Friends it is. Thanks for being honest.';
   if(party)b.crush=actor;
   end();break;
 case 'jealous':
   delta=index===1?3:-2;line=index===1?'I’ll take your word for it.':'That stings. Thanks for telling me.';
   if(index===1)b.crush=actor;
   b.event=b.pending||null;b.pending=null;
   if(b.event)b.event.at=now;else b.due=now+15;
 }
 b.memory[actor]=line;note(b,name(actor)+' · '+line);
 return {delta,line,gifts,party,guests:[e.a,e.c,actor]};
}
export function headline(b,n){
 const e=b.event;
 if(!e)return '';
 return ({tip:'Has gossip',relay:'Share?',check:'Check the story',letter:'A note for you',date:'Secret admirer',jealous:'Wants answers'})[e.phase]+' · '+n(e.to);
}

export function context(b,n){
 const e=b.event;if(!e)return '';
 if(e.phase==='jealous')return n(e.to)+' saw you flirt with '+n(e.other)+'. Clarify your feelings. This won’t change a relationship agreement.';
 const rumor=n(e.a)+' and '+n(e.c)+' '+stories[e.claim][0]+'.';
 switch(e.phase){
 case 'tip':return n(e.source)+' has an unverified story. Decide who gets to hear it.';
 case 'relay':return n(e.source)+' told you that '+rumor+' Repeating it to '+n(e.admirer)+' could get back to '+n(e.a)+'.';
 case 'check':return (e.spread?n(e.admirer)+' passed it on. ':'You’re checking directly. ')+n(e.source)+' said '+rumor+' Here’s '+n(e.a)+'’s side.';
 case 'letter':return n(e.to)+' has a separate message from a secret admirer. You can follow the clue or end the story here.';
 case 'date':return n(e.to)+' wrote the note '+n(e.source)+' delivered. The dance is a party invitation. You can discuss dating separately.';
 }
}
export function effects(b,n){
 const e=b.event;
 switch(e.phase){
 case 'tip':return ['Hear her side','Decide what to share','+4 charm · Get the note'];
 case 'relay':return ['It will reach '+n(e.a),'Ask '+n(e.a)+' privately'];
 case 'check':return [e.spread?'+1 charm':'+6 charm','−4 charm'];
 case 'letter':return ['Meet the admirer','End this story'];
 case 'date':return ['+6 charm · +2 gifts','+2 charm'];
 case 'jealous':return ['+3 charm','−2 charm'];
 }
}
