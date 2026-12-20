'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const memory=new Map(),ctx=vm.createContext({document:{getElementById:()=>({innerHTML:''})},localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},confirm:()=>true});
vm.runInContext(source,ctx);
const run=x=>vm.runInContext(x,ctx);
const equal=(a,b)=>assert.equal(a,b);
equal(run('roadProfiles.length'),7);
equal(run('new Set(roadProfiles.map(r=>r.id)).size'),7);
equal(run("roadBetween(1,0).id"),'road-0-1');
equal(run("roadRemaining(roadDeparture(0,1))"),480000000);
equal(run("roadDestination(roadTurn(roadDeparture(0,1)))"),0);
equal(run("roadFare(ROAD_LENGTH)"),8);
equal(run("roadFare(ROAD_LENGTH/2,false)"),3);
equal(run("roadFare(1,false)"),1);
equal(run("roadEstimate(roadDeparture(0,1,'carriage'),0).minutes"),267);
equal(run("roadEstimate(roadDeparture(0,1,'carriage'),6000,1000,0).minutes"),267);
equal(run("roadEstimate(roadDeparture(0,1,'steady'),6000).minutes"),480);
equal(run("roadEstimate(roadDeparture(0,1,'rush'),6000).minutes"),324);
equal(run("roadNextSegment(roadDeparture(0,1,'stopgo'),600,200,200,60).distance"),0);
equal(run("roadNextSegment(roadDeparture(0,1,'stopgo'),600,200,200,60).stamina"),1080);
equal(run("roadNextSegment(roadDeparture(0,1,'rush'),0,200,200,60).position.mode"),'stopgo');
assert(run("roadEstimate(roadDeparture(0,1,'stopgo'),0).restMinutes")>0);
equal(run("roadAttributeMultiplier(300)"),2100);
equal(run("roadAttributeMultiplier(100)"),1900);
equal(run("roadAttributeMultiplier(1000)"),2800);
equal(run("roadAttributeMultiplier(300,-1)"),1900);
equal(run("validRoadPosition({...roadDeparture(0,1),distance:-1})"),false);
equal(run("validRoadPosition({...roadDeparture(0,1),direction:0})"),false);
equal(run("validRoadPosition({...roadDeparture(0,1),roadId:'no'})"),false);
equal(run("validRoadPosition({...roadDeparture(0,1),resting:true})"),false);
function travel(mode,stamina,agility,endurance,chunk){
  return run(`(()=>{let p=roadDeparture(0,1,'${mode}'),st=${stamina},minutes=0,walking=0;
    for(let i=0;i<10000;i++){const x=roadNextSegment(p,st,${agility},${endurance},${chunk});p=x.position;st=x.stamina;minutes+=x.minutes;walking+=x.walkingMinutes;if(x.arrived)return JSON.stringify({p,st,minutes,walking});}
    throw Error('not arrived');})()`);
}
for(const mode of ['rush','steady','stopgo','carriage'])for(const st of [0,600,1799,1800,3599,3600,6000])for(const [a,e] of [[200,200],[123,317],[1000,0]]){
  equal(travel(mode,st,a,e,1),travel(mode,st,a,e,10000));
}
equal(run(`(()=>{const p=d=>({kind:'road',roadId:'road-0-1',distance:d});return roadCrossing(p(10),p(20),p(20),p(10));})()`),0.5);
equal(run(`(()=>{const p=d=>({kind:'road',roadId:'road-0-1',distance:d});return roadCrossing(p(10),p(30),p(20),p(20));})()`),0.5);
equal(run(`(()=>{const p=d=>({kind:'road',roadId:'road-0-1',distance:d});return roadCrossing(p(10),p(20),p(30),p(40));})()`),null);
ctx.newGame('道路測試','12345');
run('CONFIG.world.travelEncounterPerDanger=0');
assert(run("startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid')"));
ctx.advanceLifeActivity(240);
equal(run('actorPosition(s,s.player).distance'),240000000);
equal(run('actorPosition(s,s.player).kind'),'road');
equal(run('sameTownPosition(s,s.player,{loc:0})'),false);
assert(run('valid(JSON.parse(JSON.stringify(s)))'));
ctx.advanceLifeActivity(240);
equal(run('actorPosition(s,s.player).town'),1);
assert(run('valid(JSON.parse(JSON.stringify(s)))'));

// Real game movement and new-format save validation, not a parallel simulator.
function fresh(mode,stamina){ctx.newGame('道路整合','42');run('CONFIG.world.travelEncounterPerDanger=0;s.player.stamina='+stamina);assert(run("startLifeActivity('travel',480,{mode:'time'},1,'"+mode+"','avoid')"));}
fresh('carriage',0);equal(run('s.player.gold'),52);equal(run('s.playerActivity.duration'),267);ctx.advanceLifeActivity(100);equal(run('actorPosition(s,s.player).distance'),180000000);equal(run('s.player.stamina'),0);assert(run('valid(JSON.parse(JSON.stringify(s)))'));assert(!run('(()=>{const x=JSON.parse(JSON.stringify(s));delete x.playerActivity.road;return valid(x)})()'));ctx.advanceLifeActivity(167);equal(run('s.player.loc'),1);equal(run('s.player.gold'),52);equal(run('s.worldMinute'),747);
fresh('stopgo',600);ctx.advanceLifeActivity(60);equal(run('s.playerActivity.road.distance'),0);equal(run('s.player.stamina'),1080);ctx.advanceLifeActivity(90);equal(run('s.playerActivity.road.distance'),0);equal(run('s.player.stamina'),1800);ctx.advanceLifeActivity(10);assert(run('s.playerActivity.road.distance')>0);assert(run('valid(JSON.parse(JSON.stringify(s)))'));
console.log('PASS: road topology, fixed-point movement, fatigue/rest, fare, attributes, 84 segment-equivalence cases, crossings and current-game position adapter');

// NPC autonomous selection and movement use the exact same kernel as the player.
ctx.newGame('NPC道路整合','42');
run(`CONFIG.world.travelEncounterPerDanger=0;CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;
  for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',2000);}
  const traveler=s.npcs[0];delete traveler.npcActivity;traveler.loc=0;traveler.npcProgress.loc=0;
  traveler.stamina=0;traveler.food=6;traveler.gold=100;
  if(traveler.ability)traveler.ability.attrs.fill(200);`);
equal(run("npcTravelChoice(traveler,1,'patrol',{deadline:s.worldMinute+267}).mode"),'carriage');
assert(run("!npcTravelOptions(traveler,1,{profit:0}).some(x=>x.mode==='carriage')"));
assert(run("startNpcTravel(traveler,1,'patrol',{deadline:s.worldMinute+267})"));
equal(run('traveler.gold'),92);equal(run('traveler.npcActivity.carriagePaid'),8);
ctx.runLifeActivity('wait',100);
equal(run('traveler.npcActivity.road.distance'),180000000);equal(run('traveler.stamina'),0);
assert(run('valid(JSON.parse(JSON.stringify(s)))'));
assert(!run('(()=>{const w=JSON.parse(JSON.stringify(s));delete w.npcs[0].npcActivity.carriagePaid;return valid(w)})()'));
const npcCheckpoint=run('JSON.stringify(s)');
ctx.runLifeActivity('wait',166);
assert(run('traveler.npcActivity.kind==="travel"'));
ctx.runLifeActivity('wait',1);
equal(run('traveler.loc'),1);equal(run('traveler.gold'),92);
assert(run('valid(JSON.parse(JSON.stringify(s)))'));
ctx.installJourney(JSON.parse(npcCheckpoint));
run("globalThis.reloadedTraveler=s.npcs[0]");
ctx.runLifeActivity('wait',167);
equal(run('reloadedTraveler.loc'),1);equal(run('reloadedTraveler.gold'),92);
console.log('PASS: NPC road estimator, autonomous deadline/fare choice, reserve, zero-stamina carriage, exact arrival and persisted fare');

