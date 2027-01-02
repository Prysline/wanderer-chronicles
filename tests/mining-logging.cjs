'use strict';
// Cutting wood and mining: one set of rules for the player and NPCs, and every piece of wood accounted for.
// Usage: node tests/mining-logging.cjs [part ...]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const copy=x=>JSON.parse(JSON.stringify(x)),KEY='wanderer_sandbox_v6';
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
assert.equal(source.split("RELEASE_MODEL='world-v30'").length,2);
function load({model='world-v30',extra=''}={}){
  const app={innerHTML:''},memory=new Map(),fields={name:{value:'旅人'},seed:{value:'42'}};
  const g=new Function('document','localStorage','confirm','alert',source.replace("RELEASE_MODEL='world-v30'",`RELEASE_MODEL='${model}'`)+extra+'\nreturn {run(code){return eval(code)},get s(){return s},set s(v){s=v}};')(
    {getElementById:id=>id==='app'?app:fields[id]??null,querySelector:()=>null,querySelectorAll:()=>[],activeElement:null},
    {getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},()=>true,()=>{});
  return Object.assign(g,{app,memory});
}
// A town or a wild place with everybody else kept waiting, so only the actor under test changes things.
function quiet(g,loc,place=null){
  const {run}=g;run("newGame('採集','42')");const w=g.s,p=w.player;run('CONFIG').visitor.maxActive=0;
  for(const n of w.npcs){n.food=30;n.stamina=6000;n.satiety=6000;delete n.npcActivity;run('startNpcActivity')(n,'wait','unknown',20000);}
  Object.assign(p,{loc,food:20,stamina:6000,satiety:6000});
  if(place){w.playerLocal={placeId:place};for(const l of run('localLinks'))if(!p.placeKnowledge.routes.includes(l.id))run('discoverLink')(w,p,l);}
  run('observePlace')(w,p,place??'town-'+loc);run('reconcileLifeProgress')();w.log=[];return w;
}
const count=(w,m)=>w.log.filter(e=>e.m===m).length;

function places(){
  const g=load(),{run}=g,defs=run('resourceDefinitions'),at=kind=>defs.filter(d=>d.kind===kind).map(d=>[d.scope,d.capacity,d.recovery]);
  assert.deepEqual(at('wood'),[['town-0',8,1],['town-1',8,1],['town-2',8,1],['town-4',8,1],['woodland',24,4]]);
  assert.deepEqual(at('iron'),[['abandoned-mine',16,1]]);
  assert.deepEqual(run('towns').map(t=>t.wood),[4,5,3,7,5]);assert.deepEqual(run('CONFIG').materials.wood.useEvery,[3,3,3,2,10]);
  assert(!run('goods').includes('礦石'),'mining gives iron at once');
  // Release rules before this one have neither the good nor the work.
  const old=load({model:'world-v27'});assert(!old.run('goodIds').includes('wood'));assert.deepEqual(old.run('MATERIAL_WORK'),[]);
  old.run("newGame('舊','42')");assert(!JSON.stringify(old.s).includes('wood"'));assert.equal(old.run("startLifeActivity('wood')"),false);
  console.log('PASS: where wood and iron are, and earlier rules without them');
}

