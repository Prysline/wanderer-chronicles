'use strict';
const {clockFixture,setFixtureDay}=require('./clock-fixture.cjs');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const copy=x=>JSON.parse(JSON.stringify(x));
// Focused legacy daily assertions isolate the old NPC/market rules; long runs use the actual default.
function engine(seed=12345,initial,liveNpc=false){
  const mem=new Map(initial?[['wanderer_sandbox_v5',JSON.stringify(initial)]]:[]),app={innerHTML:''};
  const c=vm.createContext({document:{getElementById:()=>app},localStorage:{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)},confirm:()=>true});
  vm.runInContext(liveNpc?source:source.replace("try{let x=JSON.parse(localStorage.getItem(KEY));","CONFIG.minuteLife.npcEnabled=false;try{let x=JSON.parse(localStorage.getItem(KEY));"),c);if(!initial)c.newGame('能力測試',String(seed));
  return {c,s:vm.runInContext('s',c),config:vm.runInContext('CONFIG',c),app};
}
const first=engine(),{c,s,config}=first,a=config.ability,initial=copy(c.abilitiesFor(s.player));
assert.equal(s.player.ability,undefined);assert.equal(initial.attrs.length,6);assert.equal(initial.skills.length,5);
const raw=copy(s);c.render();assert.deepEqual(copy(s),raw);assert(first.app.innerHTML.includes('id="person-dialog"')&&first.app.innerHTML.includes('openPerson('+s.player.id+')'));
assert.deepEqual(copy(engine().s),raw);
for(const [role,k] of [['merchant',3],['hunter',2],['mercenary',0]]){
  const n=s.npcs.find(x=>x.role===role),v=c.abilitiesFor(n);assert(v.skills[k]>a.start);
  assert.deepEqual(copy(v),copy(engine().c.abilitiesFor(n)));
}
// Actual D-first-batch core at 0476219 produced this synthetic level-2, injured, active+dormant save.
// Optional missing profiles are deterministically interpreted without changing any old state or RNG.
const old=clockFixture(JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/v0.2-d-growth-save.json'),'utf8')));
assert(old.player.level>1&&old.player.hp<old.player.maxhp&&old.dormantVisitors.length&&old.npcs.some(c.isVisitor));
const resumed=engine(0,old);assert.deepEqual(copy(resumed.s),old);assert(resumed.c.valid(resumed.s));
assert.equal(resumed.c.attackBonus(resumed.s.player),old.player.level);
const oldProfile=copy(resumed.c.abilitiesFor(resumed.s.player));resumed.c.render();assert.deepEqual(copy(resumed.s),old);
assert.deepEqual(copy(resumed.c.abilitiesFor(resumed.s.player)),oldProfile);
resumed.c.gain(9999);assert.deepEqual(copy(resumed.s),old);
resumed.c.gather(0);resumed.c.gather(0);assert.equal(resumed.s.player.level,old.player.level);assert.equal(resumed.s.player.xp,old.player.xp);assert.equal(resumed.s.player.maxhp,old.player.maxhp);
assert.equal(resumed.s.player.ability.attackBase,old.player.level);
assert.equal(resumed.c.attackBonus(resumed.s.player),old.player.level);assert(resumed.c.valid(resumed.s));
const snapshot=copy(resumed.s),again=engine(0,snapshot);
for(let i=0;i<30;i++){resumed.c.advanceWorldDay();again.c.advanceWorldDay();assert.deepEqual(copy(resumed.s),copy(again.s));assert(resumed.c.valid(resumed.s))}
// Effective gathering: only skill and its associated stats grow; no level/HP awards.
const g=engine(1);g.c.gather(0);assert.equal(g.s.player.ability,undefined);g.c.gather(0);const v=g.s.player.ability;
assert(v.skills[2]>a.start&&v.attrs[4]>a.start&&v.attrs[2]>a.start);
assert.equal(v.attrs[0],a.start);assert.equal(v.attrs[1],a.start);assert.equal(v.attrs[3],a.start);assert.equal(v.attrs[5],a.start);
assert.equal(v.skills[0],a.start);assert.equal(v.day,1);assert.equal(g.s.player.level,1);assert.equal(g.s.player.xp,0);
const traded=engine();const funds=traded.s.player.gold;traded.c.trade(0,true);traded.c.trade(0,false);
assert(traded.s.player.gold<funds);assert.equal(traded.s.player.ability.uses[3],a.dailyUses);
const quota=copy(traded.s.player.ability);
for(let i=0;i<6;i++){traded.c.trade(0,true);traded.c.trade(0,false)}
assert.deepEqual(copy(traded.s.player.ability),quota);
const reloaded=engine(0,copy(traded.s));reloaded.c.trade(0,true);reloaded.c.trade(0,false);assert.deepEqual(copy(reloaded.s.player.ability),quota);
traded.s.player.gold=0;const denied=copy(traded.s);traded.c.trade(0,true);assert.deepEqual(copy(traded.s),denied);
traded.c.advanceWorldDay();traded.s.player.gold=60;traded.c.trade(0,true);assert.equal(traded.s.player.ability.uses[3],1);
assert(traded.s.player.ability.skills[3]>quota.skills[3]);
const wages=engine();assert(wages.c.workAvailable(0));const wage=wages.c.workWage(0);wages.c.townWork();wages.c.townWork();
assert(wages.s.player.ability.skills[4]>a.start&&wages.s.player.ability.attrs[0]>a.start);
assert(wages.s.player.gold>=60+wage);
const noJob=engine();noJob.s.towns[0].stock[0]=30;const frozen=copy(noJob.s);noJob.c.townWork();assert.deepEqual(copy(noJob.s),frozen);
const fight=engine(20261208);fight.c.hunt();assert(fight.s.battle);fight.c.attack();
assert(fight.s.player.ability.skills[0]>a.start&&fight.s.player.ability.skills[1]>a.start);
const oldXP=fight.s.player.xp,oldLevel=fight.s.player.level,oldHPMax=fight.s.player.maxhp;
for(let i=0;i<20&&fight.s.battle;i++)fight.c.attack();
assert(!fight.s.battle);assert.equal(fight.s.player.xp,oldXP);assert.equal(fight.s.player.level,oldLevel);assert.equal(fight.s.player.maxhp,oldHPMax);
// High scores change real outcomes, and premium never enables same-city instant profit at any stock threshold.
const strong=engine();strong.c.trainAbility(strong.s.player,'trade');
const profile=strong.s.player.ability;profile.attrs.fill(a.cap);profile.skills.fill(a.cap);
assert(strong.c.attackBonus(strong.s.player)>first.c.attackBonus(s.player));
assert(strong.c.defenseBonus(strong.s.player)>0);
assert(strong.c.workWage(0)>first.c.workWage(0));
assert(strong.c.gatherYield(0)>first.c.gatherYield(0));
let bonusHerbs=0,premium=0;
for(let i=0;i<a.herbBonusPeriod;i++){bonusHerbs+=strong.c.gatherYield(1)-config.life.gatherHerb;setFixtureDay(strong.s,strong.s.day+1)}
assert.equal(bonusHerbs,1);
for(let i=0;i<5;i++)for(let k=0;k<2;k++)for(let stock=1;stock<=config.market.stockCap;stock++){
  strong.s.towns[i].stock[k]=stock;
  const buy=strong.c.price(i,k);strong.s.towns[i].stock[k]--;
  const sell=strong.c.salePriceFor(strong.s.player,i,k);
  assert(sell<buy,'instant roundtrip at '+i+'/'+k+'/'+stock);
  premium+=Number(sell>strong.c.sellPrice(i,k));
}
assert(premium>0);assert(strong.c.valid(strong.s));
const low=first.c.abilityIncrement(a.start,a.skillGain),high=first.c.abilityIncrement(a.cap-10,a.skillGain);
assert(low>high);assert.equal(first.c.abilityIncrement(a.cap,a.skillGain),0);
strong.c.trainAbility(strong.s.player,'food');assert(profile.attrs.every(x=>x===a.cap)&&profile.skills.every(x=>x===a.cap));
for(const mutate of [x=>x.player.ability=null,x=>x.player.ability.attrs.pop(),x=>x.player.ability.attrs[0]=a.cap+1,x=>x.player.ability.skills[0]=-1,x=>x.player.ability.skills[0]=2.5,x=>x.player.ability.day=x.day+1,x=>x.player.ability.uses[0]=a.dailyUses+1,x=>x.player.ability.gains[0]=1000,x=>x.player.ability.attackBase++]){const bad=copy(strong.s);mutate(bad);assert(!strong.c.valid(bad))}
const visitor=engine();visitor.c.advanceWorldDay();const who=visitor.s.npcs.find(visitor.c.isVisitor),id=who.id;
const arrival=copy(visitor.c.abilitiesFor(who));assert.equal(who.ability,undefined);
visitor.c.toggleFollow(id);visitor.c.advanceWorldDay();visitor.c.advanceWorldDay();
const beforeExit=copy(visitor.c.abilitiesFor(visitor.s.npcs.find(n=>n.id===id)));visitor.c.advanceWorldDay();
const sleeping=visitor.s.dormantVisitors.find(n=>n.id===id);assert.deepEqual(copy(visitor.c.abilitiesFor(sleeping)),beforeExit);
visitor.config.visitor.reunionChance=0;const sleepingRaw=copy(sleeping);
for(let i=0;i<5;i++){visitor.c.advanceWorldDay();assert.deepEqual(copy(visitor.s.dormantVisitors.find(n=>n.id===id)),sleepingRaw)}
// The existing lifecycle test checks a real reappearance and preservation of the optional ability data.
const world=[];
for(const seed of [1,42,12345,20261208,4294967295]){
 const e=engine(seed,undefined,true),w=e.s,start=w.npcs.map(n=>copy(e.c.abilitiesFor(n)));
 const tally={foodFull:0,foodEmpty:0,herbFull:0,herbEmpty:0,allFoodEmpty:0,allHerbEmpty:0,herbUses:0};
 for(let i=0;i<365;i++){
   e.c.advanceWorldDay();assert(e.c.valid(w),'invalid world '+seed+'/'+w.day);
   tally.allFoodEmpty+=Number(w.towns.every(t=>t.stock[0]===0));tally.allHerbEmpty+=Number(w.towns.every(t=>t.stock[1]===0));
   tally.herbUses+=w.log.filter(x=>x.day===w.day&&x.m==='journal.herb-used').length;
   for(const t of w.towns){tally.foodFull+=Number(t.stock[0]===e.c.marketCap(0));tally.foodEmpty+=Number(t.stock[0]===0);tally.herbFull+=Number(t.stock[1]===30);tally.herbEmpty+=Number(t.stock[1]===0)}
 }
 const residents=w.npcs.filter(n=>!e.c.isVisitor(n));
 for(const [role,k] of [['merchant',3],['hunter',2],['mercenary',0]])assert(residents.some((n,i)=>n.role===role&&e.c.abilitiesFor(n).skills[k]>start[i].skills[k]),role+' no growth');
 assert(tally.allFoodEmpty<365&&tally.allHerbEmpty<365);
 world.push({seed,...tally,residents:residents.map(n=>({id:n.id,role:n.role,gold:n.gold,attrs:e.c.abilitiesFor(n).attrs,skills:e.c.abilitiesFor(n).skills,wins:n.wins}))});
 const r=engine(0,copy(w),true);for(let i=0;i<30;i++){e.c.advanceWorldDay();r.c.advanceWorldDay();assert.deepEqual(copy(w),copy(r.s))}
}
const gather=engine(1);
for(let i=0;i<90;i++){gather.c.gather(0);assert(gather.c.valid(gather.s))}
assert(!gather.s.dead&&gather.s.worldMinute===480+90*120&&gather.s.player.ability.skills[2]>a.start);
const labor=engine(1);let jobs=0;
for(let i=0;i<90;i++){const {c,s}=labor;if(s.player.food<2&&s.towns[s.player.loc].stock[0]>0&&s.player.gold>=c.price(s.player.loc,0))c.trade(0,true);if(s.player.food===0)c.gather(0);else if(c.workAvailable(s.player.loc)){c.townWork();jobs++}else c.gather(0);assert(c.valid(s))}
assert(!labor.s.dead&&jobs>0&&labor.s.player.ability.skills[4]>a.start);
const report={world,gather90:{food:gather.s.player.food,ability:gather.s.player.ability},labor90:{gold:labor.s.player.gold,jobs,ability:labor.s.player.ability}};
fs.mkdirSync(path.join(root,'acceptance-results'),{recursive:true});fs.writeFileSync(path.join(root,'acceptance-results/ability-growth.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({totals:Object.fromEntries(Object.keys(world[0]).filter(k=>k!=='seed'&&k!=='residents').map(k=>[k,world.reduce((sum,w)=>sum+w[k],0)])),gather90:report.gather90,labor90:report.labor90}));
console.log('PASS: independent activity growth, bounded results, daily cap/reload, no instant trade profit, synthetic missing-ability fixture/HP, malformed ability data, NPC growth, dormancy and 5 x 365-day observations');