// Growth is driven by actual walking nodes, independent of professional skill quotas.
fresh('steady',6000);ctx.advanceLifeActivity(239);
equal(run('s.player.roadPractice'),239);equal(run('s.player.ability?.roadUses??0'),0);
ctx.advanceLifeActivity(1);
equal(run('s.player.ability.attrs[2]'),204);equal(run('s.player.ability.attrs[1]'),202);
equal(run('s.player.ability.roadUses'),1);assert(run('valid(JSON.parse(JSON.stringify(s)))'));
ctx.advanceLifeActivity(240);equal(run('s.player.ability.roadUses'),2);
equal(run('s.player.roadPractice'),0);assert(run('valid(JSON.parse(JSON.stringify(s)))'));
fresh('carriage',0);ctx.advanceLifeActivity(267);equal(run('s.player.roadPractice??0'),0);equal(run('s.player.ability?.roadUses??0'),0);
fresh('stopgo',600);ctx.advanceLifeActivity(150);equal(run('s.player.roadPractice??0'),0);
ctx.advanceLifeActivity(10);equal(run('s.player.roadPractice'),10);
console.log('PASS: travel practice counts only actual walking; independent attribute growth, persisted remainder and daily quota');

// Road stop is a real location; time at the stop is not movement or town access.
fresh('carriage',6000);ctx.advanceLifeActivity(60);
const atStop=run('s.playerActivity.road.distance');
assert(run('stopRoadTravel()'));equal(run('actorPosition(s,s.player).kind'),'road');
equal(run('s.playerRoad.road.distance'),atStop);
assert(!run("startLifeActivity('work',120)"));assert(!run("startLifeActivity('inn',720)"));
const stopGold=run('s.player.gold');ctx.trade(0,true);equal(run('s.player.gold'),stopGold);
ctx.runLifeActivity('wait',20);equal(run('s.playerRoad.carriage.shortStopMinutes'),20);
equal(run('s.playerRoad.road.distance'),atStop);assert(run('valid(JSON.parse(JSON.stringify(s)))'));
assert(run('turnRoadTrip()'));equal(run('s.playerRoad.road.distance'),atStop);equal(run('s.playerRoad.to'),0);
equal(run('s.player.gold'),stopGold-run('roadFare(s.playerRoad.road.distance,false)'));
const paid=run('s.player.gold');assert(run('startRoadContinuation()'));ctx.advanceLifeActivity(60);
equal(run('s.player.loc'),0);equal(run('s.player.gold'),paid);assert(run('valid(JSON.parse(JSON.stringify(s)))'));
fresh('steady',6000);ctx.advanceLifeActivity(60);assert(run('stopRoadTravel()'));
const beforeFood=run('s.player.food');ctx.runLifeActivity('food',120);
equal(run('s.playerRoad.production.food'),6000);equal(run('s.player.food'),beforeFood);
ctx.runLifeActivity('food',120);equal(run('s.playerRoad.production.food'),0);assert(run('valid(JSON.parse(JSON.stringify(s)))'));
fresh('carriage',6000);ctx.advanceLifeActivity(10);assert(run('stopRoadTravel()'));
ctx.runLifeActivity('rest',31);assert(run('!s.playerRoad.carriage&&s.playerRoad.road.mode==="steady"'));
equal(run('s.player.gold'),52);assert(run('valid(JSON.parse(JSON.stringify(s)))'));
console.log('PASS: persistent road stop, no remote town actions, half-rate road gathering, short stop, fare and return');

function riskTrip(){
  ctx.newGame('道路遇襲','42');
  run(`CONFIG.world.travelEncounterPerDanger=.08;CONFIG.world.dangerRiseChance=0;CONFIG.visitor.maxActive=0;
    CONFIG.combat.fleeChance=1;s.towns[1].danger=3;
    for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',2000);}`);
  assert(run("startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid')"));
  run('s.playerActivity.risk.threshold=roadRiskRate(s.playerActivity)*120*ROAD_UNIT');
}
riskTrip();ctx.advanceLifeActivity(120);
assert(run('s.battle.district===1&&s.playerRoad.road.distance===120*ROAD_UNIT&&s.player.loc===0'));
assert(run('valid(JSON.parse(JSON.stringify(s)))'));
const riskSaved=run('JSON.stringify(s)');ctx.flee();
equal(run('s.playerRoad.road.distance'),120000000);equal(run('s.worldMinute'),605);
assert(run('!s.battle&&s.playerRoad.risk.triggered'));
ctx.continueRoadTrip();equal(run('s.player.loc'),1);assert(run('!s.battle&&!s.playerRoad&&valid(JSON.parse(JSON.stringify(s)))'));
const afterRisk=run('JSON.stringify(s)');ctx.installJourney(JSON.parse(riskSaved));ctx.flee();ctx.continueRoadTrip();equal(run('JSON.stringify(s)'),afterRisk);
riskTrip();ctx.advanceLifeActivity(29);ctx.advanceLifeActivity(91);equal(run('JSON.stringify(s)'),riskSaved);
console.log('PASS: distance hazard triggers at saved road position; split, reload and escape preserve encounter and continuation');

function contactTrip(mode){
  ctx.newGame('相遇整合','123');
  run(`CONFIG.world.travelEncounterPerDanger=0;CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;
    for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',2000);}
    {const n=s.npcs[0];delete n.npcActivity;n.loc=1;n.npcProgress.loc=1;n.food=6;
    startNpcTravel(n,0,'patrol',{deadline:s.worldMinute+2000});}`);
  assert(run("startLifeActivity('travel',480,{mode:'time'},1,'steady','"+mode+"')"));
}
contactTrip('active');ctx.advanceLifeActivity(480);
assert(run('s.playerRoad&&playerRoadContacts().length===1&&personPair(s.player,s.npcs[0])'));
assert(run('valid(JSON.parse(JSON.stringify(s)))'));
const contactSave=run('JSON.stringify(s)'),contactAt=run('s.worldMinute');
ctx.installJourney(JSON.parse(contactSave));equal(run('s.worldMinute'),contactAt);
assert(run('personPair(s.player,s.npcs[0])'));
assert(run('declineRoadContact(s.npcs[0].id)'));assert(run('!personPair(s.player,s.npcs[0])'));
ctx.continueRoadTrip();assert(run('s.player.loc===1&&!playerOnRoad()'));
contactTrip('avoid');ctx.advanceLifeActivity(480);assert(run('s.player.loc===1&&!playerOnRoad()'));
console.log('PASS: actual crossing, saved contact, refusal, continuation and avoid mode');

contactTrip('active');ctx.advanceLifeActivity(480);
equal(run("roadActorEta(s.player,playerTrip().to)"),run("roadEstimate(playerTrip().road,s.player.stamina,...actorRoadStats(s.player)).minutes"));
console.log('PASS: parked road ETA uses actual remaining distance');

fresh('steady',6000);ctx.advanceLifeActivity(60);
assert(run("!deliveryDistance(0).includes('已抵達')"));
assert(run("deliveryDistance(1).includes('7 小時')"));
assert(run('stopRoadTravel()'));assert(run("!deliveryDistance(0).includes('已抵達')"));
assert(run('turnRoadTrip()'));assert(run("deliveryDistance(0).includes('1 小時')"));
ctx.continueRoadTrip();equal(run('deliveryDistance(0)'),'已抵達交付地');
contactTrip('active');ctx.advanceLifeActivity(480);
equal(run('contractDistance(s.npcs[0])'),'已與委託人相遇');
const uiReadState=run('JSON.stringify(s)');
run("deliveryDistance(1);contractDistance(s.npcs[0]);questManagement([],[])");
equal(run('JSON.stringify(s)'),uiReadState);
console.log('PASS: town/contract ETA reflects actual road position, reversal and contact without mutating state');

