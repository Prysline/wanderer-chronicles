'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
// Dates are worded by the text table.
const code = ['text/messages.js', 'text/zh-Hant.js', 'config.js', 'text.js', 'world-time.js'].map(f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')).join('');
const scope = vm.createContext({});
vm.runInContext(code, scope);
const call = (name, ...args) => vm.runInContext(name, scope)(...args);
assert.equal(call('minuteAt', 1, 8, 0), 480);
assert.equal(call('minuteAt', 2, 0, 0), 1440);
assert.equal(call('worldDayAt', 1439), 1);
assert.equal(call('worldDayAt', 1440), 2);
assert.equal(call('worldTimeLabel', 480), '第 1 日 08:00');
assert.equal(call('worldTimeLabel', 1440), '第 2 日 00:00');
assert.equal(call('nextWorldMidnight', 1440), 2880);
const events = [];
assert.equal(call('advanceMinuteClock', 1430, 1460, (a,b) => events.push(['segment',a,b]), at => events.push(['day',at])), 2890);
assert.deepEqual(events, [['segment',1430,1440],['day',1440],['segment',1440,2880],['day',2880],['segment',2880,2890]]);
const split = [], whole = [];
call('advanceMinuteClock', 480, 3000, (a,b) => whole.push(b-a), at=>whole.push('day:'+at));
let t = 480;
for (const step of [20, 900, 10, 2070]) t = call('advanceMinuteClock', t, step, (a,b) => split.push(b-a), at=>split.push('day:'+at));
assert.equal(t, 3480);
assert.equal(whole.filter(v=>typeof v==='string').length, 2);
assert.equal(split.filter(v=>typeof v==='string').length, 2);
assert.equal(whole.filter(v=>typeof v==='string').join(','), split.filter(v=>typeof v==='string').join(','));
assert.throws(() => call('minuteAt', 0, 8, 0), /RangeError/);
assert.throws(() => call('minuteAt', 1, 24, 0), /RangeError/);
assert.throws(() => call('advanceMinuteClock', 0, -1, ()=>{}, ()=>{}), /RangeError/);
console.log('world-time: passed');

// Exercise the actual generated game, not a separate simulator.
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function game(initial){
  const memory=new Map(initial?[['wanderer_sandbox_v5',JSON.stringify(initial)]]:[]);
  const c=vm.createContext({document:{getElementById:()=>({innerHTML:''})},localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},confirm:()=>true});
  vm.runInContext(script,c);if(!initial)c.newGame('時鐘測試','12345');
  return {c,state:()=>JSON.parse(vm.runInContext('JSON.stringify(s)',c)),memory};
}
const g=game();const init=g.state();assert.equal(init.v,5);assert.equal(init.worldMinute,480);assert.equal(init.day,1);
g.c.advanceWorldTime(959);assert.equal(g.state().worldMinute,1439);assert.equal(g.state().day,1);assert.equal(g.state().r,init.r);g.c.save();
const reload=game(g.state());assert.deepEqual(reload.state(),g.state());reload.c.advanceWorldTime(1);g.c.advanceWorldTime(1);assert.deepEqual(reload.state(),g.state());assert.equal(g.state().day,2);
const wholeGame=game(init);wholeGame.c.advanceWorldTime(960);assert.deepEqual(wholeGame.state(),g.state());
const previous=JSON.parse(JSON.stringify(init));previous.v=2;delete previous.worldMinute;assert(!g.c.valid(previous));
assert.equal(call('advanceMinuteClock',1439,30,()=>{},()=>false),1440);
console.log('world-time integration: v4 start, minute state, midnight, deterministic reload and old-format rejection passed');

