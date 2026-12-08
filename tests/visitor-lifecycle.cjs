'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const copy=x=>JSON.parse(JSON.stringify(x));
function engine(initial){
  const memory=new Map(),app={innerHTML:''};
  if(initial)memory.set('wanderer_sandbox_v2',JSON.stringify(initial));
  const ctx=vm.createContext({document:{getElementById:()=>app},localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)},confirm:()=>true});
  vm.runInContext(source,ctx);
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
const d=engine(arrived),world=d.raw(),v=world.npcs.find(d.ctx.isVisitor);v.gold=77;v.cargo=[2,1];world.day=v.visitorUntil;const before=copy({towns:world.towns,player:world.player,quests:world.quests,nextCharacterId:world.nextCharacterId});d.ctx.expireVisitors();
assert(!world.npcs.some(n=>n.id===v.id));assert.deepEqual(copy({towns:world.towns,player:world.player,quests:world.quests,nextCharacterId:world.nextCharacterId}),before);assert(world.log[0].t.includes('77 G、糧食 2、藥草 1'));
const bad=[x=>x.npcs.find(c.isVisitor).visitorUntil=x.day-1,x=>x.npcs.find(c.isVisitor).visitorUntil=x.day+4,x=>x.npcs.find(c.isVisitor).visitorUntil='5',x=>x.npcs.find(c.isVisitor).id=x.player.id,x=>delete x.npcs.find(c.isVisitor).visitorUntil,x=>{for(let i=0;i<4;i++)x.npcs.push({...x.npcs.find(c.isVisitor),id:x.nextCharacterId++})}];
for(const mutate of bad){const x=copy(arrived);mutate(x);assert(!c.valid(x));}
const dead=engine(arrived),ds=dead.raw();ds.day=ds.npcs.find(dead.ctx.isVisitor).visitorUntil-1;ds.player.hp=1;ds.player.food=0;dead.ctx.tick();assert(ds.dead);assert(dead.ctx.valid(ds)); // old death-day world-stop semantics
let acted=false,peak=0,seen=new Set(initial.npcs.map(n=>n.id)),last=12;
for(const seed of [1,42,12345,20261208,4294967295]){
  const t=engine();t.ctx.newGame('測試',String(seed));seen=new Set(t.state().npcs.map(n=>n.id));last=12;
  for(let day=0;day<365;day++){
    const prior=t.state();t.raw().player.loc=day%5;t.ctx.advanceWorldDay();const now=t.state();assert(t.ctx.valid(now));const vs=now.npcs.filter(t.ctx.isVisitor);peak=Math.max(peak,vs.length);assert(vs.length<=4);
    assert(now.nextCharacterId>=last);last=now.nextCharacterId;
    for(const n of vs){const prev=prior.npcs.find(x=>x.id===n.id);if(prev){assert.equal(n.visitorUntil,prev.visitorUntil);if(n.gold!==prev.gold||n.wins!==prev.wins||JSON.stringify(n.cargo)!==JSON.stringify(prev.cargo))acted=true;}else{assert(!seen.has(n.id));seen.add(n.id);}}
    assert.deepEqual(now.npcs.filter(n=>!t.ctx.isVisitor(n)).map(n=>n.id),initial.npcs.map(n=>n.id));
  }
}
assert(acted,'visitors must have actual economic/world actions');console.log('PASS: visitor lifecycle, stable IDs, no refresh, external departure, 6 invalid saves, death-day validity, deterministic resume, five 365-day runs; max active '+peak);
