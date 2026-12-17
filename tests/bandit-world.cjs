'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function runBandit(assert,seed,days){
  commit=()=>{};newGame('B1 固定觀測',String(seed));s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));const opening=s.economy.ledger.opening,priorR=s.r;
  assert(initializeBandits(s));assert.equal(s.r,priorR);assert.equal(s.economy.ledger.opening,opening);assert(valid(s,6,'bandit-v1'));assert(!valid(s,6));
  const initial=JSON.stringify(s);assert(!initializeBandits(s));assert.equal(JSON.stringify(s),initial);
  advanceBanditDay(s);assert.equal(JSON.stringify(s),initial);
  const broken=JSON.parse(initial);broken.towns[0].danger=(broken.towns[0].danger+1)%6;assert(!valid(broken,6,'bandit-v1'));
  const stats={townDangerDays:0,roadDangerDays:0,activeGroupDays:0,peakGroups:0};
  for(let d=0;d<days;d++){advanceWorldDay();assert(valid(s,6,'bandit-v1'),'invalid '+seed+' day '+s.day);stats.townDangerDays+=s.towns.reduce((sum,t)=>sum+t.danger,0);stats.roadDangerDays+=roads.reduce((sum,[a,b])=>sum+banditRoadDanger(s,'road-'+a+'-'+b),0);stats.activeGroupDays+=s.banditState.groups.length;stats.peakGroups=Math.max(stats.peakGroups,s.banditState.groups.length);if(d===Math.floor(days/2)){const saved=JSON.stringify(s);s=hydrateJourney(JSON.parse(saved));assert.equal(JSON.stringify(s),saved);}}
  return {seed,days,...stats,formed:s.banditState.formed,disbanded:s.banditState.disbanded,losses:s.banditState.losses,finalFunds:s.economy.accounts.map(a=>a.gold)};
}
const run=new Function('document','localStorage','confirm','alert','assert','seed','days',source+'\n'+runBandit.toString()+'\nreturn runBandit(assert,seed,days);');
for(const seed of [1,42,12345,20261208,4294967295])console.log(JSON.stringify(run({getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{},assert,seed,Number(process.argv[2]||30))));

function exerciseBanditRoad(assert){
  const fresh=()=>{
    commit=()=>{};newGame('B1 道路及群體結算','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s));
    let g=s.banditState.groups.find(g=>g.site===0);if(!g)g=formBandit(s,0,2);g.strength=2;syncBanditThreat(s);
    for(const n of s.npcs){n.food=6;startNpcActivity(n,'wait','測試隔離',2000);}
    assert(valid(s,6,'bandit-v1'));assert(banditRoadDanger(s,'road-0-1')===2);assert(banditRoadDanger(s,'road-0-2')===0);
    assert(startLifeActivity('travel',480,{mode:'time'},1,'steady','avoid'));s.playerActivity.risk.threshold=roadRiskRate(s.playerActivity)*120*ROAD_UNIT;
    return g.id;
  };
  const id=fresh();advanceLifeActivity(120);
  assert(s.battle?.banditId===id,'actual road target');assert(s.playerRoad.road.distance===120*ROAD_UNIT);assert(s.playerRoad.risk.banditId===id);assert(valid(s,6,'bandit-v1'));
  assert(!banditTarget(s,banditRoadGroups(s,'road-0-1')),'group occupied by battle');const saved=JSON.stringify(s);
  const invalid=JSON.parse(saved);invalid.battle.banditId=999999;assert(!valid(invalid,6,'bandit-v1'));
  fresh();advanceLifeActivity(29);advanceLifeActivity(91);assert.equal(JSON.stringify(s),saved);
  s=hydrateJourney(JSON.parse(saved));assert(valid(s,6,'bandit-v1'));const loot=BigInt(s.economy.ledger.lootIn),oldStrength=s.banditState.groups.find(g=>g.id===id).strength;
  s.battle.hp=1;attack();assert(!s.battle);assert.equal(s.banditState.groups.find(g=>g.id===id).strength,oldStrength-1);assert(BigInt(s.economy.ledger.lootIn)>loot);assert(valid(s,6,'bandit-v1'));const after=JSON.stringify(s);attack();assert.equal(JSON.stringify(s),after);
  assert(loseBanditStrength(s,id));assert(!loseBanditStrength(s,id));assert.equal(banditRoadDanger(s,'road-0-1'),0);assert.equal(s.banditState.availableDay[0],s.day+7);assert(valid(s,6,'bandit-v1'));
  const oldId=s.banditState.nextId;assert(oldId>id);
}
new Function('document','localStorage','confirm','alert','assert',source+'\n'+exerciseBanditRoad.toString()+'\nreturn exerciseBanditRoad(assert);')({getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{},assert);