// Real waiting uses the same clock and saves consistent nodes. A reload pauses, never catches up.
const partial=game();partial.c.advanceWorldTime(930);const beforeWait=partial.state();assert.equal(beforeWait.worldMinute,1410);
assert(partial.c.startWaitActivity(60));assert(partial.c.advanceWaitActivity(15));const checkpoint=partial.state();assert.equal(checkpoint.worldMinute,1425);assert(Number.isSafeInteger(checkpoint.r));assert(partial.c.valid(checkpoint));
const paused=game(checkpoint);assert.equal(paused.state().playerActivity.state,'paused');assert.equal(paused.state().worldMinute,1425);assert.equal(paused.state().r,checkpoint.r);assert.equal(JSON.parse(paused.memory.get('wanderer_sandbox_v5')).playerActivity.state,'running');
const noAction=paused.state();paused.c.trade(0,true);paused.c.toggleFollow(noAction.npcs[0].id);paused.c.heal();assert.deepEqual(paused.state(),noAction);assert(!paused.c.advanceWaitActivity(10));
assert(paused.c.resumeWaitActivity());const done=paused.state();assert.equal(done.worldMinute,1470);assert.equal(done.activityResult.outcome,'completed');assert.equal(done.activityResult.endMinute-done.activityResult.startMinute,60);assert.equal(done.player.food,beforeWait.player.food);assert.equal(done.player.satiety,beforeWait.player.satiety-300);assert.equal(done.player.stamina,beforeWait.player.stamina-120);assert(!done.playerActivity);assert(paused.c.valid(done));
const uninterrupted=game(beforeWait);uninterrupted.c.waitHour();assert.deepEqual(uninterrupted.state(),done);assert.deepEqual(game(done).state(),done);assert(paused.c.dismissActivityResult());assert(!paused.state().activityResult);
const interrupted=game();interrupted.c.startWaitActivity();interrupted.c.advanceWaitActivity(20);interrupted.c.pauseWaitActivity();assert(interrupted.c.endWaitActivity());assert.equal(interrupted.state().activityResult.outcome,'interrupted');assert.equal(interrupted.state().worldMinute,500);assert(interrupted.c.valid(interrupted.state()));
const badActivity={...checkpoint,playerActivity:{...checkpoint.playerActivity,duration:5}};assert(!partial.c.valid(badActivity));
console.log('activity integration: actual wait, midpoint persistence, paused reload, blocked mutations, cross-day deterministic resume and interrupt passed');

