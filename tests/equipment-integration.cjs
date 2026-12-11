'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const copy=x=>JSON.parse(JSON.stringify(x));
function engine(seed=12345,initial){
 const mem=new Map(initial?[['wanderer_sandbox_v2',JSON.stringify(initial)]]:[]),app={innerHTML:''};
 const c=vm.createContext({document:{getElementById:()=>app},localStorage:{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)},confirm:()=>true,alert:()=>{}});
 vm.runInContext(source,c);if(!initial)c.newGame('裝備測試',String(seed));
 return {c,s:()=>vm.runInContext('s',c),E:vm.runInContext('Equipment',c),app};
}
const e=engine(),{c,E}=e,w=e.s();
assert(c.valid(w));assert.equal(c.gearBonus(w.player,'attack'),2);
assert(e.app.innerHTML.includes('裝備市集與維修'));assert(c.personInfoMarkup(w.player).includes('person-gear-tab'));
const view=copy(w);c.render();c.gearActorView(w.player);assert.deepEqual(copy(w),view);
const id=w.equipment.markets[0].find(i=>i.type==='huntingKnife').id;
assert(c.playerGearAction('buy',id));assert(c.playerGearAction('equip',id));
const knife=w.player.gear.items.find(i=>i.id===id),food=w.player.food;
c.gather(0);assert.equal(w.player.food,food+2);assert.equal(knife.durability,92);
const sword=w.player.gear.items.find(i=>i.type==='sword');
c.startBattle(false);assert(!c.playerGearAction('unequip','weapon'));const hp=w.battle.hp;
c.attack();assert.equal(sword.durability,96);assert(!w.battle||w.battle.hp<hp);assert(c.valid(w));
const resumed=engine(0,copy(w));assert.deepEqual(copy(resumed.s()),copy(w));
const old=copy(view);delete old.equipment;for(const n of [old.player,...old.npcs,...(old.dormantVisitors||[])])delete n.gear;
const legacy=engine(0,old);assert.deepEqual(copy(legacy.s()),old);const preview=copy(legacy.c.gearWorldView());assert.deepEqual(copy(legacy.s()),old);
assert(legacy.c.playerGearAction('buy',preview.equipment.markets[0][0].id));
assert(legacy.c.valid(legacy.s()));assert.equal(legacy.s().r,old.r);assert.equal(legacy.s().day,old.day);
const life=engine(),l=life.s();life.c.advanceWorldDay();const visitor=l.npcs.find(life.c.isVisitor);life.c.toggleFollow(visitor.id);
while(l.day<visitor.visitorUntil-1)life.c.advanceWorldDay();
const frozen=copy(visitor.gear);life.c.advanceWorldDay();const d=l.dormantVisitors.find(n=>n.id===visitor.id);assert(d);assert.deepEqual(copy(d.gear),frozen);
const config=vm.runInContext('CONFIG',life.c);config.visitor.reunionChance=0;for(let i=0;i<5;i++){life.c.advanceWorldDay();assert.deepEqual(copy(d.gear),frozen);assert(life.c.valid(l))}
const rows=[];for(const seed of [1,42,12345,20261208,4294967295]){
 const x=engine(seed),y=x.s();let maxItems=0;
 for(let i=0;i<365;i++){x.c.advanceWorldDay();assert(x.c.valid(y),'invalid world '+seed+'/'+y.day);maxItems=Math.max(maxItems,y.npcs.reduce((t,n)=>t+n.gear.items.length,0))}
 rows.push({seed,maxItems,day:y.day,nextId:y.equipment.nextId,market:y.equipment.markets.flat().length});
 const reload=engine(0,copy(y));for(let i=0;i<20;i++){x.c.advanceWorldDay();reload.c.advanceWorldDay();assert.deepEqual(copy(y),copy(reload.s()))}
}
console.log(JSON.stringify(rows));console.log('PASS: actual game equipment actions, old v2 initialization, combat and gathering wear, dormant state and 5 x 365-day validity');