function player(){
  const g=load(),{run}=g,work=(kind,minutes)=>{const ok=run('startLifeActivity')(kind,minutes);if(ok)run('advanceLifeActivity')(minutes);return ok;};
  // By hand beside a town: one piece an hour, five percent of stamina an hour, until none is left.
  let w=quiet(g,0),p=w.player;p.gear.slots.tool=null;p.gear.items=p.gear.items.filter(i=>i.type!=='workTool');
  assert(work('wood',60));assert.equal(p.wood,1);assert.equal(p.stamina,5700);assert.equal(w.placeState.stocks['town-0:wood'],7);
  assert.equal(count(w,'journal.wood-cut-own'),1);assert.equal(w.activityResult.wood,1);assert.equal(p.iron,0);
  assert(run('validRelease')(copy(w)));run('render()');
  // Half an hour is kept on record and finished later in the same town.
  assert(work('wood',30));assert.equal(p.wood,1);assert(p.lifeProgress.wood>0);
  const back=run('hydrateJourney')(copy(w));g.s=w;assert.equal(back.player.lifeProgress.wood,p.lifeProgress.wood);
  for(const spoil of [x=>delete x.player.lifeProgress.wood,x=>x.player.lifeProgress.wood=-1,x=>x.player.lifeProgress.wood=6000,x=>x.player.lifeProgress.iron=1.5,x=>x.player.lifeProgress.woodTarget='town-1:wood',
    x=>delete x.player.wood,x=>x.player.wood=-1,x=>x.towns[0].stock.pop(),x=>delete x.placeState.stocks['town-0:wood'],x=>x.placeState.stocks['town-0:wood']=9]){const x=copy(w);spoil(x);assert(!run('validRelease')(x),spoil.toString());}
  assert(work('wood',30));assert.equal(p.wood,2);
  // Selling is an ordinary sale; the price falls as the town fills up.
  const gold=p.gold,stock=w.towns[0].stock[4],pay=run('salePriceFor')(p,0,4);run('trade(4,false)');assert.equal(p.wood,1);assert.equal(p.gold,gold+pay);assert.equal(w.towns[0].stock[4],stock+1);
  // The last piece takes four hours, as with food: scarce places are slow. Then nothing is left.
  p.stamina=6000;w.placeState.stocks['town-0:wood']=1;assert(work('wood',180));assert.equal(p.wood,1);assert(work('wood',60));
  assert.equal(p.wood,2);assert.equal(w.activityResult.reason,'resource-empty');assert.equal(run('startLifeActivity')('wood',60),false);
  // Grey rock town has no wood to cut, and only the mine gives iron.
  w=quiet(g,3);assert.equal(work('wood',60),false);assert.equal(work('iron',60),false);
  assert(!run('lifeActionOffered')('wood')&&!run('lifeActionOffered')('iron'));
  // A work tool brings one more after four effective hours and wears down, for wood as for iron.
  for(const [kind,loc,place] of [['wood',0,'woodland'],['iron',3,'abandoned-mine']]){
    w=quiet(g,loc,place);p=w.player;const E=run('Equipment'),tool=E.grant(w,p,'workTool');E.equip(w,p,tool.id);
    const before=p[kind],left=w.placeState.stocks[place+':'+kind];assert(work(kind,240),place);
    const got=p[kind]-before;assert.equal(got,5,kind);assert.equal(w.placeState.stocks[place+':'+kind],left-got);
    assert(p.gear.items.find(i=>i.id===tool.id).durability<100,'worn');assert(run('validRelease')(copy(w)));
    assert.equal(count(w,kind==='wood'?'journal.wood-cut-own':'journal.iron-mined-own'),4);
  }
  // Leftovers in the mine are still there beside the iron being mined.
  assert.equal(w.placeState.stocks['cache-mine'],2);
  console.log('PASS: the player cuts wood and mines, with a tool, unfinished work, saves and sale');
}