// Every live actor surface identifies the actual road rather than the departure town.
assert(run("personTradeMarkup(s.npcs[0],true).includes('白河港 → 青石鎮（途中）')"));
assert(run("personInfoMarkup(s.npcs[0]).includes('活動中 · 白河港 → 青石鎮（途中）')"));
assert(run("personInfoMarkup(s.player).includes('玩家角色 · 青石鎮 → 白河港（停留）')"));
run('s.npcs[0].followed=true');
assert(run("roster().includes('活動中 · 白河港 → 青石鎮（途中）')"));
run('delete s.npcs[0].followed');
console.log('PASS: road contact trade, actor detail and followed roster use actual route');

// Duration labels are presentation only and never change world-minute values.
equal(run('durationText(0)'),'0 分鐘');
equal(run('durationText(59)'),'59 分鐘');
equal(run('durationText(60)'),'1 小時');
equal(run('durationText(61)'),'1 小時 1 分鐘');
equal(run('durationText(1501)'),'1 天 1 小時 1 分鐘');
console.log('PASS: common readable elapsed duration');

// v0.4-C spatial kernel; run against the actual generated game, not a parallel model.
equal(run('placeDefinitions.filter(p=>p.kind==="town").length'),5);
equal(run('new Set(placeDefinitions.map(p=>p.id)).size'),run('placeDefinitions.length'));
equal(run('new Set(localLinks.map(p=>p.id)).size'),run('localLinks.length'));
assert(run('localLinks.every(l=>validPlacePosition(l.a)&&validPlacePosition(l.b)&&l.length>0&&!l.carriage)'));
assert(run('placeDefinitions.every(p=>!p.parent||placeById(p.parent))'));
equal(run('placeById("cave-inner").parent'),'cave');
equal(run('roadProfiles.length'),7);
assert(run('roadProfiles.every(r=>r.length===480*ROAD_UNIT)'));
const anchor='{kind:"road",roadId:"road-0-1",distance:240*ROAD_UNIT}';
const ids='["path-woodland-entry"]';
equal(run('knownLocalConnections('+anchor+',[]).length'),0);
equal(run('knownLocalConnections('+anchor+','+ids+').length'),1);
equal(run('knownLocalConnections({...'+anchor+',distance:240*ROAD_UNIT-1},'+ids+').length'),0);
assert.throws(()=>run('localDeparture('+anchor+',"path-woodland-entry",[])'));
assert.throws(()=>run('localDeparture('+anchor+',"path-woodland-entry",'+ids+',"carriage")'));
equal(run('validPlacePosition({kind:"road",roadId:"road-0-1",distance:481*ROAD_UNIT})'),false);
equal(run('validPlacePosition({kind:"place",placeId:"missing"})'),false);
equal(run('knownLocalConnections({kind:"place",placeId:"cave-inner"},[]).length'),0);
run('var cPath=localDeparture('+anchor+',"path-woodland-entry",'+ids+');');
equal(run('localArrival(cPath)'),null);
equal(run('validRoadPosition(cPath)'),false);
equal(run('validLocalTravel(cPath)'),true);
run('var cPart=localTravelStep(cPath,6000,200,200,20);');
equal(run('cPart.distance'),20000000);
equal(run('cPart.minutes'),20);
equal(run('localArrival(cPart.position)'),null);
run('var cBack=localTravelStep(localTurn(cPart.position),cPart.stamina,200,200);');
equal(run('cBack.minutes'),20);
assert(run('samePlacePosition(localArrival(cBack.position),'+anchor+')'));
run('var cDone=localTravelStep(cPart.position,cPart.stamina,200,200);');
equal(run('cDone.minutes'),20);
equal(run('localArrival(cDone.position).placeId'),'woodland');
const localTrace=chunk=>run(`(()=>{let p=localDeparture(${anchor},"path-woodland-entry",${ids},"stopgo"),st=600,minutes=0;while(true){const q=localTravelStep(p,st,200,200,${chunk});p=q.position;st=q.stamina;minutes+=q.minutes;if(q.arrived)return JSON.stringify({p,st,minutes});}})()`);
equal(localTrace(1),localTrace(10000));
ctx.newGame('場所位置測試','12345');
equal(run('actorPlacePosition(s,s.player).placeId'),'town-0');
run('CONFIG.world.travelEncounterPerDanger=0;startLifeActivity("travel",480,{mode:"time"},1,"steady","avoid");');
ctx.advanceLifeActivity(240);
assert(run('samePlacePosition(actorPlacePosition(s,s.player),'+anchor+')'));
console.log('PASS: stable place identity, independent containment, known exact anchors, common fixed-point local travel, reversal, no carriage, and actual actor position adapter');

ctx.newGame('場所存檔測試','12345');
equal(run('s.v'),5);
assert(run('valid(JSON.parse(JSON.stringify(s)))'));
equal(run('resourceStock(s,"town-0:food")'),8);
equal(run('resourceStock(s,"town-0:herb")'),0);
equal(run('resourceStock(s,"town-2:herb")'),4);
equal(run('resourceExists(s,"point-woodland-herb")'),false);
assert(run('generateResourcePoint(s,"point-woodland-herb")'));
assert(!run('generateResourcePoint(s,"point-woodland-herb")'));
equal(run('takeResourceStock(s,"town-0:food",7)'),7);
equal(run('resourceEfficiency(s,"town-0:food")'),25);
equal(run('takeResourceStock(s,"town-0:food",5)'),1);
equal(run('resourceStock(s,"town-0:food")'),0);
equal(run('s.player.placeKnowledge.resources["town-0:food"].condition'),'available');
run('observeKnownResource(s,s.player,"town-0:food");takeResourceStock(s,"cache-mine",2)');
equal(run('s.player.placeKnowledge.resources["town-0:food"].condition'),'depleted');
assert(run('!s.npcs.some(n=>n.placeKnowledge.resources["point-woodland-herb"])'));
ctx.advanceWorldDay();
equal(run('resourceStock(s,"town-0:food")'),2);
equal(run('resourceStock(s,"cache-mine")'),0);
assert(run('valid(JSON.parse(JSON.stringify(s)))'));
console.log('PASS: v5 independent resources, bounded depletion, scarcity, actual midnight recovery, finite caches, one-time generated point and stale individual observation');

// v0.4-C real player local travel: fixture grants only the listed route knowledge.
run("(()=>{const assert=(v,m)=>{if(!v)throw Error(m)};\nnewGame('場所實際移動','12345');CONFIG.world.travelEncounterPerDanger=0;CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;\nfor(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',2000);}\nassert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'),'depart');\nadvanceLifeActivity(240);assert(stopRoadTravel(),'park');\nassert(s.player.placeKnowledge.routes.includes('path-woodland-entry'),'visible entry discovered during actual travel');\nconst t=JSON.stringify(s.playerRoad.risk),time=s.worldMinute;\nassert(startLocalJourney('path-woodland-entry'),'local depart');\nconst duration=s.playerActivity.duration,expected=localTravelStep(s.playerLocal.path,s.player.stamina,...actorRoadStats(s.player),20).position.distance;\nadvanceLifeActivity(20);\nassert(actorPosition(s,s.player).kind==='path'&&s.playerLocal.path.distance===expected,'path distance');\nassert(valid(JSON.parse(JSON.stringify(s))),'valid partial');\nconst saved=JSON.parse(JSON.stringify(s));installJourney(saved);\nassert(s.playerActivity.state==='paused','paused');\ns.playerActivity.state='running';advanceLifeActivity(s.playerActivity.duration-(s.worldMinute-s.playerActivity.startMinute));\nassert(s.playerLocal.placeId==='woodland'&&s.worldMinute===time+duration,'arrival');\nassert(valid(JSON.parse(JSON.stringify(s))),'valid site');\nassert(!sameTownPosition(s,s.player,s.npcs[0]),'not town');\nassert(!startLifeActivity('work',120)&&!startLifeActivity('travel',480,{mode:'time'},1),'no remote town actions');\nassert(startLocalJourney('path-woodland-entry'),'return');advanceLifeActivity(s.playerActivity.duration);\nassert(s.playerRoad.road.distance===240*ROAD_UNIT&&JSON.stringify(s.playerRoad.risk)===t,'return exact risk preserved');\nassert(valid(JSON.parse(JSON.stringify(s))),'valid returned road');\nassert(turnRoadTrip(),'turn');startRoadContinuation();advanceLifeActivity(60);stopRoadTravel();\nassert(approachRoadEntrance('path-woodland-entry'),'approach from other side');advanceLifeActivity(s.playerActivity.duration);\nassert(s.playerRoad.road.distance===240*ROAD_UNIT&&!s.playerActivity,'approach exact');\nassert(valid(JSON.parse(JSON.stringify(s))),'valid entry target result');\nassert(startLocalJourney('path-woodland-entry'),'enter again');advanceLifeActivity(s.playerActivity.duration);\nassert(startLocalJourney('path-woodland-stream'),'stream');advanceLifeActivity(s.playerActivity.duration);\nassert(s.playerLocal.placeId==='stream','stream reached');\nassert(startLocalJourney('path-stream-village'),'shortcut');advanceLifeActivity(s.playerActivity.duration);\nassert(s.player.loc===2&&!s.playerLocal&&!s.playerRoad&&valid(JSON.parse(JSON.stringify(s))),'town shortcut arrival');\n})()");
console.log('PASS: local movement, exact entry approach, interrupted save/reload, no remote town actions, return risk and actual shortcut arrival');

