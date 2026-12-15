'use strict';
const {clockFixture,setFixtureDay}=require('./clock-fixture.cjs');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const copy=x=>JSON.parse(JSON.stringify(x));
// Focused legacy daily assertions isolate the old NPC/market rules; long runs use the actual default.
function engine(seed=12345,initial,liveNpc=false){
 const mem=new Map(initial?[['wanderer_sandbox_v5',JSON.stringify(initial)]]:[]),app={innerHTML:''};
 const c=vm.createContext({document:{getElementById:()=>app},localStorage:{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)},confirm:()=>true,alert:()=>{}});
 vm.runInContext(liveNpc?source:source.replace("try{let x=JSON.parse(localStorage.getItem(KEY));","CONFIG.minuteLife.npcEnabled=false;try{let x=JSON.parse(localStorage.getItem(KEY));"),c);if(!initial)c.newGame('裝備測試',String(seed));
 return {c,s:()=>vm.runInContext('s',c),E:vm.runInContext('Equipment',c),app};
}
const e=engine(),{c,E}=e,w=e.s();
assert(c.valid(w));assert.equal(c.gearBonus(w.player,'attack'),2);
assert(e.app.innerHTML.includes('裝備市集與維修'));assert(c.personInfoMarkup(w.player).includes('person-gear-tab'));
const view=copy(w);c.render();c.gearActorView(w.player);assert.deepEqual(copy(w),view);
const id=w.equipment.markets[0].find(i=>i.type==='huntingKnife').id;
assert(c.playerGearAction('buy',id));assert(c.playerGearAction('equip',id));
const knife=w.player.gear.items.find(i=>i.id===id),food=w.player.food;
c.gather(0);assert.equal(w.player.food,food+1);assert.equal(knife.durability,100);assert.equal(knife.lifeWearUnits,12000);c.gather(0);assert.equal(w.player.food,food+3);assert.equal(knife.durability,92);
const sword=w.player.gear.items.find(i=>i.type==='sword');
c.startBattle(false);assert(!c.playerGearAction('unequip','weapon'));const hp=w.battle.hp;
c.attack();assert.equal(sword.durability,96);assert(!w.battle||w.battle.hp<hp);assert(c.valid(w));
const resumed=engine(0,copy(w));assert.deepEqual(copy(resumed.s()),copy(w));
// Synthetic D second-batch save produced by the actual main 69a9726 game, not a player save.
const old=clockFixture(JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/v0.2-d-equipment-save.json'),'utf8')));
assert(old.player.ability&&old.dormantVisitors.length&&old.npcs.some(c.isVisitor));assert(c.valid(old));
const legacy=engine(0,old);assert.deepEqual(copy(legacy.s()),old);const preview=copy(legacy.c.gearWorldView());assert.deepEqual(copy(legacy.s()),old);
assert(legacy.c.playerGearAction('buy',preview.equipment.markets[old.player.loc][0].id));
assert(legacy.c.valid(legacy.s()));assert.equal(legacy.s().r,old.r);assert.equal(legacy.s().day,old.day);
for(const k of ['id','loc','hp','maxhp','food','herb','rep','level','xp'])assert.equal(legacy.s().player[k],old.player[k]);
for(const k of ['towns','quests','nextCharacterId','seed','battle'])assert.deepEqual(copy(legacy.s()[k]),old[k]);
for(const n of [...legacy.s().npcs,...legacy.s().dormantVisitors]){
 const previous=[...old.npcs,...old.dormantVisitors].find(x=>x.id===n.id),projected=copy(n);delete projected.gear;assert.deepEqual(projected,previous);
}
const once=copy(legacy.s());const legacyReload=engine(0,once);assert.deepEqual(copy(legacyReload.s()),once);
const combat=engine(),cw=combat.s(),cc=combat.c;
cw.player.gold=1000;const armor=cw.equipment.markets[0].find(i=>i.type==='armor').id;
assert(cc.playerGearAction('buy',armor)&&cc.playerGearAction('equip',armor));
const armorItem=cw.player.gear.items.find(i=>i.id===armor);
vm.runInContext('CONFIG.equipment.dropChance=1',cc);cc.startBattle(false);cc.attack();assert.equal(armorItem.durability,96);
cw.player.hp=cw.player.maxhp;cw.battle.hp=1;const beforeDrop=cw.player.gear.items.length;
cc.attack();assert(!cw.battle);assert.equal(cw.player.gear.items.length,beforeDrop+1);
const afterDrop=copy(cw);cc.attack();assert.deepEqual(copy(cw),afterDrop);assert(cc.valid(cw));
for(const [type,action] of [['herbKnife','herb'],['workTool','work']]){
 const z=engine(),zw=z.s(),zc=z.c,item=zw.equipment.markets[0].find(i=>i.type===type),id=item.id;
 assert(zc.playerGearAction('buy',id)&&zc.playerGearAction('equip',id));
 const before=copy(zw.player),wage=zc.workWage(0);
 if(action==='herb'){zc.gather(1);assert.equal(zw.player.herb,before.herb+2)}
 else{zc.townWork();const nextWage=zc.workWage(0);zc.townWork();assert.equal(zw.player.gold,before.gold+wage+nextWage+2)}
 assert.equal(item.durability,92);assert(zc.valid(zw));
}
const life=engine(),l=life.s();life.c.advanceWorldDay();const visitor=l.npcs.find(life.c.isVisitor);life.c.toggleFollow(visitor.id);
while(l.day<visitor.visitorUntil-1)life.c.advanceWorldDay();
const frozen=copy(visitor.gear);life.c.advanceWorldDay();const d=l.dormantVisitors.find(n=>n.id===visitor.id);assert(d);assert.deepEqual(copy(d.gear),frozen);
const config=vm.runInContext('CONFIG',life.c);config.visitor.reunionChance=0;for(let i=0;i<5;i++){life.c.advanceWorldDay();assert.deepEqual(copy(d.gear),frozen);assert(life.c.valid(l))}
const rows=[];for(const seed of [1,42,12345,20261208,4294967295]){
 const x=engine(seed,undefined,true),y=x.s();let maxItems=0;
 for(let i=0;i<365;i++){x.c.advanceWorldDay();assert(x.c.valid(y),'invalid world '+seed+'/'+y.day);maxItems=Math.max(maxItems,y.npcs.reduce((t,n)=>t+n.gear.items.length,0))}
 rows.push({seed,maxItems,day:y.day,nextId:y.equipment.nextId,market:y.equipment.markets.flat().length});
 const reload=engine(0,copy(y),true);for(let i=0;i<20;i++){x.c.advanceWorldDay();reload.c.advanceWorldDay();assert.deepEqual(copy(y),copy(reload.s()))}
}
console.log(JSON.stringify(rows));console.log('PASS: actual game equipment actions, synthetic v4 equipment initialization, combat and gathering wear, dormant state and 5 x 365-day validity');
