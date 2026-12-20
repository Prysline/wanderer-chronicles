'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testSearch(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('B2 主動搜索','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,'bandit-v4'));CONFIG.visitor.maxActive=0;CONFIG.placeExploration.activeChance=1;
  for(const n of s.npcs){n.food=30;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}
  let g=s.banditState.groups.find(g=>g.site===0)??formBandit(s,0,2);g.strength=2;syncBanditThreat(s);makeBanditHuntOffer(2);
  const n=s.npcs.find(n=>n.role==='mercenary');delete n.npcActivity;n.loc=2;n.satiety=6000;n.food=30;n.stamina=6000;n.placeKnowledge=initialPlaceKnowledge(s,2);resetNpcLocationProduction(n);n.bold=20;
  const q=s.quests.find(q=>q.type==='hunt'&&q.banditId===g.id);assert(q);assert(banditClueText(q).includes('青石鎮'));assert(!banditClueText(q).includes('洞穴'));assert(!n.placeKnowledge.routes.includes('path-woodland-cave'));assert(!n.banditSeen);assert(startNpcActiveBanditSearch(n));assert(n.npcLocal.banditSearch);assert.equal(n.npcActivity.kind,'localTravel');assert(!searchDue(n,'town-2'));assert(valid(s,6,'bandit-v4'));
  const start=JSON.stringify(s);let found=false;for(let i=0;i<60;i++){advancePlayerTime(30,'wait',{playerNeeds:false});assert(valid(s,6,'bandit-v4'),'search '+i);if(n.npcActivity?.kind==='hunt'){found=true;break;}}
  assert(found,'natural path search reached hunt');assert.equal(n.npcLocal.placeId,'cave-inner');assert.equal(n.npcActivity.banditId,g.id);assert(n.placeKnowledge.routes.includes('path-woodland-cave'));assert(n.banditSeen['cave-inner'].id===g.id);
  const bad=JSON.parse(JSON.stringify(s));bad.npcs.find(x=>x.id===n.id).banditSearchDay.fake=1;assert(!valid(bad,6,'bandit-v4'));assert(!valid(s,6,'bandit-v3'));
  // A previously visited road site is still eligible without curiosity; no unknown route is injected.
  s=hydrateJourney(JSON.parse(start));const m=s.npcs.find(x=>x.id===n.id);delete m.npcActivity;delete m.npcLocal;m.loc=1;m.stamina=6000;m.food=30;m.satiety=6000;m.placeKnowledge=initialPlaceKnowledge(s,1);resetNpcLocationProduction(m);
  let river=s.banditState.groups.find(x=>x.site===1)??formBandit(s,1,2);river.strength=2;syncBanditThreat(s);m.placeKnowledge.places.riverbank={located:true,visited:true,observedAt:s.worldMinute};m.placeKnowledge.routes.push('path-riverbank-entry');
  assert(startNpcTravel(m,3,BANDIT_SEARCH_GOAL,{mode:'steady'}));markBanditSearch(m,'road-1-3');assert(npcRoadDetourLinks(m,m.npcActivity).some(e=>e.id==='path-riverbank-entry'));assert(!m.placeKnowledge.routes.includes('path-mine-entry'));
  let visited=false;for(let i=0;i<48;i++){advancePlayerTime(30,'wait',{playerNeeds:false});assert(valid(s,6,'bandit-v4'),'road search '+i);if(m.npcLocal?.placeId==='riverbank'&&m.banditSeen?.riverbank){visited=true;break;}}
  assert(visited,'actual road revisit and survey');assert(!searchDue(m,'path-riverbank-entry'));
}
function runB2(assert,seed,days,model,reload=false){
  commit=()=>{};render=()=>{};save=()=>{};newGame('B2 固定觀測',String(seed));s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,model));
  const stats={huntActiveDaySnapshots:0,seenDays:0,groupDays:0,knownActors:0};let seen=new Set();
  for(let d=0;d<days;d++){advanceWorldDay();assert(valid(s,6,model),'invalid '+model+' '+seed+' '+s.day);for(let i=0;i<towns.length;i++){const b=townOperatingBudget(i);assert(b.reserve+b.available===b.gold&&b.available>=0);}stats.groupDays+=s.banditState.groups.length;for(const n of s.npcs){if(Object.values(n.banditSeen??{}).some(x=>x.id)){stats.seenDays++;seen.add(n.id);}if(n.npcActivity?.kind==='hunt')stats.huntActiveDaySnapshots++;}if(reload&&d===Math.floor(days/2))s=hydrateJourney(JSON.parse(JSON.stringify(s)));}
  return {state:JSON.stringify(s),stats:{seed,days,...stats,knownActors:seen.size,formed:s.banditState.formed,disbanded:s.banditState.disbanded,losses:s.banditState.losses,npcEncounters:s.banditState.npcEncounters,funds:s.economy.accounts.map(a=>a.gold),wins:s.npcs.reduce((sum,n)=>sum+n.wins,0)}};
}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testSearch.toString()+'\nreturn testSearch(assert);')(...args,assert);
const run=new Function('document','localStorage','confirm','alert','assert','seed','days','model','reload',source+'\n'+runB2.toString()+'\nreturn runB2(assert,seed,days,model,reload);');
for(const seed of [1,42,12345,20261208,4294967295]){const a=run(...args,assert,seed,Number(process.argv[2]||30),'bandit-v4',false),b=run(...args,assert,seed,Number(process.argv[2]||30),'bandit-v4',true);assert.equal(a.state,b.state);console.log(JSON.stringify(a.stats));}
