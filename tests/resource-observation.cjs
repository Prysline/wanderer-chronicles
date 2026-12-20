'use strict';
// What the player knows about nearby resources: kept current by time spent there,
// except special points and caches, which need a minute of searching or gathering.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
new Function('document','localStorage','confirm','alert','assert',source+`
askConfirm=()=>true;render=()=>{};commit=()=>{};save=()=>{};
const ordinary='woodland:herb',point='point-woodland-herb',know=id=>s.player.placeKnowledge.resources[id];
function enter(place='woodland'){
  newGame('觀察','42');CONFIG.visitor.maxActive=0;const p=s.player;p.food=40;
  for(const n of s.npcs){n.food=40;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}
  for(const l of localLinks)if(!p.placeKnowledge.routes.includes(l.id))discoverLink(s,p,l);
  const link=localLinks.find(l=>[l.a,l.b].some(e=>e.kind==='place'&&e.placeId===place));
  s.playerLocal={placeId:place};observePlace(s,p,place);reconcileLifeProgress();
  CONFIG.placeExploration.activeChance=0;CONFIG.placeExploration.passiveChance=0;
}
const run=(minutes,kind,duration=minutes,stop={mode:'time'},target=null)=>{assert(startLifeActivity(kind,duration,stop,null,'steady','passive',target),kind);advanceLifeActivity(minutes);assert(validRelease(s),kind);return s.activityResult;};
enter();const ids=resourceDefinitions.filter(d=>d.scope==='woodland').map(d=>d.id);assert(ids.includes(ordinary)&&ids.includes(point),ids.join());
assert(!know(point)&&!knownSpecialPoints().length&&validRelease(s));assert(!startLifeActivity('explore',1,{mode:'condition',condition:'points'}));
discoverResource(s,s.player,resourceById(point));const found=s.worldMinute;
// Ordinary resources follow any passing time; the point keeps its last sight.
for(const kind of ['wait','rest']){s.placeState.stocks[ordinary]=0;s.placeState.stocks[point]=1;run(1,kind);assert.deepEqual(know(ordinary),{observedAt:s.worldMinute,condition:'depleted'},kind);assert.deepEqual(know(point),{observedAt:found,condition:'available'},kind);}
// The estimate and the choice speak of the last sight, not of the hidden stock.
const hidden=()=>JSON.stringify([lifeAdjustmentEstimate({...adjustmentDefaults('herb'),resourceId:point}),lifeActionReason('herb',point)]);
s.placeState.stocks[point]=8;const full=hidden();s.placeState.stocks[point]=1;assert.equal(hidden(),full);s.placeState.stocks[point]=0;assert.equal(hidden(),full);assert(full.includes('上次看到充足'));
// Starting and cancelling shows nothing; one minute there does.
s.placeState.stocks[point]=1;assert(startLifeActivity('herb',60,{mode:'time'},null,'steady','passive',point));endWaitActivity();assert.equal(know(point).observedAt,found);
assert(startLifeActivity('herb',60,{mode:'time'},null,'steady','passive',point));advanceLifeActivity(1);endWaitActivity();assert.deepEqual(know(point),{observedAt:s.worldMinute,condition:'scarce'});
// An empty point is found out after one minute, then not offered again today.
s.placeState.stocks[point]=0;{const r=run(60,'herb',60,{mode:'time'},point);assert.equal(r.outcome,'stopped');assert.equal(r.reason,'resource-empty');assert.equal(r.endMinute-r.startMinute,1);}
assert.equal(know(point).condition,'depleted');assert.equal(lifeActionReason('herb',point),'資源暫無');assert(!startLifeActivity('herb',60,{mode:'time'},null,'steady','passive',point));
s.worldMinute+=MINUTES_PER_DAY;assert.equal(lifeActionReason('herb',point),'');s.worldMinute-=MINUTES_PER_DAY;
// One searched minute confirms it; the quick check is that search and nothing more.
s.placeState.stocks[point]=8;{const before=JSON.stringify(s.chronicle.surveys),r0=s.r;checkKnownPoints();if(s.playerActivity)advanceLifeActivity(5);const r=s.activityResult;
 assert.equal(r.outcome,'completed');assert.equal(r.endMinute-r.startMinute,1);assert.deepEqual(r.checked,[point]);assert.deepEqual(know(point),{observedAt:s.worldMinute,condition:'available'});
 assert.equal(JSON.stringify(s.chronicle.surveys),before);assert(activitySummary(r).includes('隱蔽藥草點（藥草）充足'));assert(validRelease(JSON.parse(JSON.stringify(s))));
 for(const bad of [[],[point,point],[ordinary],['no']]){const w=JSON.parse(JSON.stringify(s));w.activityResult.checked=bad;assert(!validRelease(w),JSON.stringify(bad));}}
// The same search gives the same result however its time is divided.
{const start=JSON.stringify(s),go=parts=>{s=hydrateJourney(JSON.parse(start));assert(startLifeActivity('explore',90));for(const m of parts)advanceLifeActivity(m);return JSON.stringify(s);};assert.equal(go([90]),go([1,30,59]));}
// Two points need two minutes; one minute confirms one of them.
{enter();discoverResource(s,s.player,resourceById(point));const other='cache-mine',d=resourceDefinitions.find(d=>d.id===other),list=knownSpecialPoints;
 knownSpecialPoints=()=>[resourceById(point),d];s.player.placeKnowledge.places[d.scope]={located:true,visited:true,observedAt:s.worldMinute};s.player.placeKnowledge.resources[other]={observedAt:s.worldMinute,condition:'available'};
 const seen=new Set();for(let k=0;k<12;k++){const r=run(1,'explore',1);assert.equal(r.checked.length,1);seen.add(r.checked[0]);}assert.equal(seen.size,2);
 const r=run(9,'explore',9,{mode:'condition',condition:'points'});assert.equal(r.endMinute-r.startMinute,2);assert.equal(r.checked.length,2);knownSpecialPoints=list;}
// A cache seen empty is finished: nothing left to check.
{enter('abandoned-mine');const cache='cache-mine';discoverResource(s,s.player,resourceById(cache));assert.equal(knownSpecialPoints().length,1);s.placeState.stocks[cache]=0;
 const r=run(60,'food',60,{mode:'time'},cache);assert.equal(r.reason,'cache-empty');assert.equal(r.endMinute-r.startMinute,1);assert.equal(knownSpecialPoints().length,0);assert.equal(lifeActionReason('food',cache),'殘留物資已取完');}
console.log('PASS resource observation');
`)({getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem(){},removeItem(){}},()=>true,()=>{},assert);