run("(()=>{const assert=(v,m)=>{if(!v)throw Error(m)};\nnewGame('共享採集','12345');CONFIG.equipment.enabled=false;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;CONFIG.visitor.maxActive=0;\nfor(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',2000);}\nassert(!startLifeActivity('herb',240),'town no herbs');\nconst n=s.npcs[0];delete n.npcActivity;n.loc=0;n.npcProgress.loc=0;n.stamina=6000;n.food=6;\ns.placeState.stocks['town-0:food']=1;\ns.player.stamina=6000;assert(startLifeActivity('food',120),'start gather');\nassert(startNpcActivity(n,'food','provision'),'npc start gather');\ns.player.lifeProgress.food=11975;n.npcProgress.food=11975;\ntrainAbility(s.player,'food');s.player.ability.skills[2]=900;\ntrainAbility(n,'food');n.ability.skills[2]=200;n.ability.attrs[4]=200;n.ability.attrs[2]=200;\nconst beforeP=s.player.food,beforeN=n.food;\nassert(valid(JSON.parse(JSON.stringify(s))),'valid before competition');\nadvanceLifeActivity(1);\nassert(s.player.food===beforeP+1&&n.food===beforeN,'one unit only higher ability');\nassert(resourceStock(s,'town-0:food')===0&&!s.playerActivity&&s.activityResult.food===1,'depleted stop and actual output');\nassert(valid(JSON.parse(JSON.stringify(s))),'valid save after competition');\nassert(!startLifeActivity('food',120),'no start when depleted');\nadvanceWorldDay();assert(resourceStock(s,'town-0:food')===2,'daily recover');\n})()");
console.log('PASS: environmental eligibility, shared PC/NPC scarcity allocation, skill stock cap, depletion stop, v5 validation and midnight recovery');

// Actual game settlement; controlled D100 outcomes are test-only.
run("(()=>{\nconst assert=(v,m)=>{if(!v)throw Error(m)};\nCONFIG.equipment.enabled=true;\nfunction isolate(){\n newGame('採集測例','12345');CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;\n for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',2000);}\n}\nfunction pair(){\n isolate();\n const n=s.npcs[0];delete n.npcActivity;n.loc=0;n.npcProgress.loc=0;n.stamina=6000;\n trainAbility(n,'food');trainAbility(s.player,'food');\n n.ability.attrs.fill(200);n.ability.skills.fill(200);s.player.ability.attrs.fill(200);s.player.ability.skills.fill(200);\n s.placeState.stocks['town-0:food']=1;\n assert(startLifeActivity('food',120)&&startNpcActivity(n,'food','provision'),'start pair');\n s.player.lifeProgress.food=n.npcProgress.food=11975;\n return n;\n}\nconst originalRand=rand;\nlet n=pair(),p=s.player.food,food=n.food,rolls=[50,50];\nrand=(a,b)=>a===1&&b===100&&rolls.length?rolls.shift():originalRand(a,b);\nadvanceLifeActivity(1);rand=originalRand;\nassert(s.player.food===p&&n.food===food&&resourceStock(s,'town-0:food')===1,'true tie retains stock');\nassert(s.log.some(e=>e.m==='journal.gather-tie')&&valid(JSON.parse(JSON.stringify(s))),'tie log and valid');\nn=pair();p=s.player.food;food=n.food;rolls=[10,90];\nrand=(a,b)=>a===1&&b===100&&rolls.length?rolls.shift():originalRand(a,b);\nadvanceLifeActivity(1);rand=originalRand;\nassert(s.player.food===p&&n.food===food+1&&resourceStock(s,'town-0:food')===0,'NPC wins D100');\nassert(valid(JSON.parse(JSON.stringify(s))),'valid NPC win');\nfor(const count of [1,2]){\n isolate();s.player.gold=100;\n const id=s.equipment.markets[0].find(i=>i.type==='huntingKnife').id;\n assert(playerGearAction('buy',id)&&playerGearAction('equip',id),'equip hunting knife');\n const knife=s.player.gear.items.find(i=>i.id===id),wear=knife.durability;\n s.placeState.stocks['town-0:food']=count;\n assert(startLifeActivity('food',120),'start tool gathering');\n const e=resourceEfficiency(s,'town-0:food');\n s.player.lifeProgress.food=12000-e;knife.lifeWearUnits=lifeConfig.practiceUnits-e;\n const held=s.player.food;\n advanceLifeActivity(1);\n assert(s.player.food===held+count&&resourceStock(s,'town-0:food')===0,'tool and base draw same stock');\n assert(knife.durability<wear&&s.activityResult.food===count,'tool wear and actual output');\n assert(valid(JSON.parse(JSON.stringify(s))),'tool save valid');\n}\nisolate();s.placeState.stocks['town-0:food']=3;assert(startLifeActivity('food',360),'scarce gather start');\nadvanceLifeActivity(77);const checkpoint=JSON.parse(JSON.stringify(s));assert(valid(checkpoint),'valid checkpoint');\nadvanceLifeActivity(283);const direct=JSON.stringify(s);\ninstallJourney(checkpoint);assert(s.playerActivity.state==='paused','reload paused');\ns.playerActivity.state='running';advanceLifeActivity(283);\nassert(JSON.stringify(s)===direct,'split and reload same result');\n})()");
console.log('PASS: D100 true tie, NPC D100 priority, equipment stock caps and wear, scarce gathering save/reload equivalence');