// New life mechanics are exercised against the actual generated game, without the legacy isolation flag.
const fresh=game(),p0=fresh.state().player;assert.equal(p0.food,6);assert.equal(p0.satiety,6000);assert.equal(p0.stamina,6000);
fresh.c.startWaitActivity(720);fresh.c.advanceWaitActivity(719);assert.equal(fresh.state().player.food,6);assert.equal(fresh.state().player.satiety,2405);
fresh.c.advanceWaitActivity(1);assert.equal(fresh.state().player.food,5);assert.equal(fresh.state().player.satiety,4800);
const starve=game();vm.runInContext('s.player.food=0;s.player.satiety=0;s.player.hp=2;s.player.stamina=0',starve.c);
starve.c.startLifeActivity('rest',360);starve.c.advanceLifeActivity(359);assert.equal(starve.state().player.hp,2);assert.equal(starve.state().player.starvationMinutes,359);starve.c.advanceLifeActivity(1);assert.equal(starve.state().player.hp,1);assert(starve.state().player.stamina>0);assert(starve.state().player.foodShortage);
const inn=game();vm.runInContext('s.player.hp=1;s.player.stamina=0',inn.c);assert(!inn.c.startLifeActivity('inn',60));assert(inn.c.startLifeActivity('inn'));assert.equal(inn.state().player.gold,55);inn.c.advanceLifeActivity(180);const innSaved=inn.state();assert.equal(innSaved.player.hp,8);assert.equal(innSaved.player.recoveryRemainder,360);
const innReload=game(innSaved);assert(innReload.c.resumeWaitActivity());assert.equal(innReload.state().player.gold,55);assert.equal(innReload.state().player.hp,30);assert.equal(innReload.state().worldMinute,1200);assert.equal(innReload.state().activityResult.cost,5);
const fullInn=game();fullInn.c.rest();assert.equal(fullInn.state().worldMinute,1200);assert.equal(fullInn.state().player.hp,30);
const stopInn=game();stopInn.c.startLifeActivity('inn');stopInn.c.advanceLifeActivity(20);assert(stopInn.c.endWaitActivity());assert.equal(stopInn.state().player.gold,55);assert.equal(stopInn.state().activityResult.outcome,'interrupted');
const low=game();vm.runInContext('s.player.stamina=0',low.c);low.c.gather(0);assert.equal(low.state().player.food,6);assert.equal(low.state().player.lifeProgress.food,6000);low.c.gather(0);assert.equal(low.state().player.food,7);assert.equal(low.state().player.lifeProgress.food,0);
const gathering=game();gathering.c.startLifeActivity('food');gathering.c.advanceLifeActivity(53);const gatherReload=game(gathering.state());gatherReload.c.resumeWaitActivity();const direct=game();direct.c.gather(0);assert.deepEqual(gatherReload.state(),direct.state());
const herbed=game();vm.runInContext('s.player.hp=10',herbed.c);herbed.c.heal();assert.equal(herbed.state().player.hp,13);assert.equal(herbed.state().worldMinute,480);
const corrupt=game().state();for(const mutate of [x=>x.player.satiety=6001,x=>x.player.stamina=-1,x=>x.player.starvationMinutes=360,x=>x.player.lifeProgress.food=12000,x=>x.player.recoveryRemainder=720]){const x=JSON.parse(JSON.stringify(corrupt));mutate(x);assert(!fresh.c.valid(x));}
console.log('minute life: meal threshold, starvation, rest/inn cost and recovery, effective gathering, checkpoint invariance and validation passed');

// Amount and condition goals use actual output/recovery, never a precomputed reward.
const amount=game();vm.runInContext('s.player.stamina=0',amount.c);amount.c.runLifeActivity('food',null,{mode:'amount',target:1});assert.equal(amount.state().worldMinute,720);assert.equal(amount.state().activityResult.outcome,'completed');assert.equal(amount.state().activityResult.food,1);
const limited=game();vm.runInContext('s.player.stamina=0',limited.c);limited.c.runLifeActivity('food',60,{mode:'amount',target:1});assert.equal(limited.state().activityResult.outcome,'stopped');assert.equal(limited.state().activityResult.reason,'time-limit');assert.equal(limited.state().player.lifeProgress.food,3000);
const condition=game();vm.runInContext('s.player.hp=29;s.player.stamina=5900',condition.c);condition.c.runLifeActivity('rest',120,{mode:'condition',condition:'both'});assert.equal(condition.state().worldMinute,540);assert.equal(condition.state().player.hp,30);assert.equal(condition.state().player.stamina,6000);assert.equal(condition.state().activityResult.outcome,'completed');assert(condition.c.valid(condition.state()));
const noNeed=game();assert(!noNeed.c.startLifeActivity('rest',120,{mode:'condition',condition:'both'}));assert(!noNeed.c.startLifeActivity('inn',720,{mode:'condition',condition:'hp'}));
const skilled=game();vm.runInContext('trainAbility(s.player,"food");s.player.ability.attrs.fill(CONFIG.ability.cap);s.player.ability.skills.fill(CONFIG.ability.cap)',skilled.c);skilled.c.gather(0);assert.equal(skilled.state().activityResult.food,2);
console.log('life goals: amount, max duration, full-state condition and real skill effect passed');

