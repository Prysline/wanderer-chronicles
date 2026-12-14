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
assert(run("startLifeActivity('travel',480,{mode:'time'},1)"));
ctx.advanceLifeActivity(240);
equal(run('actorPosition(s,s.player).distance'),240000000);
equal(run('actorPosition(s,s.player).kind'),'road');
equal(run('sameTownPosition(s,s.player,{loc:0})'),false);
assert(run('valid(JSON.parse(JSON.stringify(s)))'));
ctx.advanceLifeActivity(240);
equal(run('actorPosition(s,s.player).town'),1);
assert(run('valid(JSON.parse(JSON.stringify(s)))'));

// Real game movement and new-format save validation, not a parallel simulator.
function fresh(mode,stamina){ctx.newGame('道路整合','42');run('CONFIG.world.travelEncounterPerDanger=0;s.player.stamina='+stamina);assert(run("startLifeActivity('travel',480,{mode:'time'},1,'"+mode+"')"));}
fresh('carriage',0);equal(run('s.player.gold'),52);equal(run('s.playerActivity.duration'),267);ctx.advanceLifeActivity(100);equal(run('actorPosition(s,s.player).distance'),180000000);equal(run('s.player.stamina'),0);assert(run('valid(JSON.parse(JSON.stringify(s)))'));assert(!run('(()=>{const x=JSON.parse(JSON.stringify(s));delete x.playerActivity.road;return valid(x)})()'));ctx.advanceLifeActivity(167);equal(run('s.player.loc'),1);equal(run('s.player.gold'),52);equal(run('s.worldMinute'),747);
fresh('stopgo',600);ctx.advanceLifeActivity(60);equal(run('s.playerActivity.road.distance'),0);equal(run('s.player.stamina'),1080);ctx.advanceLifeActivity(90);equal(run('s.playerActivity.road.distance'),0);equal(run('s.player.stamina'),1800);ctx.advanceLifeActivity(10);assert(run('s.playerActivity.road.distance')>0);assert(run('valid(JSON.parse(JSON.stringify(s)))'));
console.log('PASS: road topology, fixed-point movement, fatigue/rest, fare, attributes, 84 segment-equivalence cases, crossings and current-game position adapter');