run("(()=>{\nconst assert=(x,m)=>{if(!x)throw Error(m)};\nfunction resetExplore(){\n newGame('探索測試','12345');CONFIG.world.travelEncounterPerDanger=0;CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;\n for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',4000);}\n}\nresetExplore();\nassert(!s.player.placeKnowledge.routes.includes('path-woodland-entry')&&!startLocalJourney('path-woodland-entry'),'unknown/no remote entry');\nassert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'),'road start');\nadvanceLifeActivity(240);assert(s.player.placeKnowledge.routes.includes('path-woodland-entry'),'visible discovery on actual crossing');\nassert(stopRoadTravel(),'park');assert(startLocalJourney('path-woodland-entry'),'known entry');\nadvanceLifeActivity(s.playerActivity.duration);\nassert(s.playerLocal.placeId==='woodland'&&s.player.placeKnowledge.routes.includes('path-woodland-stream'),'arrival visible connection');\nassert(!s.player.placeKnowledge.routes.includes('path-woodland-cave'),'hidden remains unknown');\nassert(!resourceExists(s,'point-woodland-herb'),'not generated yet');\nassert(!lifeAdjustmentEstimate(adjustmentDefaults('explore')).zero,'no zero-yield warning');\nCONFIG.placeExploration.activeChance=1;\nconst start=JSON.parse(JSON.stringify(s));assert(startLifeActivity('explore',120),'explore start');\nadvanceLifeActivity(59);assert(!resourceExists(s,'point-woodland-herb'),'no early draw');\nconst halfway=JSON.parse(JSON.stringify(s));assert(valid(halfway),'exploration save valid');\ninstallJourney(halfway);assert(s.playerActivity.state==='paused','reload pauses');\ns.playerActivity.state='running';advanceLifeActivity(1);\nassert(resourceExists(s,'point-woodland-herb')&&s.player.placeKnowledge.resources['point-woodland-herb'],'generated once and known');\nassert(s.player.placeKnowledge.routes.includes('path-woodland-cave'),'independent route discovery');\nassert(s.playerActivity.discoveries===2,'two distinct discoveries');\nassert(!s.npcs.some(n=>n.placeKnowledge.resources['point-woodland-herb']),'not shared knowledge');\nassert(s.player.herb===start.player.herb,'discovery not acquisition');\nadvanceLifeActivity(60);const split=JSON.stringify(s);\ninstallJourney(JSON.parse(JSON.stringify(start)));assert(startLifeActivity('explore',120),'whole start');advanceLifeActivity(120);\nassert(JSON.stringify(s)===split,'split/reload equals whole');\nassert(valid(JSON.parse(split)),'valid completed result');\nconst rngBefore=s.r;knownPlacesMarkup();render();assert(s.r===rngBefore,'UI no draws');\nassert(startLocalJourney('path-woodland-cave'),'hidden route now usable');advanceLifeActivity(s.playerActivity.duration);\nassert(s.playerLocal.placeId==='cave'&&s.player.placeKnowledge.routes.includes('path-cave-inner'),'visible inner region');\nassert(startLocalJourney('path-cave-inner'),'inner');advanceLifeActivity(s.playerActivity.duration);\nassert(startLifeActivity('explore',60),'cache explore');advanceLifeActivity(60);\nassert(s.player.placeKnowledge.resources['cache-cave-inner']&&resourceStock(s,'cache-cave-inner')===1,'cache discovery not acquired');\nCONFIG.placeExploration.activeChance=.25;\n})()");
console.log('PASS: visible entrance, independent hidden events, actual-time threshold, split/reload equivalence, individual knowledge, generated special point and finite cache discovery without free inventory');

run("(()=>{\nconst assert=(v,m)=>{if(!v)throw Error(m)};\nnewGame('資源目標測試','12345');CONFIG.world.travelEncounterPerDanger=0;CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;\nfor(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',4000);}\nassert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'),'travel');\nadvanceLifeActivity(240);stopRoadTravel();assert(startLocalJourney('path-woodland-entry'),'woodland');advanceLifeActivity(s.playerActivity.duration);\nassert(!startLifeActivity('herb',240,{mode:'time'},null,'steady','passive','point-woodland-herb'),'unknown target prohibited');\nCONFIG.placeExploration.activeChance=1;\nstartLifeActivity('explore',60);advanceLifeActivity(60);\nassert(knownGatherTargets(s,s.player,'herb').length===2,'two known targets');\nconst oldHerbs=s.player.herb,stock=resourceStock(s,'point-woodland-herb');\nassert(startLifeActivity('herb',240,{mode:'time'},null,'steady','passive','point-woodland-herb'),'choose special');\nadvanceLifeActivity(53);const saved=JSON.parse(JSON.stringify(s));assert(valid(saved),'valid special save');\ninstallJourney(saved);s.playerActivity.state='running';advanceLifeActivity(s.playerActivity.duration-(s.worldMinute-s.playerActivity.startMinute));\nassert(s.player.herb>oldHerbs&&resourceStock(s,'point-woodland-herb')<stock,'special stock consumed');\nassert(resourceStock(s,'woodland:herb')===12,'ordinary unaffected');\nassert(startLifeActivity('herb',30,{mode:'time'},null,'steady','passive','woodland:herb'),'ordinary target');advanceLifeActivity(30);\nassert(s.player.lifeProgress.herb>0,'ordinary progress');\nassert(startLifeActivity('herb',30,{mode:'time'},null,'steady','passive','point-woodland-herb'),'switch');assert(s.player.lifeProgress.herb===0,'no cross-target progress');endWaitActivity();\nassert(startLocalJourney('path-woodland-cave'),'cave');advanceLifeActivity(s.playerActivity.duration);\nassert(startLocalJourney('path-cave-inner'),'inner');advanceLifeActivity(s.playerActivity.duration);\nstartLifeActivity('explore',60);advanceLifeActivity(60);\nconst cacheBefore=s.player.herb;\nassert(startLifeActivity('herb',600,{mode:'amount',target:1},null,'steady','passive','cache-cave-inner'),'cache acquire');advanceLifeActivity(600);\nassert(s.player.herb===cacheBefore+1&&resourceStock(s,'cache-cave-inner')===0,'one finite unit acquired: '+JSON.stringify(s.activityResult));\nassert(!startLifeActivity('herb',240,{mode:'time'},null,'steady','passive','cache-cave-inner'),'cannot reacquire');\nassert(valid(JSON.parse(JSON.stringify(s))),'valid depleted cache result');\nadvanceWorldDay();assert(resourceStock(s,'cache-cave-inner')===0,'never regenerates');\nCONFIG.placeExploration.activeChance=.25;\n})()");
console.log('PASS: known special target and finite cache acquisition, target-specific progress, reload, no cross-pool grant or cache regeneration');

run("(()=>{\nconst assert=(v,m)=>{if(!v)throw Error(m)};\nnewGame('NPC場所探索','12345');CONFIG.world.travelEncounterPerDanger=0;CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;CONFIG.placeExploration.activeChance=1;\nfor(const n of s.npcs){n.food=8;startNpcActivity(n,'wait','unknown',4000);}\nconst n=s.npcs[0];delete n.npcActivity;n.loc=2;n.npcProgress.loc=2;n.bold=90;n.food=8;n.stamina=6000;observePlace(s,n,'town-2');\nassert(n.placeKnowledge.routes.includes('path-stream-village'),'knows town entrance');\nassert(startNpcExpedition(n,'explore'),'autonomous curious goal eligible');\nassert(actorPosition(s,n).kind==='path'&&npcInTransit(n)&&!sameTownPosition(s,n,s.player),'real path');\nconst at=s.worldMinute;advancePlayerTime(30,'world',{playerNeeds:false});\nassert(n.npcLocal.path.distance>0&&s.worldMinute===at+30,'actual progress');\nassert(valid(JSON.parse(JSON.stringify(s))),'valid NPC path save');\nadvancePlayerTime(800,'world',{playerNeeds:false});\nassert(n.placeKnowledge.places.woodland?.visited&&n.placeKnowledge.resources['point-woodland-herb'],'NPC discovers hidden point first');\nassert(!s.player.placeKnowledge.resources['point-woodland-herb']&&!s.player.placeKnowledge.places.woodland,'knowledge private');\nassert(resourceExists(s,'point-woodland-herb'),'shared generated content');\nassert(!contractPlace(n).includes('洞穴深處'),'no unknown name leaked');\nassert(valid(JSON.parse(JSON.stringify(s))),'valid expedition world');\nadvancePlayerTime(1000,'world',{playerNeeds:false});\nassert(!n.npcLocal&&n.loc===2,'real return to town');\nassert(valid(JSON.parse(JSON.stringify(s))),'valid returned');\nCONFIG.placeExploration.activeChance=.25;\n})()");
console.log('PASS: NPC real local excursion, personal knowledge and shared generated point, no hidden place name leakage, actual return and v5 validation');