// Income is a minimum of actual cumulative activity wages, not a pre-paid quota.
function incomeGame(){
  const e=game();
  vm.runInContext("CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',2000);}s.towns[0].stock[0]=20;",e.c);
  return e;
}
const income=incomeGame(),iv=code=>vm.runInContext(code,income.c),rate=iv('workWage(0)'),goal=rate*2+1,initialGold=income.state().player.gold;
assert(rate>1);assert(iv('validLifeStop("work",{mode:"income",target:1})'));
for(const [kind,target] of [['food',1],['work',0],['work',-1],['work',1.5],['work',Number.MAX_SAFE_INTEGER+1]])assert(!income.c.startLifeActivity(kind,120,{mode:'income',target}));
const estimate=iv('lifeAdjustmentEstimate({...adjustmentDefaults("work"),mode:"income",income:"'+goal+'"})');
assert.equal(estimate.expected,360);assert.equal(estimate.count,3);assert.equal(estimate.pay,rate*3);assert(estimate.text.includes('完成工作 3 次'));assert(estimate.text.includes('收入 '+rate*3+' G'));assert.equal(estimate.notice,'');
assert.equal(iv('defaultActivityLimit("work",{mode:"income",target:'+goal+'})'),720);
assert(income.c.startLifeActivity('work',null,{mode:'income',target:goal}));
income.c.advanceLifeActivity(120);const incomeMid=income.state();
assert.equal(incomeMid.playerActivity.wage,rate);assert.equal(incomeMid.playerActivity.produced,1);
assert(income.c.valid(incomeMid));
const impossibleIncome=JSON.parse(JSON.stringify(incomeMid));impossibleIncome.playerActivity.stop.target=1;assert(!income.c.valid(impossibleIncome));
const incomeReload=game(incomeMid);vm.runInContext('CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false',incomeReload.c);
assert(incomeReload.c.resumeWaitActivity());income.c.advanceLifeActivity(600);
const incomeDone=income.state(),ir=incomeDone.activityResult;
assert.deepEqual(incomeReload.state(),incomeDone);assert.equal(ir.outcome,'completed');assert.equal(ir.produced,3);assert.equal(ir.endMinute-ir.startMinute,360);
assert.equal(ir.wage,rate*3);assert.equal(incomeDone.player.gold,initialGold+ir.wage);assert(income.c.valid(incomeDone));assert.deepEqual(game(incomeDone).state(),incomeDone);
const impossibleResult=JSON.parse(JSON.stringify(incomeDone));impossibleResult.activityResult.stop.target=ir.wage+1;assert(!income.c.valid(impossibleResult));
const shortIncome=incomeGame();shortIncome.c.runLifeActivity('work',60,{mode:'income',target:goal});assert.equal(shortIncome.state().activityResult.outcome,'stopped');assert.equal(shortIncome.state().activityResult.wage,0);assert.equal(shortIncome.state().activityResult.reason,'time-limit');
const demandIncome=incomeGame();vm.runInContext('s.towns[0].stock[0]=35;s.towns[0].serviceWork={day:s.day,used:lifeConfig.serviceJobs}',demandIncome.c);demandIncome.c.runLifeActivity('work',null,{mode:'income',target:100});assert.equal(demandIncome.state().activityResult.produced,1);assert.equal(demandIncome.state().activityResult.outcome,'stopped');assert.equal(demandIncome.state().activityResult.reason,'work-full');
const toolIncome=incomeGame();vm.runInContext("const t=Equipment.grant(s,s.player,'workTool');Equipment.equip(s,s.player,t.id);t.lifeWearUnits=23900;s.player.lifeProgress.workPractice=23900;t.durability=8",toolIncome.c);toolIncome.c.runLifeActivity('work',120,{mode:'income',target:2});assert.equal(toolIncome.state().activityResult.produced,0);assert.equal(toolIncome.state().activityResult.wage,2);assert.equal(toolIncome.state().activityResult.outcome,'completed');assert.equal(toolIncome.state().activityResult.reason,'tool-broken');assert(toolIncome.c.valid(toolIncome.state()));
console.log('PASS: income floor, excess full pay, paused reload, target validation, time and demand limits, and actual tool bonus');


