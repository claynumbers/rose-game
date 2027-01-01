// A separate clock per playable character prevents offline or alternate-character decay.
export function book(save,id) {
  const books=save.relationships??={};
  return books[id]??={partners:{},timers:{},time:0,npcs:JSON.parse(JSON.stringify(save.npcs||{}))};
}
export const labels={exclusive:'Exclusive',open:'Open',poly:'Polyamorous'};
export function care(b,id){ b.timers[id]=b.time+600 }
export function tick(b,npcs,dt,active){
  b.time+=dt;
  for(const {id,st} of npcs){
    if(!st.charm){delete b.timers[id];continue}
    if(b.timers[id]==null)care(b,id);
    if(active===id){b.timers[id]+=dt;continue}
    if(b.time<b.timers[id])continue;
    const steps=1+Math.floor((b.time-b.timers[id])/300);
    b.timers[id]+=steps*300;
    st.charm=Math.max(0,st.charm-5*steps);
  }
}
export function reason(b,id,mode,st){
  if(!Object.hasOwn(labels,mode))return 'Unknown agreement';
  const p=b.partners[id];
  if(p?.hurt)return 'Talk about what happened first';
  if(st.charm<60)return 'Needs 60 charm';
  if(st.mood<0)return 'Improve her mood first';
  const others=Object.entries(b.partners).filter(([key])=>key!==id);
  if(others.length && mode!=='poly')return 'Only polyamory allows multiple partners';
  if(others.some(([,v])=>v.mode!=='poly'))return 'Agree on polyamory with your current partner first';
  return '';
}
export function agree(b,id,mode,st){
  if(reason(b,id,mode,st))return false;
  b.partners[id]={mode};care(b,id);return true;
}
export function atRisk(b,id){
  return Object.keys(b.partners).filter(key=>key!==id && b.partners[key].mode==='exclusive');
}
export function encounter(b,id){
  const hurt=atRisk(b,id);
  for(const key of hurt){
    const st=b.npcs[key];
    st.charm=Math.max(0,st.charm-25);
    st.mood=Math.max(-100,st.mood-30);
    b.partners[key].hurt=id;
  }
  care(b,id);
  return hurt;
}
export function apologize(b,id){
  if(!b.partners[id]?.hurt)return false;
  delete b.partners[id].hurt;
  return true;
}
