'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=['config.js','economy.js','equipment.js','orders.js'].map(p=>fs.readFileSync(path.join(__dirname,'../src',p),'utf8')).join('')
  // Repairs and restocking with materials need whole towns: tests/materials.cjs covers them.
  .replace("RELEASE_MODEL='world-v27'","RELEASE_MODEL='bandit-v23'");
const ctx=vm.createContext({});
vm.runInContext(source,ctx);
const E=vm.runInContext('Equipment',ctx),copy=x=>JSON.parse(JSON.stringify(x));
const make=()=>({day:1,r:123,player:{id:1,loc:0,gold:1000},npcs:[{id:2,role:'hunter',loc:0,gold:100}],dormantVisitors:[{id:3,role:'mercenary',loc:0,gold:100}],towns:[{},{}],battle:null,dead:false});
const w=make(),p=w.player,n=w.npcs[0],d=w.dormantVisitors[0];
assert(E.valid(w));assert(E.initialize(w));assert(E.valid(w));assert.equal(w.r,123);
const initialized=copy(w),other=make();assert(E.initialize(other));assert.deepEqual(copy(other),initialized);
assert(E.initialize(w));assert.deepEqual(copy(w),initialized);
assert.equal(E.bonus(p,'attack'),2);assert.equal(E.bonus(n,'herb'),1);assert.equal(E.bonus(d,'attack'),2);
const broken=copy(w);delete broken.player.gear;assert(!E.valid(broken));
const half=make();half.player.gear={};assert(!E.valid(half));assert(!E.initialize(half));
const item=w.equipment.markets[0].find(i=>i.type==='armor'),id=item.id,initialGold=p.gold;
assert(!E.buy(w,p,id,initialGold));assert(E.buy(w,p,id));assert(p.gear.items.includes(item));
assert(!w.equipment.markets[0].includes(item));assert(!E.buy(w,n,id));assert(E.equip(w,p,id));
assert.equal(E.bonus(p,'defend'),1);assert.equal(E.wear(w,p,'food'),null);assert.equal(item.durability,100);
assert(E.unequip(w,p,'armor'));assert.equal(E.bonus(p,'defend'),0);assert(E.equip(w,p,id));
w.battle={};assert(!E.unequip(w,p,'armor'));assert(!E.sell(w,p,id));w.battle=null;
for(let j=0;j<25;j++)E.wear(w,p,'defend');
assert.equal(item.durability,0);assert.equal(E.bonus(p,'defend'),0);
assert(E.repair(w,p,id));assert.equal(item.maxDurability,90);assert.equal(item.durability,90);assert(!E.repair(w,p,id));
assert(E.sell(w,p,id));assert(w.equipment.markets[0].includes(item));assert.equal(p.gear.slots.armor,null);
assert(p.gold<initialGold);assert(E.buy(w,n,id));assert(n.gear.items.includes(item));assert(E.valid(w));
const dormantBefore=copy(d);assert.equal(E.wear(w,d,'attack'),null);assert(!E.buy(w,d,id));assert.deepEqual(copy(d),dormantBefore);
const dup=copy(w);dup.player.gear.items.push({...dup.npcs[0].gear.items[0]});assert(!E.valid(dup));
const foreign=copy(w);foreign.player.gear.slots.tool=foreign.npcs[0].gear.items[0].id;assert(!E.valid(foreign));
const overflow=copy(w);overflow.player.gear.items[0].durability=101;assert(!E.valid(overflow));
const wrongSlot=copy(w);wrongSlot.player.gear.slots.tool=wrongSlot.player.gear.items[0].id;assert(!E.valid(wrongSlot));
const tool=E.grant(w,n,'workTool');assert(tool);assert(E.equip(w,n,tool.id));assert.equal(E.bonus(n,'herb'),0);assert.equal(E.bonus(n,'work'),2);
const sword=p.gear.items.find(i=>i.type==='sword'),swordId=sword.id;
for(let max=100;max>=10;max-=10){
  while(sword.durability>0)E.wear(w,p,'attack');
  if(max>10){assert(E.repair(w,p,swordId));assert.equal(sword.maxDurability,max-10)}
}
assert(!p.gear.items.some(i=>i.id===swordId));assert.equal(p.gear.slots.weapon,null);assert(E.valid(w));
const replacement=E.grant(w,p,'sword');assert(replacement.id>swordId);assert(E.valid(w));
const visitor={id:4,role:'mercenary',loc:1,gold:100};w.npcs.push(visitor);assert(E.initializeActor(w,visitor));assert(!E.initializeActor(w,visitor));assert(E.valid(w));
w.day=5;const previousNext=w.equipment.nextId;assert(E.restock(w)>0);assert(w.equipment.nextId>previousNext);assert.equal(E.restock(w),0);
assert(E.valid(w));assert(E.valid(copy(w)));assert.equal(w.r,123);
// A funded gear obligation must be the actual live contract and pay only once.
const fund=make();assert(E.initialize(fund));const carrier=fund.player,issuer=fund.npcs[0];
const sword2=carrier.gear.items[0],reward=15;
issuer.gold-=reward;
const obligation={id:1,kind:'gear',type:sword2.type,issuer:issuer.id,carrier:carrier.id,reward,escrow:reward,until:fund.day+1};
fund.personalQuests=[obligation];
const beforeFund=copy(fund),sumGold=carrier.gold+issuer.gold+obligation.escrow;
assert(!E.transfer(fund,carrier,issuer,sword2.id,reward,0,true));
assert(!E.transfer(fund,carrier,issuer,sword2.id,reward,0,{...obligation}));
assert(!E.transfer(fund,carrier,issuer,sword2.id,reward-1,0,obligation));
assert.deepEqual(copy(fund),beforeFund);
assert(E.transfer(fund,carrier,issuer,sword2.id,reward,0,obligation));
assert.equal(obligation.escrow,0);assert.equal(carrier.gold+issuer.gold,sumGold);
assert(issuer.gear.items.includes(sword2));assert(!carrier.gear.items.includes(sword2));assert.equal(carrier.gear.slots.weapon,null);
const afterFund=copy(fund);assert(!E.transfer(fund,carrier,issuer,sword2.id,reward,0,obligation));assert.deepEqual(copy(fund),afterFund);assert(E.valid(fund));
console.log('PASS: equipment core identity, ownership, trade, repair, retirement, restock and optional state validation');