const refed=game();vm.runInContext('s.player.food=2;s.player.satiety=0',refed.c);refed.c.runLifeActivity('wait',2);assert.equal(refed.state().player.food,0);assert.equal(refed.state().player.satiety,4790);assert.equal(refed.state().activityResult.foodUsed,2);

// Actual shared-clock scenarios: controlled actors use production code, not a second simulator.
const npcWorld=game();vm.runInContext(`CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;
  for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',1200);}
  const n=s.npcs[0];delete n.npcActivity;n.loc=0;n.npcProgress.loc=0;n.stamina=1000;n.satiety=2405;n.food=1;
  startNpcActivity(n,'rest','recover',475);`,npcWorld.c);
const nw0=npcWorld.state();npcWorld.c.waitHour();const nw1=npcWorld.state();assert.equal(nw1.npcs[0].satiety,4505);assert.equal(nw1.npcs[0].stamina,1480);assert.equal(nw1.npcs[0].food,0);assert.equal(nw1.npcs[0].npcActivity.startMinute,nw0.worldMinute);assert(npcWorld.c.valid(nw1));
const contest=game();vm.runInContext(`CONFIG.personQuest.enabled=false;CONFIG.equipment.enabled=false;CONFIG.personTrade.enabled=false;for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',1200);}
  const n=s.npcs[0];delete n.npcActivity;n.loc=0;n.npcProgress.loc=0;startNpcActivity(n,'work','unknown');n.npcProgress.work=11900;
  trainAbility(n,'work');n.ability.attrs.fill(CONFIG.ability.cap);n.ability.skills.fill(CONFIG.ability.cap);s.player.lifeProgress.work=11900;s.player.lifeProgress.workPractice=23900;s.towns[0].stock[0]=35;s.towns[0].serviceWork={day:s.day,used:lifeConfig.serviceJobs};`,contest.c);
const cg=contest.state().player.gold,ng=contest.state().npcs[0].gold;contest.c.townWork();const won=contest.state();assert.equal(won.towns[0].stock[0],36);assert.equal(won.player.gold,cg);assert(won.npcs[0].gold>ng);assert.equal(won.activityResult.outcome,'stopped');assert.equal(won.player.lifeProgress.workPractice,0);assert(contest.c.valid(won));
const road=game();vm.runInContext('CONFIG.world.travelEncounterPerDanger=0',road.c);assert(road.c.startLifeActivity('travel',480,{mode:'time'},1));road.c.advanceLifeActivity(240);const halfway=road.state();assert.equal(halfway.player.loc,0);assert.equal(halfway.playerActivity.to,1);assert(!road.c.endWaitActivity());const roadAgain=game(halfway);vm.runInContext('CONFIG.world.travelEncounterPerDanger=0',roadAgain.c);roadAgain.c.resumeWaitActivity();road.c.advanceLifeActivity(240);assert.deepEqual(roadAgain.state(),road.state());assert.equal(road.state().player.loc,1);assert.equal(road.state().worldMinute,960);
const fightMinute=game();fightMinute.c.startBattle(false);const at=fightMinute.state().worldMinute;fightMinute.c.attack();assert.equal(fightMinute.state().worldMinute,at+5);assert(fightMinute.c.valid(fightMinute.state()));
const midnightFight=game();vm.runInContext('s.worldMinute=1438;startBattle(false);s.battle.hp=100;s.battle.max=100',midnightFight.c);
midnightFight.c.attack();const midnightState=midnightFight.state();assert.equal(midnightState.worldMinute,1443);assert(midnightState.battle);assert(midnightFight.c.valid(midnightState));assert.deepEqual(game(midnightState).state(),midnightState);
console.log('NPC and adventure integration: actual shared needs, work competition, paused travel, exact arrival and combat time passed');