run("(()=>{const assert=(v,m)=>{if(!v)throw Error(m)};render=()=>{};newGame('採集後出發回歸',12345);for(let d=0;d<30;d++){advanceWorldDay();assert(valid(JSON.parse(JSON.stringify(s))),'valid full world day '+(d+1));}})()");
console.log('PASS: 30 day seeded world with NPC expeditions and interrupted gathering departure');

// Roadside NPC excursions preserve the original journey and resume at the same anchor.
run("(()=>{\nconst assert=(v,m)=>{if(!v)throw Error(m)};\nnewGame('道路NPC探索','12345');\nCONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;\nfor(const n of s.npcs){n.food=8;startNpcActivity(n,'wait','unknown',5000);}\nconst n=s.npcs[0];delete n.npcActivity;n.loc=0;n.npcProgress.loc=0;n.bold=95;n.food=10;n.stamina=6000;\nobservePlace(s,n,'town-0');const original=roadDeparture(0,1,'steady');\nn.npcGoal='patrol';n.npcActivity={kind:'travel',goal:'patrol',loc:0,to:1,road:original,startMinute:s.worldMinute,endMinute:s.worldMinute+roadEstimate(original,n.stamina,...actorRoadStats(n)).minutes};\nadvancePlayerTime(240,'world',{playerNeeds:false});\nassert(n.npcLocal?.returnRoad?.road.distance===240*ROAD_UNIT,'detour at exact road anchor');\nassert(n.npcLocal.path.roadId==='path-woodland-entry'&&actorPosition(s,n).kind==='path','entered actual path');\nassert(valid(JSON.parse(JSON.stringify(s))),'valid roadside departure');\nadvancePlayerTime(20,'world',{playerNeeds:false});\nconst checkpoint=JSON.parse(JSON.stringify(s));assert(valid(checkpoint),'mid-path valid');\nadvancePlayerTime(800,'world',{playerNeeds:false});const direct=JSON.stringify(s);\ninstallJourney(checkpoint);advancePlayerTime(800,'world',{playerNeeds:false});assert(JSON.stringify(s)===direct,'roadside detour reload equivalent');\nconst actor=s.npcs[0];assert(actor.placeKnowledge.places.woodland?.visited&&!s.player.placeKnowledge.places.woodland,'private visit');\nfor(let i=0;i<2400&&actor.npcLocal;i++){advancePlayerTime(1,'world',{playerNeeds:false});assert(valid(s),'valid each local minute');}\nassert(!actor.npcLocal&&actor.npcActivity.kind==='travel'&&actor.npcActivity.goal==='patrol'&&actor.npcActivity.to===1&&actor.npcActivity.road.distance===240*ROAD_UNIT,'exact return to original travel');\nfor(let i=0;i<2400&&actor.loc!==1;i++){advancePlayerTime(1,'world',{playerNeeds:false});assert(valid(s),'valid resumed trip minute');}\nassert(actor.loc===1&&s.log.some(e=>e.m==='journal.back-on-road'),'original town arrival');\nassert(valid(s),'valid resumed town state');\n})()");
console.log('PASS: actual NPC roadside detour, independent knowledge, exact anchor, original journey continuation and reload equivalence');

// Pending same-time gathering event is saved and must be resolved explicitly.
run("(()=>{\nconst assert=(v,m)=>{if(!v)throw Error(m)};\nnewGame('資源競爭待決','12345');CONFIG.equipment.enabled=false;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;CONFIG.visitor.maxActive=0;\nfor(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',2000);}\nconst n=s.npcs[0];delete n.npcActivity;n.loc=0;n.npcProgress.loc=0;n.stamina=6000;\ntrainAbility(n,'food');trainAbility(s.player,'food');\nn.ability.attrs.fill(200);n.ability.skills.fill(200);s.player.ability.attrs.fill(200);s.player.ability.skills.fill(200);\ns.placeState.stocks['town-0:food']=1;\nassert(startLifeActivity('food',120)&&startNpcActivity(n,'food','provision'),'start pair');\ns.player.lifeProgress.food=n.npcProgress.food=11975;\nconst originalRand=rand,p=s.player.food,np=n.food,rolls=[50,50];\nrand=(a,b)=>a===1&&b===100&&rolls.length?rolls.shift():originalRand(a,b);\nconst before=s.worldMinute;advanceLifeActivity(120);rand=originalRand;\nassert(s.worldMinute===before+1&&s.gatherDecision?.resourceId==='town-0:food'&&s.playerActivity.state==='paused','pause at actual tie');\nassert(resourceStock(s,'town-0:food')===1&&s.player.food===p&&n.food===np,'no free allocation');\nconst snapshot=JSON.stringify(s);assert(valid(JSON.parse(snapshot)),'valid pending');\nfor(const change of [x=>x.gatherDecision.at++,x=>x.gatherDecision.resourceId='town-2:herb',x=>x.playerActivity.state='running',x=>delete x.playerActivity]){\n const bad=JSON.parse(snapshot);change(bad);assert(!valid(bad),'invalid pending rejected');\n}\ninstallJourney(JSON.parse(snapshot));\nassert(!resumeWaitActivity()&&!endWaitActivity()&&!advanceLifeActivity(60),'cannot bypass decision');\nassert(s.worldMinute===before+1&&s.r===JSON.parse(snapshot).r,'no time or roll while pending');\nconst play=playLifeActivity;playLifeActivity=()=>true;\nassert(resolveGatherDecision('continue')&&!s.gatherDecision&&s.playerActivity.state==='running','continue explicit');\nassert(s.worldMinute===before+1&&s.r===JSON.parse(snapshot).r&&resourceStock(s,'town-0:food')===1,'continue no free roll/stock');\nplayLifeActivity=play;\ninstallJourney(JSON.parse(snapshot));\nassert(resolveGatherDecision('stop')&&!s.playerActivity&&!s.gatherDecision&&s.activityResult.outcome==='interrupted','stop explicit');\nassert(s.worldMinute===before+1&&s.r===JSON.parse(snapshot).r&&resourceStock(s,'town-0:food')===1&&valid(s),'valid stop and no allocation');\n})()");
console.log('PASS: tied resource decision pauses exactly, rejects malformed pending saves, reloads without rerolls, explicit stop or continue');

// Emergency provisions must come from existing assets and preserve obligations.
run("(()=>{\nconst assert=(v,m)=>{if(!v)throw Error(m)};\nCONFIG.personQuest.enabled=true;CONFIG.personTrade.enabled=true;\nnewGame('未承諾物資補給','12345');\nCONFIG.visitor.maxActive=0;\nconst n=s.npcs[0];n.loc=3;n.npcProgress.loc=3;n.gold=0;n.food=0;n.satiety=6000;n.cargo=[4,0];s.towns[3].stock[0]=36;\nconst t=s.worldMinute,r=s.r;\nassert(npcEmergencyProvision(n),'uncommitted food available');\nassert(n.food===4&&n.cargo[0]===0&&n.gold===0&&s.towns[3].stock[0]===36,'inventory conserved');\nassert(s.worldMinute===t&&s.r===r&&valid(s),'instant transfer valid');\nn.food=0;n.cargo=[2,0];n.personTradeRoute={g:0,to:adj(n.loc)[0]};\nconst route=JSON.stringify(n);assert(!npcEmergencyProvision(n)&&JSON.stringify(n)===route,'no committed merchant cargo conversion');\ndelete n.personTradeRoute;\nconst issuer=s.npcs[1];issuer.loc=n.loc;issuer.npcProgress.loc=n.loc;issuer.food=2;issuer.gold=100;n.food=3;\nconst q={kind:'food',g:0,reward:10,id:1,issuer:issuer.id,carrier:null,created:s.day,until:s.day+CONFIG.personQuest.days,escrow:0};\ns.personalQuestId=1;s.personalQuests=[q];assert(acceptContract(q,n),'real accepted contract');\nn.food=0;const held=JSON.stringify(n),escrow=q.escrow;\nassert(!npcEmergencyProvision(n)&&JSON.stringify(n)===held&&q.escrow===escrow,'accepted obligation stock protected');\nassert(valid(s),'valid obligation');\n})()");
console.log('PASS: NPC emergency provisions conserve inventory and protect committed cargo and escrow');