// The player may stop once a place's stock turns scarce, whoever took the last of the plenty.
function scarce(){
  const g=load(),{run}=g,stop={mode:'condition',condition:'scarce'},id='town-0:wood';
  const begin=(kind='wood',minutes=null,target=null)=>run('startLifeActivity')(kind,minutes,{...stop},null,'steady','passive',target);
  const bare=p=>{p.gear.slots.tool=null;p.gear.items=p.gear.items.filter(i=>i.type!=='workTool');};
  // Eight at most, so three left is the first scarce count: five pieces are cut.
  let w=quiet(g,0),p=w.player;bare(p);w.placeState.stocks[id]=8;const r0=w.r;
  assert(begin());assert.equal(w.playerActivity.duration,600);assert(run('validRelease')(copy(w)));
  run('advanceLifeActivity')(600);let r=w.activityResult;
  assert.equal(p.wood,5);assert.equal(w.placeState.stocks[id],3);assert.deepEqual([r.outcome,r.reason,r.endMinute-r.startMinute],['completed','resource-scarce',300]);
  assert(run('validRelease')(copy(w)));run('render()');assert(g.app.innerHTML.includes('資源已變稀少'));
  // It cannot be chosen again while scarce; time still works, and the screen says so.
  assert.equal(begin(),false);
  const plan=o=>run('lifeAdjustmentEstimate')({...run('adjustmentDefaults')('wood'),mode:'condition',...o});
  assert.equal(plan({}).met,true);assert.equal(run('lifeAdjustmentSummary')({...run('adjustmentDefaults')('wood'),mode:'condition'}),'資源變稀少時');assert(plan({}).text.includes('資源已經稀少'));assert(run("startLifeActivity('wood',60)"));run('finishLifeActivity')('interrupted');
  // A limit ends it first. The forecast never tells the hidden count.
  w.placeState.stocks[id]=8;const full=JSON.stringify(plan({}).text);w.placeState.stocks[id]=5;assert.equal(JSON.stringify(plan({}).text),full);
  assert(begin('wood',60));run('advanceLifeActivity')(60);assert.deepEqual([w.activityResult.outcome,w.activityResult.reason,w.placeState.stocks[id]],['stopped','time-limit',4]);
  // Somebody else's cutting counts too, before the player's own piece is done.
  w=quiet(g,0);p=w.player;bare(p);w.placeState.stocks[id]=4;const n=w.npcs.find(x=>!run('isVisitor')(x));n.loc=0;delete n.npcActivity;assert(run('startNpcActivity')(n,'wood','cut-wood'));n.npcProgress.wood=3000;
  assert(begin());run('advanceLifeActivity')(240);r=w.activityResult;
  assert.equal(r.reason,'resource-scarce');assert.equal(p.wood,0);assert(r.endMinute-r.startMinute<60&&p.lifeProgress.wood>0);assert.equal(w.placeState.stocks[id],3);
  // Paused and loaded again it still ends the same way.
  w=quiet(g,0);bare(w.player);w.placeState.stocks[id]=8;assert(begin());run('advanceLifeActivity')(90);g.s=run('hydrateJourney')(copy(w));assert.equal(g.s.playerActivity.state,'paused');assert(run('resumeWaitActivity()'));
  assert.deepEqual([g.s.activityResult.reason,g.s.player.wood],['resource-scarce',5]);
  // Only gathering has this choice, and the choice is remembered beside the others.
  for(const kind of ['work','rest','explore','wait'])assert(!run('validLifeStop')(kind,stop),kind);
  assert(!run('validLifeStop')('wood',{...stop,target:1})&&!run('validLifeStop')('wood',{mode:'condition',condition:'both'}));
  for(const kind of ['food','herb','wood','iron'])assert(run('validLifeStop')(kind,stop),kind);
  g.s=w=quiet(g,0);w.placeState.stocks[id]=8;run("toggleLifeAdjust('wood')");run("setLifeAdjustMode('condition')");assert(g.app.innerHTML.includes('資源變稀少時停止，最多 10 小時'));
  assert.equal(run('startRememberedAdjustment')(run('lifeAdjust')),true);assert.deepEqual(w.activityResult.stop,stop);
  assert.deepEqual([run("readLifeAdjustment('wood')").mode,run("readLifeAdjustment('wood')").condition],['condition','scarce']);
  // Choices stored before this one carried the resting condition for every activity.
  g.memory.set('wanderer_life_adjust_v1',JSON.stringify({wood:{mode:'time',minutes:'60',condition:'both'}}));assert.equal(run("readLifeAdjustment('wood')").condition,'scarce');
  // A herb point is judged by the last sight; a scarce one is found out after a minute.
  g.s=w=quiet(g,0,'woodland');const point='point-woodland-herb';run('discoverResource')(w,w.player,run('resourceById')(point));w.placeState.stocks[point]=1;
  assert.equal(w.player.placeKnowledge.resources[point].condition,'available');assert(begin('herb',null,point));run('advanceLifeActivity')(60);
  r=w.activityResult;assert.deepEqual([r.reason,r.endMinute-r.startMinute],['resource-scarce',1]);assert.equal(begin('herb',null,point),false);
  console.log('PASS: gathering that stops when the stock turns scarce');
}