// Split timing across arbitrary caller checkpoints must preserve NPC decisions, meals and RNG.
const splitNpc=game(),wholeNpc=game();splitNpc.c.startWaitActivity(720);wholeNpc.c.startWaitActivity(720);
for(const step of [13,17,59,83,103,145,300])splitNpc.c.advanceLifeActivity(step);
wholeNpc.c.advanceLifeActivity(720);assert.deepEqual(splitNpc.state(),wholeNpc.state());assert(splitNpc.c.valid(splitNpc.state()));

// Actual timed NPC contract gathering and delivery: no free goods or duplicate escrow.
const contractGame=game();vm.runInContext(`CONFIG.visitor.maxActive=0;CONFIG.equipment.enabled=false;
  for(const n of s.npcs){n.loc=0;n.npcProgress.loc=0;n.food=3;n.gold=100;n.cargo=[0,0];startNpcActivity(n,'wait','unknown',3000);}
  const issuer=s.npcs[0],carrier=s.npcs[1];issuer.role='mercenary';issuer.food=1;issuer.gold=200;issuer.action={id:'patrol'};s.towns[0].stock[0]=0;publishPersonContracts();
  const offer=personalQuests().find(q=>q.issuer===issuer.id&&q.kind==='food');if(!offer)throw Error('no funded contract');
  if(!acceptContract(offer,carrier))throw Error('contract not accepted');delete carrier.npcActivity;startNpcActivity(carrier,'food','contract');`,contractGame.c);
const issued=contractGame.state(),q=issued.personalQuests.find(q=>q.carrier===issued.npcs[1].id);assert(q&&q.escrow===q.reward);
contractGame.c.runLifeActivity('wait',119);assert.equal(contractGame.state().personalQuests.find(x=>x.id===q.id).escrow,q.reward);assert.equal(contractGame.state().npcs[1].cargo[0],0);
contractGame.c.runLifeActivity('wait',1);const fulfilled=contractGame.state();assert(!fulfilled.personalQuests.some(x=>x.id===q.id));assert(fulfilled.npcs[0].food>issued.npcs[0].food);assert(fulfilled.npcs[1].gold>=issued.npcs[1].gold+q.reward);assert(contractGame.c.valid(fulfilled));

// Demand cleanup is part of shared settlement, even without a UI commit.
const worldOnly=game(),fedTick=game();
for(const g of [worldOnly,fedTick]){vm.runInContext("newGame('模擬旅人','42');commit=()=>{}",g.c);}
vm.runInContext("s.player.food=1000",fedTick.c);
for(let i=0;i<30;i++){worldOnly.c.advanceWorldDay();fedTick.c.tick();assert.deepEqual(worldOnly.state().npcs,fedTick.state().npcs);}
console.log('PASS: shared demand reconciliation at all settlement nodes, independent of caller and UI commits');

// A starving supply wait is not cancelled by unrelated checkpoints. The NPC
// crosses its own strict rest threshold at minute 39, regardless of caller.
const supplyWait=game();vm.runInContext(`for(const n of s.npcs){delete n.npcActivity;n.food=6;n.stamina=6000;startNpcActivity(n,'rest','unknown',1200);}
  const n=s.npcs[0];delete n.npcActivity;n.loc=3;observePlace(s,n,'town-3');resetNpcLocationProduction(n);n.food=0;n.gold=0;n.cargo=[0,0];n.satiety=0;n.stamina=1877;s.towns[3].stock[0]=37;s.towns[3].serviceWork={day:s.day,used:lifeConfig.serviceJobs};startNpcActivity(n,'wait','await-provision',60);`,supplyWait.c);