run("(()=>{\nconst assert=(v,m)=>{if(!v)throw Error(m)};\nnewGame('缺糧求生','12345');CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;CONFIG.visitor.maxActive=0;CONFIG.equipment.enabled=false;\nfor(const n of s.npcs){n.food=8;n.stamina=6000;startNpcActivity(n,'rest','unknown',5000);}\nconst n=s.npcs[0];delete n.npcActivity;n.loc=3;observePlace(s,n,'town-3');resetNpcLocationProduction(n);n.food=0;n.gold=0;n.cargo=[0,0];n.stamina=6000;n.satiety=0;s.towns[3].stock[0]=60;s.towns[3].serviceWork={day:s.day,used:lifeConfig.serviceJobs};\nobservePlace(s,n,'town-2');const initial=resourceStock(s,'town-2:food');\nassert(!npcTravelOptions(n,2).length,'normal journey requires food');\nchooseNpcActivity(n);\nassert(n.npcActivity.kind==='travel'&&n.npcActivity.to===2&&n.npcActivity.goal===NPC_SUPPLY_GOAL&&n.gold===0&&n.food===0,'emergency departure no free goods');\nassert(valid(s),'valid departure');\nadvancePlayerTime(40,'wait',{playerNeeds:false});const mid=JSON.stringify(s);\nassert(valid(s)&&n.npcActivity.road.distance>0,'valid actual road movement');\nadvancePlayerTime(400,'wait',{playerNeeds:false});const end=JSON.stringify(s);\ninstallJourney(JSON.parse(mid));advancePlayerTime(400,'wait',{playerNeeds:false});\nassert(JSON.stringify(s)===end&&valid(s),'emergency road reload matches');\nassert(s.npcs[0].loc===2&&s.npcs[0].npcActivity.kind==='food'&&resourceStock(s,'town-2:food')===initial,'arrive and actually begin collecting');\n})()");
console.log("PASS: emergency road, actual arrival and deterministic reload");

run("(()=>{\nconst assert=(v,m)=>{if(!v)throw Error(m)};\nnewGame('缺糧求生','12345');CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;CONFIG.visitor.maxActive=0;CONFIG.equipment.enabled=false;\nfor(const n of s.npcs){n.food=8;n.stamina=6000;startNpcActivity(n,'rest','unknown',5000);}\nconst n=s.npcs[0];delete n.npcActivity;n.loc=3;observePlace(s,n,'town-3');resetNpcLocationProduction(n);n.food=0;n.gold=0;n.cargo=[0,0];n.stamina=6000;n.satiety=0;s.towns[3].stock[0]=60;s.towns[3].serviceWork={day:s.day,used:lifeConfig.serviceJobs};\nif(!n.placeKnowledge.routes.includes('path-riverbank-entry'))n.placeKnowledge.routes.push('path-riverbank-entry');\nn.placeKnowledge.places.riverbank={located:true,visited:false,observedAt:null};\nassert(startNpcTravel(n,1,NPC_SUPPLY_GOAL,{survival:true}),'emergency trip');\nconst before=resourceStock(s,'riverbank:food');\nlet reached=false,got=false,returned=false;\nfor(let i=0;i<3500;i++){\n advancePlayerTime(1,'wait',{playerNeeds:false});\n assert(valid(s),'roadside valid '+i);\n if(n.npcLocal?.placeId==='riverbank'){reached=true;if(resourceStock(s,'riverbank:food')<before)got=true;}\n if(n.npcActivity?.kind==='travel'&&n.npcActivity.supplyChecked){returned=true;break;}\n}\nassert(reached&&got&&returned,'actually enter, collect and return to road');\nassert(n.npcActivity.road.distance===240*ROAD_UNIT,'exact anchor on return');\n})()");
console.log("PASS: emergency roadside food detour and return");

run("(()=>{\nconst assert=(v,m)=>{if(!v)throw Error(m)};\nnewGame('缺糧求生','12345');CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;CONFIG.visitor.maxActive=0;CONFIG.equipment.enabled=false;\nfor(const n of s.npcs){n.food=8;n.stamina=6000;startNpcActivity(n,'rest','unknown',5000);}\nconst n=s.npcs[0];delete n.npcActivity;n.loc=3;observePlace(s,n,'town-3');resetNpcLocationProduction(n);n.food=0;n.gold=0;n.cargo=[0,0];n.stamina=6000;n.satiety=0;s.towns[3].stock[0]=60;s.towns[3].serviceWork={day:s.day,used:lifeConfig.serviceJobs};\nn.loc=2;observePlace(s,n,'town-2');resetNpcLocationProduction(n);s.placeState.stocks['town-2:food']=0;s.towns[2].stock[0]=60;s.towns[2].serviceWork={day:s.day,used:lifeConfig.serviceJobs};\nassert(startNpcExpedition(n,'food'),'no-food expedition on known local path');\nassert(n.npcLocal.purpose==='food'&&n.npcActivity.kind==='localTravel'&&n.food===0&&valid(s),'valid real path');\nconst initial=resourceStock(s,'stream:food');\nlet got=false;\nfor(let i=0;i<1500;i++){advancePlayerTime(1,'wait',{playerNeeds:false});assert(valid(s),'local valid '+i);if(resourceStock(s,'stream:food')<initial){got=true;break;}}\nassert(got,'collect from actual stream');\n})()");
console.log("PASS: zero food known local expedition");

run("(()=>{\nconst assert=(x,m)=>{if(!x)throw Error(m)};\nnewGame('道路停留採集','12345');CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;CONFIG.equipment.enabled=false;\nfor(const a of s.npcs){delete a.npcActivity;a.food=10;a.stamina=6000;startNpcActivity(a,'rest','unknown',4000);}\nconst n=s.npcs[0];delete n.npcActivity;n.loc=0;observePlace(s,n,'town-0');resetNpcLocationProduction(n);n.food=0;n.satiety=0;n.gold=0;n.stamina=6000;n.cargo=[0,0];\nassert(startNpcTravel(n,2,NPC_SUPPLY_GOAL,{survival:true}),'start actual road');\nconst at=s.worldMinute,stock=resourceStock(s,'road-0-2:food');\nlet entered=false;\nfor(let i=0;i<1000;i++){advancePlayerTime(1,'wait',{playerNeeds:false});assert(valid(s),'valid approaching '+i);if(n.npcActivity?.roadStop){entered=true;break;}}\nassert(entered,'entered road gather');\nassert(n.npcActivity.roadStop.road.distance===240*ROAD_UNIT&&n.npcActivity.resourceId==='road-0-2:food','exact road');\nassert(actorPosition(s,n).kind==='road'&&npcInTransit(n)&&!sameTownPosition(s,s.player,n)&&roadVelocity(n)===0,'stationary outside town');\nassert(contractPlace(n).includes('停留採集')&&n.food===0&&resourceStock(s,'road-0-2:food')===stock,'no free produce');\nconst started=s.worldMinute;advancePlayerTime(60,'wait',{playerNeeds:false});assert(n.npcProgress.food>0&&n.npcProgress.food<=3000,'half efficiency');\nconst snapshot=JSON.stringify(s),distance=n.npcActivity.roadStop.road.distance;\nassert(valid(s),'midpoint valid');\nfor(const mutate of [x=>x.npcs[0].npcActivity.roadStop.to=4,x=>x.npcs[0].npcActivity.roadStop.road.distance++,x=>x.npcs[0].npcActivity.resourceId='town-0:food',x=>x.npcs[0].npcActivity.roadStop.road.mode='carriage',x=>delete x.npcs[0].npcActivity.roadStop]){const bad=JSON.parse(snapshot);mutate(bad);assert(!valid(bad),'reject forged stop');}\nadvancePlayerTime(400,'wait',{playerNeeds:false});const whole=JSON.stringify(s);\ninstallJourney(JSON.parse(snapshot));for(const minutes of [7,13,30,50,100,200])advancePlayerTime(minutes,'wait',{playerNeeds:false});\nassert(JSON.stringify(s)===whole&&valid(s),'split/reload exact');\nassert(resourceStock(s,'road-0-2:food')<stock,'actual shared resource spent');\nreturn {started:started-at,food:s.npcs[0].food,stock:resourceStock(s,'road-0-2:food'),road:actorPosition(s,s.npcs[0]),valid:valid(s)};\n})()");
console.log('PASS: emergency main-road gathering, actual position, half efficiency, conservation, invalid stop rejection and split/reload');