function npcs(){
  const g=load(),{run}=g;
  // The same amounts as for the player, and no shopping for a work tool because of it.
  for(const [kind,loc,place,code] of [['wood',0,null,'cut-wood'],['iron',3,'abandoned-mine','mine-iron']]){
    const w=quiet(g,loc,place),n=w.npcs.find(n=>n.role==='hunter');run('observePlace')(w,n,place??'town-'+loc);
    n.loc=loc;delete n.npcActivity;n.npcProgress.loc=loc;n.gear.items=n.gear.items.filter(i=>i.type!=='workTool');n.gear.slots.tool=null;
    if(place)n.npcLocal={home:loc,purpose:kind,returning:false,visited:[place],surveyed:[],placeId:place};
    const gear=()=>JSON.stringify(run('personWantedGear')(n));run('startNpcActivity')(n,'rest','rest',60);const usual=gear();delete n.npcActivity;
    assert(run('startNpcActivity')(n,kind,code),kind);assert.deepEqual(copy(n.action),{id:code});assert.equal(n.npcGoal,code);
    assert(!JSON.parse(gear()).includes('workTool'),'no work tool wanted');assert.equal(gear(),usual);
    const shown=run('npcActionText')(n);if(place){delete w.playerLocal;assert.notEqual(run('npcActionText')(n),shown,'unseen, mining reads as a search');w.playerLocal={placeId:place};}
    const good=run('goodIds').indexOf(kind),held=()=>n.cargo[good]+w.towns[loc].stock[good]+(n.craft?run('craftNeeds')(n.craft.kind).find(([g])=>g===good)?.[1]??0:0),had=held(),id=(place??'town-'+loc)+':'+kind,left=w.placeState.stocks[id];assert(run('startLifeActivity')('wait',60));run('advanceLifeActivity')(60);assert.equal(held(),had+1,kind+' in hand, sold or put to use at once');assert.equal(w.placeState.stocks[id],left-1);
  }
  assert(!run('npcActionText')({action:{id:'travel',to:'town-3',goal:'mine-iron'}}).includes('採礦'));
  // What an NPC mines far away is not written down; in sight it is.
  const w=quiet(g,3,'abandoned-mine'),n=w.npcs[0];n.npcLocal={placeId:'abandoned-mine'};run('logGathered')(n,'iron',1);assert.equal(count(w,'journal.iron-mined'),1);
  delete w.playerLocal;run('logGathered')(n,'iron',1);assert.equal(count(w,'journal.iron-mined'),1);
  console.log('PASS: NPCs follow the same rules, buy no tool for it, and do not give away the mine');
}

// Wood only comes from cutting and the two towns that make it, and only leaves by being burned, made into barrels and pots or carried off by a visitor.
function ledger(){
  const g=load({extra:`
const flow={made:0,used:0,cut:0,out:0,mined:0,crafted:0};
{const f=craftStep;craftStep=(n,u)=>{const k=n.craft.kind,r=f(n,u);if(r)flow.crafted+={barrel:2,pot:1}[k]??0;return r;};}
{const f=settleBackgroundGood;settleBackgroundGood=(...a)=>{const r=f(...a);if(r&&a[2]===4){flow.made+=r.produced;flow.used+=r.consumed;}return r;};}
{const f=settleGatherClaims;settleGatherClaims=c=>{const r=f(c);for(const x of c){const q=x.baseGranted+x.toolGranted;if(/:wood$/.test(x.id))flow.cut+=q;if(/:iron$/.test(x.id))flow.mined+=q;}return r;};}
// An unfinished barrel holds its two pieces of wood, a pot its one.
const inHand=n=>({barrel:2,pot:1})[n.craft?.kind]??0;
const woodHeld=()=>s.player.wood+inHand(s.player)+s.towns.reduce((a,t)=>a+t.stock[4],0)+[...s.npcs,...(s.dormantVisitors??[])].reduce((a,n)=>a+n.cargo[4]+inHand(n),0);
{const f=expireVisitors;expireVisitors=()=>{const b=woodHeld(),r=f();flow.out+=b-woodHeld();return r;};}`}),{run}=g,total={};
  run('render=()=>{};commit=()=>{};save=()=>{}');
  for(const seed of ['1','42']){
    run('newGame')('帳目',seed);const w=g.s,opening=run('woodHeld()');for(const k of ['made','used','cut','out','mined','crafted'])run('flow')[k]=0;
    for(let day=0;day<90;day++){
      run('advanceWorldDay()');const f=run('flow');
      assert.equal(run('woodHeld()'),opening+f.made+f.cut-f.used-f.out-f.crafted,`seed ${seed} day ${day}`);
      assert(!w.quests.some(q=>q.type==='delivery'&&q.g===4),'no contracts for wood');
      assert(w.npcs.every(n=>n.role!=='merchant'||run('isVisitor')(n)||!n.cargo[4]||['barrel','pot'].includes(n.craftJob?.kind)),'merchants only carry wood to make barrels and pots');
      assert(w.externalEconomy.rows.every(r=>r.imports[4]==='0'&&r.exports[4]==='0'),'none beyond the five towns');
      if(day%15===14){assert(run('validRelease')(copy(w)));const x=run('hydrateJourney')(copy(w));g.s=w;assert(run('validRelease')(copy(x)));}
    }
    for(const [k,v] of Object.entries(run('flow')))total[k]=(total[k]??0)+v;
  }
  assert(total.made>0&&total.used>0&&total.cut>0&&total.crafted>0);
  console.log('PASS: every piece of wood is accounted for, day by day',JSON.stringify(total));
}

const parts={places,player,scarce,npcs,ledger},chosen=process.argv.slice(2);
for(const p of chosen.length?chosen:Object.keys(parts))parts[p]();