const waitStart=supplyWait.state(),waitAt=waitStart.worldMinute;
const splitSupply=game(waitStart);
for(const step of [7,11,20])vm.runInContext("advancePlayerTime("+step+",'wait',{playerNeeds:false})",splitSupply.c);
vm.runInContext("advancePlayerTime(38,'wait',{playerNeeds:false})",supplyWait.c);
assert.deepEqual(splitSupply.state(),supplyWait.state());
assert.equal(supplyWait.state().npcs[0].npcActivity.startMinute,waitAt);
assert.equal(supplyWait.state().npcs[0].npcActivity.endMinute,waitAt+60);
assert.equal(supplyWait.state().npcs[0].stamina,1801);
const loadedSupply=game(supplyWait.state());
for(const g of [supplyWait,splitSupply,loadedSupply])vm.runInContext("advancePlayerTime(1,'wait',{playerNeeds:false})",g.c);
assert.deepEqual(loadedSupply.state(),supplyWait.state());assert.deepEqual(splitSupply.state(),supplyWait.state());
assert.equal(supplyWait.state().npcs[0].npcActivity.kind,'rest');
assert.equal(supplyWait.state().npcs[0].npcActivity.startMinute,waitAt+39);
assert.equal(supplyWait.state().npcs[0].stamina,1799);assert(supplyWait.c.valid(supplyWait.state()));
const workAppears=game(waitStart);vm.runInContext("advancePlayerTime(10,'wait',{playerNeeds:false});s.towns[3].stock[0]=35;prepareNpcActivities()",workAppears.c);
assert.equal(workAppears.state().npcs[0].npcActivity.kind,'work');
assert.equal(workAppears.state().npcs[0].npcActivity.startMinute,waitAt+10);
assert.equal(workAppears.state().npcs[0].gold,0);assert(workAppears.c.valid(workAppears.state()));
console.log('PASS: supply wait persists, rest threshold is independent of checkpoints and reload, actual work opportunity resumes action');

// Service work is a shared, daily limited opportunity, not food production.
const service=incomeGame();vm.runInContext('s.towns[0].stock[0]=60',service.c);
const serviceBefore=service.state(),serviceWage=service.c.workWage(0);
service.c.runLifeActivity('work',240,{mode:'amount',target:2});
const serviceDone=service.state();
assert.equal(serviceDone.activityResult.produced,2);assert.equal(serviceDone.player.gold,serviceBefore.player.gold+serviceWage*2);
assert.equal(serviceDone.towns[0].stock[0],60);assert.equal(serviceDone.towns[0].serviceWork.used,2);
assert(!service.c.workAvailable(0));assert(service.c.valid(serviceDone));
const serviceReload=game(serviceDone);assert(!serviceReload.c.workAvailable(0));assert.deepEqual(serviceReload.state(),serviceDone);
for(const mutate of [x=>x.towns[0].serviceWork.used=3,x=>x.towns[0].serviceWork.day=x.day+1]){const bad=JSON.parse(JSON.stringify(serviceDone));mutate(bad);assert(!service.c.valid(bad));}
vm.runInContext('s.worldMinute=nextWorldMidnight(s.worldMinute);',service.c);assert.equal(vm.runInContext('serviceWorkSlots(0)',service.c),2);
const serviceContest=incomeGame();vm.runInContext(`CONFIG.personTrade.enabled=false;CONFIG.equipment.enabled=false;s.towns[0].stock[0]=60;s.towns[0].serviceWork={day:s.day,used:1};
  const n=s.npcs[0];delete n.npcActivity;n.loc=0;resetNpcLocationProduction(n);startNpcActivity(n,'work','unknown');n.npcProgress.work=11900;
  trainAbility(n,'work');n.ability.attrs.fill(CONFIG.ability.cap);n.ability.skills.fill(CONFIG.ability.cap);s.player.lifeProgress.work=11900;`,serviceContest.c);
const sc0=serviceContest.state();serviceContest.c.townWork();const sc1=serviceContest.state();
assert.equal(sc1.towns[0].stock[0],60);assert.equal(sc1.towns[0].serviceWork.used,2);
assert.equal(sc1.player.gold,sc0.player.gold);assert(sc1.npcs[0].gold>sc0.npcs[0].gold);assert(serviceContest.c.valid(sc1));
console.log('PASS: service work shared capacity, no food creation, wage, competition, reload and daily renewal');