run("(()=>{\nnewGame('共同道路採集','12345');CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;CONFIG.equipment.enabled=false;CONFIG.world.travelEncounterPerDanger=0;\nfor(const a of s.npcs){delete a.npcActivity;a.food=10;a.stamina=6000;startNpcActivity(a,'rest','unknown',4000);}\nconst n=s.npcs[0];delete n.npcActivity;n.loc=0;observePlace(s,n,'town-0');resetNpcLocationProduction(n);n.food=0;n.satiety=0;n.gold=0;n.stamina=6000;n.cargo=[0,0];s.player.food=20;\nconst assert=(x,m)=>{if(!x)throw Error(m)};\nassert(startNpcTravel(n,2,NPC_SUPPLY_GOAL,{survival:true}),'npc depart');\nassert(startLifeActivity('travel',480,{mode:'time'},2,'steady','avoid'),'pc depart');\nadvanceLifeActivity(240);assert(stopRoadTravel(),'park');\nassert(n.npcActivity.roadStop&&samePlacePosition(actorPlacePosition(s,n),actorPlacePosition(s,s.player)),'same actual point');\nconst id='road-0-2:food';s.placeState.stocks[id]=1;s.player.stamina=n.stamina=5000;n.food=0;n.satiety=6000;\ntrainAbility(n,'food');n.ability.attrs.fill(CONFIG.ability.cap);n.ability.skills.fill(CONFIG.ability.cap);\ntrainAbility(s.player,'food');s.player.ability.attrs.fill(CONFIG.ability.start);s.player.ability.skills.fill(CONFIG.ability.start);\nassert(startLifeActivity('food',120),'pc gather');\nconst rate=gatherRate(s,n,'food',50,n.npcActivity);n.npcProgress.food=s.playerRoad.production.food=lifeConfig.duration.food*100-rate;\nconst food=s.player.food,at=s.worldMinute;\nadvanceLifeActivity(1);\nassert(resourceStock(s,id)===0&&s.player.food===food&&n.food===1,'one stock, npc wins, no duplication');\nassert(n.npcActivity.kind==='travel'&&n.npcActivity.road.distance===240*ROAD_UNIT,'resumes original position immediately');\nassert(s.worldMinute===at+1&&valid(s),'valid simultaneous outcome');\nreturn {food:n.food,resource:resourceStock(s,id),at:s.worldMinute,player:s.activityResult,road:n.npcActivity.road};\n})()");
console.log('PASS: PC and stationary NPC compete for a single actual road resource; winner consumes it, loser gains nothing');

// Wild-site trade: real arrival, no remote actions, no new assets or free time.
run("(()=>{\nconst A=(x,m)=>{if(!x)throw Error(m)};\nCONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=true;CONFIG.world.travelEncounterPerDanger=0;CONFIG.equipment.enabled=false;CONFIG.placeExploration.activeChance=.25;\nnewGame('野外相遇驗收','12345');\nconst [seller,buyer,remote]=s.npcs;\nfor(const n of s.npcs){n.food=12;n.stamina=6000;startNpcActivity(n,'wait','unknown',4000);}\nfor(const n of [seller,buyer]){\n delete n.npcActivity;n.loc=2;observePlace(s,n,'town-2');resetNpcLocationProduction(n);\n A(startNpcLocalTravel(n,'path-stream-village',{home:2,purpose:'explore',returning:false,visited:[],surveyed:[]}),'npc local start');\n}\ns.player.loc=2;observePlace(s,s.player,'town-2');reconcileLifeProgress();\nA(startLocalJourney('path-stream-village'),'pc starts path');\nA(!personPair(s.player,seller),'no trade on local path');\nadvanceLifeActivity(s.playerActivity.duration);\nfor(let i=0;i<150&&(!sameSitePosition(s,s.player,seller)||!sameSitePosition(s,s.player,buyer));i++)advancePlayerTime(1,'wait');\nA(sameSitePosition(s,s.player,seller)&&sameSitePosition(s,s.player,buyer)&&valid(s),'valid real arrivals');\nA(!personPair(s.player,remote)&&!personPair(buyer,remote)&&!startLifeActivity('work',120),'remote actions denied');\nA(!personNpcCanAct(buyer),'town-only qualification unchanged');\nA(localPeople().includes('這裡的人物（2）'),'people markup');\nconst g=s.player.gold+seller.gold,food=s.player.food+seller.food,at=s.worldMinute,stocks=JSON.stringify(s.towns);\nA(personTradeAction(seller.id,'buy','good',0,'food','personal'),'same site PC trade');\nA(s.player.gold+seller.gold===g&&s.player.food+seller.food===food&&s.worldMinute===at&&JSON.stringify(s.towns)===stocks&&valid(s),'PC trade conservation');\ndelete buyer.npcActivity;buyer.food=0;buyer.satiety=5000;buyer.gold=30;buyer.stamina=5000;\nconst snapshot=JSON.stringify(s),id=buyer.id,other=seller.id;\nfunction totals(){\n const n=s.npcs.find(n=>n.id===id),p=s.npcs.find(n=>n.id===other);\n return {food:n.food,sellerFood:p.food,buyerGold:n.gold,sellerGold:p.gold,market:JSON.stringify(s.towns),minute:s.worldMinute,stock:JSON.stringify(s.placeState),pcGold:s.player.gold,pcFood:s.player.food};\n}\nconst before=totals();chooseNpcActivity(buyer);const after=totals();\nA(valid(s),'valid choice');\nA(after.food===5&&after.sellerFood===npcFoodReserve()&&after.buyerGold<before.buyerGold&&after.sellerGold>before.sellerGold,'actual autonomous trade and seller reserve');\nA(after.buyerGold+after.sellerGold===before.buyerGold+before.sellerGold&&after.food+after.sellerFood===before.food+before.sellerFood&&after.market===before.market&&after.minute===before.minute&&after.stock===before.stock&&after.pcGold===before.pcGold&&after.pcFood===before.pcFood,'no free assets, time, stock or PC trade');\nconst decision=JSON.stringify(s);\ninstallJourney(JSON.parse(snapshot));chooseNpcActivity(s.npcs.find(n=>n.id===id));A(JSON.stringify(s)===decision,'reload exact choice');\nadvancePlayerTime(60,'wait',{playerNeeds:false});const whole=JSON.stringify(s);\ninstallJourney(JSON.parse(decision));for(const m of [7,13,40])advancePlayerTime(m,'wait',{playerNeeds:false});A(JSON.stringify(s)===whole&&valid(s),'split/reload exact progression');\ninstallJourney(JSON.parse(snapshot));const poor=s.npcs.find(n=>n.id===id);poor.gold=0;const noFunds=totals();chooseNpcActivity(poor);\nA(JSON.stringify(totals())===JSON.stringify(noFunds)&&valid(s),'no funds no instant purchase');\nreturn {food:after.food,sellerFood:after.sellerFood,at:after.minute,buyerPaid:before.buyerGold-after.buyerGold};\n})()");
console.log('PASS: real same-site PC/NPC trade, autonomous food purchase, reserve, conservation, no funds and reload equivalence');
