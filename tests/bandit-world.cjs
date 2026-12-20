'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function runBandit(assert,seed,days){
  commit=()=>{};newGame('B1 固定觀測',String(seed));s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));const opening=s.economy.ledger.opening,priorR=s.r;
  assert(initializeBandits(s));assert.equal(s.r,priorR);assert.equal(s.economy.ledger.opening,opening);assert(valid(s,6,'bandit-v2'));assert(!valid(s,6));
  const initial=JSON.stringify(s);assert(!initializeBandits(s));assert.equal(JSON.stringify(s),initial);
  advanceBanditDay(s);assert.equal(JSON.stringify(s),initial);
  const broken=JSON.parse(initial);broken.towns[0].danger=(broken.towns[0].danger+1)%6;assert(!valid(broken,6,'bandit-v2'));
  const stats={townDangerDays:0,roadDangerDays:0,activeGroupDays:0,peakGroups:0};
  for(let d=0;d<days;d++){advanceWorldDay();assert(valid(s,6,'bandit-v2'),'invalid '+seed+' day '+s.day);stats.townDangerDays+=s.towns.reduce((sum,t)=>sum+t.danger,0);stats.roadDangerDays+=roads.reduce((sum,[a,b])=>sum+banditRoadDanger(s,'road-'+a+'-'+b),0);stats.activeGroupDays+=s.banditState.groups.length;stats.peakGroups=Math.max(stats.peakGroups,s.banditState.groups.length);if(d===Math.floor(days/2)){const saved=JSON.stringify(s);s=hydrateJourney(JSON.parse(saved));assert.equal(JSON.stringify(s),saved);}}
  return {seed,days,...stats,formed:s.banditState.formed,disbanded:s.banditState.disbanded,losses:s.banditState.losses,finalFunds:s.economy.accounts.map(a=>a.gold)};
}
const run=new Function('document','localStorage','confirm','alert','assert','seed','days',source+'\n'+runBandit.toString()+'\nreturn runBandit(assert,seed,days);');
for(const seed of [1,42,12345,20261208,4294967295])console.log(JSON.stringify(run({getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{},assert,seed,Number(process.argv[2]||30))));

function exerciseBanditRoad(assert){
  const fresh=()=>{
    commit=()=>{};newGame('B1 道路及群體結算','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s));
    let g=s.banditState.groups.find(g=>g.site===0);if(!g)g=formBandit(s,0,2);g.strength=2;syncBanditThreat(s);
    for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','unknown',2000);}
    assert(valid(s,6,'bandit-v2'));assert(banditRoadDanger(s,'road-0-1')===2);assert(banditRoadDanger(s,'road-0-2')===2&&banditRoadDanger(s,'road-1-2')===0);
    assert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'));s.playerActivity.risk.threshold=roadRiskRate(s.playerActivity)*60*ROAD_UNIT;
    return g.id;
  };
  const id=fresh();advanceLifeActivity(180);
  assert(s.battle?.banditId===id,'actual road target');assert(s.playerRoad.road.distance===180*ROAD_UNIT);assert(s.playerRoad.risk.banditId===id);assert(valid(s,6,'bandit-v2'));
  assert(!banditTarget(s,banditRoadGroups(s,'road-0-1')),'group occupied by battle');const saved=JSON.stringify(s);
  const invalid=JSON.parse(saved);invalid.battle.banditId=999999;assert(!valid(invalid,6,'bandit-v2'));
  fresh();advanceLifeActivity(29);advanceLifeActivity(151);assert.equal(JSON.stringify(s),saved);
  s=hydrateJourney(JSON.parse(saved));assert(valid(s,6,'bandit-v2'));const loot=BigInt(s.economy.ledger.lootIn),oldStrength=s.banditState.groups.find(g=>g.id===id).strength;
  s.battle.hp=1;attack();assert(!s.battle);assert.equal(s.banditState.groups.find(g=>g.id===id).strength,oldStrength-1);assert(BigInt(s.economy.ledger.lootIn)>loot);assert(valid(s,6,'bandit-v2'));const after=JSON.stringify(s);attack();assert.equal(JSON.stringify(s),after);
  assert(loseBanditStrength(s,id));assert(!loseBanditStrength(s,id));assert.equal(banditRoadDanger(s,'road-0-1'),0);assert.equal(s.banditState.availableDay[0],s.day+7);assert(valid(s,6,'bandit-v2'));
  const oldId=s.banditState.nextId;assert(oldId>id);
}
new Function('document','localStorage','confirm','alert','assert',source+'\n'+exerciseBanditRoad.toString()+'\nreturn exerciseBanditRoad(assert);')({getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{},assert);

function exerciseNpcBandit(assert){
  commit=()=>{};newGame('NPC 道路風險','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s));
  const g=s.banditState.groups.find(g=>g.site===0)??formBandit(s,0,2);g.strength=2;syncBanditThreat(s);
  assert(s.towns[2].danger>=2);assert.equal(banditExposure({...roadDeparture(0,1),distance:100*ROAD_UNIT},100*ROAD_UNIT),0);
  assert.equal(banditExposure({...roadDeparture(0,1),distance:180*ROAD_UNIT},180*ROAD_UNIT),60*ROAD_UNIT);
  assert.equal(banditExposure({...roadDeparture(1,0),distance:300*ROAD_UNIT},180*ROAD_UNIT),60*ROAD_UNIT);
  const n=s.npcs[0];n.loc=0;n.npcProgress.loc=0;n.food=20;n.stamina=6000;
  assert(startNpcTravel(n,1,'unknown'));assert(n.npcActivity?.kind==='travel');
  const a=n.npcActivity;riskFixture: {n.banditRoadRisk.threshold=roadRiskRate({...a,risk:n.banditRoadRisk})*60*ROAD_UNIT;}
  assert(valid(s,6,'bandit-v2'));const initial=JSON.stringify(s),risk=n.banditRoadRisk;
  assert.equal(npcBanditRiskNode(n,a)>0,true);
  advancePlayerTime(npcBanditRiskNode(n,a),'wait',{playerNeeds:false});
  const actor=s.npcs.find(x=>x.id===n.id);assert(actor.banditRoadRisk.triggered);assert.equal(actor.banditRoadRisk.banditId,g.id);assert.equal(s.banditState.npcEncounters,1);assert(s.banditState.npcEncounterStamina>0);assert(valid(s,6,'bandit-v2'));
  const snap=JSON.stringify(s);s=hydrateJourney(JSON.parse(snap));assert.equal(JSON.stringify(s),snap);
  const now=s.npcs.find(x=>x.id===n.id);assert(!settleNpcBanditRisk(now,now.npcActivity,ROAD_UNIT));assert.equal(JSON.stringify(s),snap);
  const bad=JSON.parse(snap);bad.npcs.find(x=>x.id===n.id).banditRoadRisk.roadId='road-1-2';assert(!valid(bad,6,'bandit-v2'));
  s=hydrateJourney(JSON.parse(initial));const n2=s.npcs.find(x=>x.id===n.id);const until=npcBanditRiskNode(n2,n2.npcActivity);advancePlayerTime(until,'wait',{playerNeeds:false});assert.equal(JSON.stringify(s),snap);
}
new Function('document','localStorage','confirm','alert','assert',source+'\n'+exerciseNpcBandit.toString()+'\nreturn exerciseNpcBandit(assert);')({getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{},assert);
function compareWorld(assert,seed,days,reload){commit=()=>{};newGame('B1 v2 對照',String(seed));s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s));const stats={townDangerDays:towns.map(()=>0),roadDangerDays:roads.map(()=>0),groupDays:0,peak:0};
for(let i=0;i<days;i++){advanceWorldDay();assert(valid(s,6,'bandit-v2'),'invalid '+seed+' '+s.day);const b=townOperatingBudget(0);assert(b.reserve+b.available===b.gold);stats.groupDays+=s.banditState.groups.length;stats.peak=Math.max(stats.peak,s.banditState.groups.length);s.towns.forEach((t,j)=>stats.townDangerDays[j]+=t.danger);roads.forEach(([a,b],j)=>stats.roadDangerDays[j]+=banditRoadDanger(s,'road-'+a+'-'+b));if(reload&&i===Math.floor(days/2))s=hydrateJourney(JSON.parse(JSON.stringify(s)));}
return {state:JSON.stringify(s),stats:{seed,days,...stats,formed:s.banditState.formed,disbanded:s.banditState.disbanded,losses:s.banditState.losses,npcEncounters:s.banditState.npcEncounters,npcEncounterStamina:s.banditState.npcEncounterStamina,funds:s.economy.accounts.map(a=>a.gold)}};}
const compare=new Function('document','localStorage','confirm','alert','assert','seed','days','reload',source+'\n'+compareWorld.toString()+'\nreturn compareWorld(assert,seed,days,reload);');
for(const seed of [1,42,12345,20261208,4294967295]){const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{},assert,seed,Number(process.argv[2]||30)];const a=compare(...args,false),b=compare(...args,true);assert.equal(a.state,b.state);console.log(JSON.stringify(a.stats));}
