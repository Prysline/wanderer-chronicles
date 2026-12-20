'use strict';
const {clockFixture,setFixtureDay}=require('./clock-fixture.cjs');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const copy=x=>JSON.parse(JSON.stringify(x));
// Exact historical visitor lifecycle fixtures are isolated; long runs use current NPC scheduling.
function engine(initial,liveNpc=false){
  const memory=new Map(),app={innerHTML:''};
  if(initial)memory.set('wanderer_sandbox_v5',JSON.stringify(initial));
  const ctx=vm.createContext({document:{getElementById:()=>app},localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)},confirm:()=>true});
  vm.runInContext(source,ctx);if(!liveNpc)vm.runInContext('CONFIG.minuteLife.npcEnabled=false',ctx);
  return {ctx,app,memory,state:()=>copy(vm.runInContext('s',ctx)),raw:()=>vm.runInContext('s',ctx)};
}
const e=engine(),c=e.ctx;
c.newGame('訪客測試','12345');const initial=e.state();
assert.equal(initial.npcs.length,10);assert.equal(initial.nextCharacterId,12);
assert(c.valid(initial));c.render();assert.deepEqual(e.state(),initial);
c.advanceWorldDay();const arrived=e.state(),first=arrived.npcs.find(c.isVisitor);
assert.equal(first.id,12);assert.equal(first.loc,0);assert.equal(first.visitorUntil,arrived.day+3);assert.deepEqual(first.cargo,[0,0]);assert.equal(arrived.nextCharacterId,13);
c.render();c.save();assert.deepEqual(e.state(),arrived);assert.deepEqual(engine(arrived).state(),arrived);
const resumed=engine(arrived);for(let i=0;i<10;i++){c.advanceWorldDay();resumed.ctx.advanceWorldDay();assert.deepEqual(e.state(),resumed.state());assert(c.valid(e.raw()));}
assert(!e.state().npcs.some(n=>n.id===first.id));assert(e.state().nextCharacterId>first.id);
const d=engine(arrived),world=d.raw(),v=world.npcs.find(d.ctx.isVisitor);v.gold=77;v.cargo=[2,1];setFixtureDay(world,v.visitorUntil);const before=copy({towns:world.towns,player:world.player,quests:world.quests,nextCharacterId:world.nextCharacterId});d.ctx.expireVisitors();
assert(!world.npcs.some(n=>n.id===v.id));assert.deepEqual(copy({towns:world.towns,player:world.player,quests:world.quests,nextCharacterId:world.nextCharacterId}),before);assert.deepEqual(copy((({gold,food,herb})=>({gold,food,herb}))(world.log[0].a)),{gold:77,food:2,herb:1});
const bad=[x=>x.npcs.find(c.isVisitor).visitorUntil=x.day-1,x=>x.npcs.find(c.isVisitor).visitorUntil=x.day+4,x=>x.npcs.find(c.isVisitor).visitorUntil='5',x=>x.npcs.find(c.isVisitor).id=x.player.id,x=>delete x.npcs.find(c.isVisitor).visitorUntil,x=>{for(let i=0;i<4;i++)x.npcs.push({...x.npcs.find(c.isVisitor),id:x.nextCharacterId++})}];
for(const mutate of bad){const x=copy(arrived);mutate(x);assert(!c.valid(x));}
const dead=engine(arrived),ds=dead.raw();setFixtureDay(ds,ds.npcs.find(dead.ctx.isVisitor).visitorUntil-1);ds.player.hp=1;ds.player.food=0;ds.player.satiety=0;dead.ctx.tick();assert(ds.dead);assert(dead.ctx.valid(ds)); // Minute starvation stops world time at death, before any later boundary.
// C: real core follows, freezes, reuses identity and resources, then releases.
const f=engine(arrived),fc=f.ctx,fw=f.raw();
const originalVisitor=fw.npcs.find(fc.isVisitor),fid=originalVisitor.id;
const beforeFollow=f.state();
fc.toggleFollow(fid);
assert.equal(fw.npcs.find(n=>n.id===fid).followed,true);
const followed=f.state();delete followed.npcs.find(n=>n.id===fid).followed;
assert.deepEqual(followed,beforeFollow,'following must not advance time, RNG, or resources');
const frozen=copy(originalVisitor);frozen.gold=77;frozen.cargo=[2,1];frozen.wins=9;frozen.food=2;
Object.assign(originalVisitor,frozen);
setFixtureDay(fw,originalVisitor.visitorUntil);
const worldBefore=copy({towns:fw.towns,player:fw.player,quests:fw.quests,nextCharacterId:fw.nextCharacterId});
fc.expireVisitors();
assert.deepEqual(copy(fw.dormantVisitors[0]),frozen);
assert(!fw.npcs.some(n=>n.id===fid));assert.equal(fc.retainedCount(),1);
assert.deepEqual(copy({towns:fw.towns,player:fw.player,quests:fw.quests,nextCharacterId:fw.nextCharacterId}),worldBefore);
assert(fc.valid(fw));assert.deepEqual(engine(f.state()).state(),f.state());
const dormantState=f.state();
const reunion=engine(dormantState),rc=reunion.ctx,rw=reunion.raw();
vm.runInContext('CONFIG.visitor.reunionChance=1',rc);
assert(!rc.eligibleForReunion(rw.dormantVisitors[0],frozen.loc));
setFixtureDay(rw,rw.day+2);assert(rc.eligibleForReunion(rw.dormantVisitors[0],frozen.loc));
const other=(frozen.loc===0?4:0);
assert(!rc.eligibleForReunion(rw.dormantVisitors[0],other));
setFixtureDay(rw,rw.day+2);rw.player.loc=other;
rw.npcs=rw.npcs.filter(n=>!rc.isVisitor(n));
const nextBefore=rw.nextCharacterId;
rc.spawnVisitor();
const returned=rw.npcs.find(n=>n.id===fid);
assert(returned);assert.equal(returned.loc,other);assert.equal(returned.visitorUntil,rw.day+3);assert.equal(rw.nextCharacterId,nextBefore);assert.equal(rc.retainedCount(),1);
for(const k of ['id','name','role','bold','gold','cargo','wins','food','followed'])assert.deepEqual(copy(returned[k]),copy(frozen[k]));
assert.deepEqual(copy(returned.ability??null),copy(frozen.ability??null));
assert.deepEqual(copy(returned.gear),copy(frozen.gear));
assert.equal((rw.dormantVisitors||[]).length,0);assert(rc.valid(rw));
rc.toggleFollow(fid);assert.equal(rc.retainedCount(),0);assert(rw.npcs.some(n=>n.id===fid));
setFixtureDay(rw,returned.visitorUntil);rc.expireVisitors();assert(!rw.npcs.some(n=>n.id===fid));assert(!rw.dormantVisitors);
const frozenDays=engine(dormantState),fdc=frozenDays.ctx;
vm.runInContext('CONFIG.visitor.reunionChance=0',fdc);
for(let i=0;i<7;i++){fdc.advanceWorldDay();assert.deepEqual(frozenDays.state().dormantVisitors,[frozen]);assert(fdc.valid(frozenDays.raw()));}
const remove=engine(dormantState),uc=remove.ctx;
uc.confirm=()=>false;uc.toggleFollow(fid);assert.deepEqual(remove.state(),dormantState);
uc.confirm=()=>true;uc.toggleFollow(fid);assert.equal(uc.retainedCount(),0);assert(!remove.raw().dormantVisitors);
assert.equal(remove.raw().nextCharacterId,dormantState.nextCharacterId);
// Capacity counts retained visitors, not residents; full roster never evicts.
const full=engine(arrived),fullw=full.raw(),fullc=full.ctx;
setFixtureDay(fullw,fullw.day+0);fullw.dormantVisitors=Array.from({length:20},()=>({...copy(frozen),id:fullw.nextCharacterId++,visitorUntil:fullw.day,gear:{items:[],slots:{weapon:null,armor:null,tool:null}}}));
assert(fullc.valid(fullw));const fullBefore=full.state();let warned=false;fullc.alert=()=>{warned=true};
fullc.toggleFollow(first.id);assert(warned);assert.deepEqual(full.state(),fullBefore);
fullc.toggleFollow(fullw.npcs[0].id);assert.equal(fullc.retainedCount(),20);assert(fullw.npcs[0].followed);
fullc.toggleFollow(fullw.npcs[0].id);assert.deepEqual(full.state(),fullBefore);
fullc.toggleFollow(fullw.dormantVisitors[0].id);fullc.toggleFollow(first.id);assert.equal(fullc.retainedCount(),20);assert(fullc.valid(fullw));
const badC=[x=>x.dormantVisitors=null,x=>x.dormantVisitors=[null],x=>x.dormantVisitors[0].id=x.player.id,x=>x.dormantVisitors.push(copy(x.dormantVisitors[0])),x=>x.dormantVisitors[0].visitorUntil=x.day+1,x=>delete x.dormantVisitors[0].followed,x=>x.dormantVisitors[0].gold=-1,x=>x.npcs[0].followed='yes',x=>{x.dormantVisitors=Array.from({length:21},()=>({...copy(frozen),id:x.nextCharacterId++,visitorUntil:x.day}))}];
for(const mutate of badC){const x=copy(dormantState);mutate(x);assert(!fc.valid(x));}
const deterministic=engine(dormantState),again=engine(dormantState);
for(let i=0;i<40;i++){deterministic.ctx.advanceWorldDay();again.ctx.advanceWorldDay();assert.deepEqual(deterministic.state(),again.state());assert(deterministic.ctx.valid(deterministic.raw()));}
console.log('PASS: follow, frozen assets, reunion eligibility, identity reuse, capacity, removal, malformed C states and deterministic resume');
let acted=false,peak=0,seen=new Set(initial.npcs.map(n=>n.id)),last=12;
for(const seed of [1,42,12345,20261208,4294967295]){
  const t=engine(undefined,true);t.ctx.newGame('測試',String(seed));seen=new Set(t.state().npcs.map(n=>n.id));last=12;
  for(let day=0;day<365;day++){
    const prior=t.state();t.raw().player.loc=day%5;t.ctx.advanceWorldDay();const now=t.state();assert(t.ctx.valid(now));const vs=now.npcs.filter(t.ctx.isVisitor);peak=Math.max(peak,vs.length);assert(vs.length<=4);
    assert(now.nextCharacterId>=last);last=now.nextCharacterId;
    for(const n of vs){const prev=prior.npcs.find(x=>x.id===n.id);if(prev){assert.equal(n.visitorUntil,prev.visitorUntil);if(n.gold!==prev.gold||n.wins!==prev.wins||JSON.stringify(n.cargo)!==JSON.stringify(prev.cargo))acted=true;}else{assert(!seen.has(n.id));seen.add(n.id);}}
    assert.deepEqual(now.npcs.filter(n=>!t.ctx.isVisitor(n)).map(n=>n.id),initial.npcs.map(n=>n.id));
  }
}
assert(acted,'visitors must have actual economic/world actions');console.log('PASS: visitor lifecycle, stable IDs, no refresh, external departure, 6 invalid saves, death-day validity, deterministic resume, five 365-day runs; max active '+peak);
