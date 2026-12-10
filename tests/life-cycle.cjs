'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const copy=x=>JSON.parse(JSON.stringify(x));
function engine(seed=12345,initial){
  const mem=new Map(initial?[['wanderer_sandbox_v2',JSON.stringify(initial)]]:[]);
  const c=vm.createContext({document:{getElementById:()=>({innerHTML:''})},localStorage:{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)},confirm:()=>true});
  vm.runInContext(src,c);
  if(!initial)c.newGame('生活測試',String(seed));
  return {c,s:vm.runInContext('s',c),config:vm.runInContext('CONFIG',c)};
}
const {c,s,config}=engine();
const old=copy(s);assert(c.valid(old));assert.deepEqual(copy(engine(0,old).s),old);
const first=copy(s.player);c.gather(0);assert.equal(s.day,2);assert.equal(s.player.food,first.food+config.life.gatherFood-1);
const food=s.player.food;c.gather(1);assert.equal(s.day,3);assert.equal(s.player.food,food-1);assert.equal(s.player.herb,first.herb+config.life.gatherHerb);
s.player.food=0;s.player.hp=1;c.gather(0);assert(!s.dead);assert.equal(s.player.food,1);
const {c:w,s:ws}=engine(12345);const town=ws.towns[0],gold=ws.player.gold,stock=town.stock[0],day=ws.day,wage=w.workWage(0);
assert(w.workAvailable(0));assert.equal(w.performTownWork(ws.player),wage);assert.equal(ws.player.gold,gold+wage);assert.equal(town.stock[0],stock+config.life.workOutput);assert.equal(town.workDay,day);assert(!w.workAvailable(0));assert.equal(w.performTownWork(ws.player),0);
const frozen=copy(ws);w.render();w.save();assert.deepEqual(copy(ws),frozen);const reload=engine(0,frozen);assert(!reload.c.workAvailable(0));reload.c.townWork();assert.deepEqual(copy(reload.s),frozen);
w.advanceWorldDay();assert(w.valid(ws));
const {c:nc,s:ns}=engine();const n=ns.npcs[0];n.loc=0;n.food=0;n.gold=100;ns.towns[0].stock[0]=10;const cargo=copy(n.cargo),money=n.gold;assert(nc.npcProvision(n));assert.equal(n.food,config.life.npcReserve-1);assert.equal(ns.towns[0].stock[0],10-config.life.npcReserve);assert(n.gold<money);assert.deepEqual(copy(n.cargo),cargo);assert(!nc.npcProvision(n));assert.equal(n.food,1);
n.food=0;n.gold=0;ns.towns[0].stock[0]=10;delete ns.towns[0].workDay;assert(nc.npcProvision(n));assert.equal(n.action,'城鎮工作並補給');assert.equal(ns.towns[0].workDay,ns.day);assert(n.gold>=0);
n.food=0;n.gold=0;ns.towns[0].stock[0]=0;assert(nc.npcProvision(n));assert.equal(n.action,'採集自用糧食');assert.equal(n.food,1);
const battle=engine();battle.c.startBattle(false);const before=copy(battle.s);battle.c.gather(0);battle.c.townWork();assert.deepEqual(copy(battle.s),before);
const save=copy(ns);for(const bad of [x=>x.npcs[0].food=-1,x=>x.npcs[0].food=null,x=>x.towns[0].workDay=x.day+1]){const v=copy(save);bad(v);assert(!nc.valid(v))}
let reports=[];
for(const seed of [1,42,12345,20261208,4294967295]){
 const e=engine(seed),a=e.s;let empty=0,full=0,jobs=0,provision=0;
 for(let i=0;i<365;i++){e.c.advanceWorldDay();assert(e.c.valid(a));for(const t of a.towns){empty+=Number(t.stock[0]===0);full+=Number(t.stock[0]===config.market.stockCap);jobs+=Number(t.workDay===a.day)}provision+=a.npcs.filter(n=>/購買自用糧食|城鎮工作並補給|採集自用糧食/.test(n.action)).length}
 assert(provision>0);assert(empty<365*a.towns.length,'all markets empty every day');reports.push({seed,emptyTownDays:empty,fullTownDays:full,npcWorkDays:jobs,provisionDays:provision});
 const resumed=engine(seed,copy(a));for(let i=0;i<30;i++){e.c.advanceWorldDay();resumed.c.advanceWorldDay();assert.deepEqual(copy(a),copy(resumed.s))}
}
const g=engine(1);for(let i=0;i<90;i++)g.c.gather(0);assert(!g.s.dead);assert.equal(g.s.day,91);
const labor=engine(1);let jobs=0;for(let i=0;i<90;i++){const {c,s}=labor;if(s.player.food<2&&s.towns[s.player.loc].stock[0]>0&&s.player.gold>=c.price(s.player.loc,0))c.trade(0,true);if(s.player.food===0)c.gather(0);else if(c.workAvailable(s.player.loc)){c.townWork();jobs++}else c.gather(0)}assert(!labor.s.dead&&jobs>0);assert(labor.c.valid(labor.s));
const out={world:reports,gather90:{food:g.s.player.food,alive:!g.s.dead},labor90:{jobs,gold:labor.s.player.gold,alive:!labor.s.dead}};
fs.mkdirSync(path.join(__dirname,'../acceptance-results'),{recursive:true});fs.writeFileSync(path.join(__dirname,'../acceptance-results/life-cycle.json'),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out));console.log('PASS: life actions, shared work limit, NPC personal rations, old saves, deterministic continuation and 90-day living policies');
