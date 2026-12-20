'use strict';
// Goals, tallies and surveys of the released v:6 model, driven by the real game functions.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const tail=`
render=()=>{};playLifeActivity=()=>true;
const copy=x=>JSON.parse(JSON.stringify(x)),stamps=()=>Object.keys(s.chronicle.stamps).sort(),counts=()=>s.chronicle.counts;
const journey=()=>{newGame('手札驗收','42');for(const n of s.npcs){n.food=20;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}};
const explore=(chance,minutes=120)=>{const keep=CONFIG.placeExploration.activeChance;CONFIG.placeExploration.activeChance=chance;try{assert(startLifeActivity('explore',minutes));advanceLifeActivity(minutes);}finally{CONFIG.placeExploration.activeChance=keep;}dismissActivityResult();};
journey();
assert(validRelease(s));assert(chronicleComplete(s));assert.deepEqual(stamps(),[]);
assert.deepEqual(Object.values(counts()),CHRONICLE_COUNTS.map(()=>0));

// A stamp stays after the money is spent, is dated, and is written to the journal once.
s.player.gold=200;commit();assert.deepEqual(stamps(),['savings']);assert.equal(s.chronicle.stamps.savings,s.day);
s.player.gold=0;commit();s.player.gold=250;commit();
assert.deepEqual(stamps(),['savings']);assert.equal(s.log.filter(e=>e.m==='journal.stamp'&&e.a.stamp==='savings').length,1);

// One finished job is one tally; NPC work is not counted.
journey();assert(startLifeActivity('work'));advanceLifeActivity(s.playerActivity.duration);
assert.equal(counts().works,s.activityResult.produced);assert(counts().works>0);assert(stamps().includes('work'));assert(validRelease(s));

// Town and wild visits come from what the traveller has seen.
for(let i=0;i<towns.length;i++){observePlace(s,s.player,'town-'+i);commit();assert.equal(stamps().includes('afar'),i>0);assert.equal(stamps().includes('towns'),i===towns.length-1);}

// Both kinds of commission use the same tally; a victory and a flight are told apart.
for(let i=0;i<3;i++){const q={id:++s.qid,type:'hunt',from:s.player.loc,to:s.player.loc,reward:1,until:s.day+1,status:'active',done:true};
  const keep=settleTownQuestReward;settleTownQuestReward=()=>true;try{s.quests.push(q);complete(q.id);}finally{settleTownQuestReward=keep;}s.quests=s.quests.filter(x=>x!==q);assert.equal(counts().quests,i+1);assert.equal(stamps().includes('trust'),i===2);}
for(const [outcome,key] of [['fled','fled'],['victory','won'],['dead',null]]){const before=copy(counts());s.battle={hp:1,max:1,atk:1,hunt:false};beginBattleRecord(false);endBattleRecord(outcome,'battle.fled');s.battle=null;if(key)before[key]++;assert.deepEqual(counts(),before);}
commit();assert(stamps().includes('victory'));

// Duties: a completed one counts, a cancelled one does not.
{const keep=[securityJob,settleAssetMoves],job={loc:0,wage:1,key:'x',type:'guard'};settleAssetMoves=()=>true;
 try{for(const done of [false,true]){securityJob=()=>job;const before=counts().duties;finishSecurity(s.player,done);assert.equal(counts().duties,before+Number(done));}}finally{[securityJob,settleAssetMoves]=keep;}}

// Surveys: active exploration only, five kept per place, the total never lost.
journey();{
  const site=placeDefinitions.find(p=>p.kind==='site').id;
  observePlace(s,s.player,site);s.playerLocal={placeId:site};
  for(const l of localLinks)if([l.a,l.b].some(e=>e.placeId===site))discoverLink(s,s.player,l);
  s.player.food=200;commit();assert(stamps().includes('wild'));assert(validRelease(s),'site fixture');
  explore(0);assert.equal(counts().finds,0);assert(!stamps().includes('find'));
  const row=s.chronicle.surveys[site];assert.deepEqual(row,{count:1,recent:[{at:s.worldMinute,minutes:120,found:0}]});
  for(let i=0;i<6;i++){s.player.satiety=s.player.stamina=6000;explore(1,60);}
  assert.equal(row.count,7);assert.equal(row.recent.length,5);assert.equal(counts().explorations,7);assert.equal(row.recent[0].at,s.worldMinute);
  assert(counts().finds>0);assert(stamps().includes('find'));
  const before=copy(s.chronicle.surveys);assert(startLifeActivity('rest',60));advanceLifeActivity(60);dismissActivityResult();assert.deepEqual(s.chronicle.surveys,before);
  assert(validRelease(s));
}
// Thirty days are complete on the thirty-first.
{const goal=JOURNEY_GOALS.find(g=>g.id==='month');assert(goal.value({day:30})<goal.need);assert(goal.value({day:31})>=goal.need);}

// Round trip, then a save from before the field existed.
const saved=copy(s);assert.deepEqual(copy(hydrateJourney(copy(saved))),saved);assert.deepEqual(JSON.parse(localStorage.getItem(KEY)),saved);
const old=copy(saved);delete old.chronicle;assert(validRelease(old));
const opened=hydrateJourney(copy(old));
assert(validRelease(opened));assert(!chronicleComplete(opened));assert.equal(opened.chronicle.since,opened.worldMinute);
assert.deepEqual(opened.chronicle.stamps,{wild:0});assert(Object.values(opened.chronicle.counts).every(n=>n===0));assert.deepEqual(opened.chronicle.surveys,{});
{const rich=copy(old);rich.player.gold=300;assert.deepEqual(ensureChronicle(rich).chronicle.stamps,{savings:0,wild:0});}
{const rest=copy(opened);delete rest.chronicle;assert.deepEqual(rest,old,'only the new field is added');}
s=opened;const lines=s.log.length;commit();assert.equal(s.log.length,lines,'earlier goals are not announced again');
assert.deepEqual(copy(hydrateJourney(copy(s))),copy(s));

// Damaged records are refused.
const site=Object.keys(saved.chronicle.surveys)[0];
for(const [name,change] of Object.entries({
  nothing:x=>{x.chronicle=null;},extra:x=>{x.chronicle.note=1;},since:x=>{x.chronicle.since=x.worldMinute+1;},
  count:x=>{x.chronicle.counts.won=-1;},missing:x=>{delete x.chronicle.counts.won;},unknown:x=>{x.chronicle.stamps.rich=1;},
  future:x=>{x.chronicle.stamps.work=x.day+1;},undated:x=>{x.chronicle.stamps.work=0;},total:x=>{x.chronicle.counts.explorations++;},
  place:x=>{x.chronicle.surveys.nowhere=x.chronicle.surveys[site];delete x.chronicle.surveys[site];},
  long:x=>{x.chronicle.surveys[site].recent.push(x.chronicle.surveys[site].recent[4]);},order:x=>{x.chronicle.surveys[site].recent.reverse();},
  found:x=>{x.chronicle.surveys[site].recent[0].found='1';}
})){const x=copy(saved);change(x);assert.equal(validRelease(x),false,name);}
assert.equal(validRelease({...saved,v:5}),false);
return true;
`;
const mem=new Map();
const run=new Function('document','localStorage','confirm','alert','assert',source+tail);
run({getElementById:()=>({innerHTML:''})},{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)},()=>true,()=>{},assert);
console.log('PASS journey goals, tallies, surveys, older v:6 saves and damaged records');
