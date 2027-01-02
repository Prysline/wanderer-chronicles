'use strict';
// Simple crafting: salve and barrels, the unfinished piece, healing, NPC makers and a full account of the goods.
// Usage: node tests/simple-crafting.cjs [part ...]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const copy=x=>JSON.parse(JSON.stringify(x));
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
  const {run}=g;run("newGame('製作','42')");const w=g.s,p=w.player;run('CONFIG').visitor.maxActive=0;run('askConfirm=()=>true;playLifeActivity=()=>true');
  for(const n of w.npcs){n.food=30;n.stamina=6000;n.satiety=6000;delete n.npcActivity;run('startNpcActivity')(n,'wait','unknown',20000);}
  Object.assign(p,{loc,food:20,stamina:6000,satiety:6000});
  if(place){w.playerLocal={placeId:place};for(const l of run('localLinks'))if(!p.placeKnowledge.routes.includes(l.id))run('discoverLink')(w,p,l);}
  run('observePlace')(w,p,place??'town-'+loc);run('reconcileLifeProgress')();w.log=[];return w;
}
const count=(w,m)=>w.log.filter(e=>e.m===m).length;

function rules(){
  const g=load(),{run}=g,c=run('CONFIG'),column=k=>run('towns').map(t=>t[k]);
  assert.deepEqual(copy(c.craft.recipes),{salve:{from:'herb',need:3,gives:2},barrel:{from:'wood',need:2,gives:1}});
  assert.deepEqual(column('salve'),[20,13,10,24,20]);assert.deepEqual(column('barrel'),[10,12,8,16,14]);
  for(const k of ['salve','barrel']){
    assert.equal(c.minuteLife.duration[k],120);assert.equal(c.minuteLife.staminaRate[k],-5);
    assert.deepEqual([c.materials[k].target,c.materials[k].useEvery,c.materials[k].noContract],[3,[10,10,10,10,10],true]);
  }
  assert.equal(c.survival.salveRecovery,8);
  const old=load({model:'world-v28'});assert.deepEqual(old.run('CRAFT_KINDS'),[]);assert(!old.run('goodIds').includes('salve'));
  old.run("newGame('舊','42')");assert.equal(old.run("startLifeActivity('salve')"),false);assert(!old.run('lifeActionsPanel()').includes('傷藥'));
  console.log('PASS: recipes, prices and earlier rules without crafting');
}

function player(){
  const g=load(),{run}=g,start=(...a)=>run('startLifeActivity')(...a),go=n=>run('advanceLifeActivity')(n);
  // Two hours turn three herbs into two pieces of salve.
  let w=quiet(g,2),p=w.player;assert.equal(start('salve',120),false,'nothing to make it from');
  p.herb=4;assert(start('salve',120));assert.equal(p.herb,1);assert.deepEqual(copy(p.craft),{kind:'salve',units:0});
  go(120);assert.deepEqual([p.herb,p.salve,p.stamina],[1,2,5400]);assert(!Object.hasOwn(p,'craft'));
  assert.equal(count(w,'journal.crafted-own'),1);assert.equal(w.activityResult.produced,2);assert(run('validRelease')(copy(w)));run('render()');assert(g.app.innerHTML.includes('傷藥 +2'));
  // An hour is kept, with its materials, through a save and in another place.
  w=quiet(g,0);p=w.player;p.wood=5;assert(start('barrel',60));go(60);assert.deepEqual([p.wood,p.barrel],[3,0]);const half=p.craft.units;assert(half>0);
  assert(run('validRelease')(copy(w)));g.s=w=run('hydrateJourney')(copy(w));p=w.player;assert.equal(p.craft.units,half);
  p.herb=9;assert.equal(start('salve',60),false,'one piece at a time');run('render()');assert(g.app.innerHTML.includes('未完成：木桶'));
  w.playerLocal={placeId:'woodland'};for(const l of run('localLinks'))if(!p.placeKnowledge.routes.includes(l.id))run('discoverLink')(w,p,l);
  run('observePlace')(w,p,'woodland');run('reconcileLifeProgress')();assert(start('barrel',60),'the wild will do');go(60);assert.deepEqual([p.wood,p.barrel],[3,1]);assert(!p.craft);assert(run('validRelease')(copy(w)));
  // Broken records are refused.
  assert(start('barrel',60));go(30);
  for(const spoil of [x=>x.player.craft.units=-1,x=>x.player.craft.units=12000,x=>x.player.craft.units=.5,x=>x.player.craft.kind='food',x=>x.player.craft.more=1,x=>x.player.craft=null,x=>delete x.player.craft,x=>x.player.craft.kind='salve',x=>x.player.salve=-1]){const x=copy(w);spoil(x);assert(!run('validRelease')(x),spoil.toString());}
  run('finishLifeActivity')('interrupted');
  // Giving up returns the materials and loses the progress.
  assert(run('dropCraft()'));assert.deepEqual([p.wood,p.barrel],[3,1]);assert(!p.craft);assert.equal(run('dropCraft()'),false);
  // Batches follow each other until the goal, or until the materials are gone.
  w=quiet(g,0);p=w.player;p.wood=5;assert(start('barrel',600));go(600);assert.deepEqual([p.wood,p.barrel,w.activityResult.reason],[1,2,'no-material']);
  p.wood=10;assert(start('barrel',null,{mode:'amount',target:3}));go(1000);assert.deepEqual([p.barrel,w.activityResult.outcome],[5,'completed']);assert(!p.craft,'no piece begun after the goal');
  // Tired hands take longer; the estimate says the same.
  w=quiet(g,0);p=w.player;p.stamina=2000;p.wood=2;const slow=run('lifeEfficiency')(2000);assert(slow<100);assert(start('barrel',600));go(600);
  assert(w.activityResult.endMinute-w.activityResult.startMinute>120);assert.equal(p.barrel,1);
  // On the way it goes at half speed, and the estimate knows it.
  w=quiet(g,0);p=w.player;p.wood=2;p.food=30;
  assert(start('travel',480,{mode:'time'},1,'steady','avoid'),'set out');go(30);assert(run('parkPlayerRoad')());delete w.activityResult;assert(w.playerRoad,'stopped on the road');
  const e=run('lifeAdjustmentEstimate')({...run('adjustmentDefaults')('barrel'),mode:'amount',target:'1'});assert(e.text.includes('製作木桶 1 份'),e.text);
  assert(start('barrel',120));go(120);assert.equal(p.barrel,0);assert(p.craft.units<=6000,'half done at most');assert(run('validRelease')(copy(w)));
  assert(start('barrel',240));go(240);assert.equal(p.barrel,1);
  // Practice counts as labour, with agility and intellect.
  for(const k of ['salve','barrel'])assert.deepEqual(copy(run('DATA').abilityActions[k]),[4,1,3]);
  console.log('PASS: the player makes things, stops, carries on elsewhere, gives up and runs out');
}

function screen(){
  const g=load(),{run}=g;let w=quiet(g,0),p=w.player;run('render()');
  const reason=k=>run('lifeActionReason')(k);assert.equal(reason('barrel'),'木材不足（0／2）');assert.equal(reason('salve'),'藥草不足（'+p.herb+'／3）');
  p.wood=4;assert.equal(reason('barrel'),'');
  const plan=o=>run('lifeAdjustmentEstimate')({...run('adjustmentDefaults')('barrel'),...o});
  let e=plan({mode:'time',minutes:'120'});assert(e.text.includes('製作木桶 1 份'),e.text);assert(!e.zero);
  assert(plan({mode:'time',minutes:'60'}).zero,'less than one batch is flagged');
  e=plan({mode:'amount',target:'9'});assert(e.text.includes('現有材料最多做 2 份'),e.text);
  // The forecast is what happens.
  assert(run("startLifeActivity('barrel',null,{mode:'amount',target:2})"));run('advanceLifeActivity')(240);assert.equal(p.barrel,2);
  // Crafted goods are listed with the other consumables, wood with the materials.
  assert(!run('isMaterialGood')(5)&&!run('isMaterialGood')(6)&&run('isMaterialGood')(4)&&!run('isMaterialGood')(0));
  assert.equal(run('goodEffect')(5),'恢復 8 生命');assert.equal(run('goodEffect')(6),'');
  console.log('PASS: reasons, estimates and lists');
}

function healing(){
  const g=load(),{run}=g;let w=quiet(g,0),p=w.player;p.salve=2;p.herb=1;p.hp=p.maxhp-10;const hp=p.hp;
  run("heal('salve')");assert.deepEqual([p.hp,p.salve,p.herb],[hp+8,1,1]);assert.equal(count(w,'journal.salve-healed'),1);
  run("heal('salve')");assert.deepEqual([p.hp,p.salve],[p.maxhp,0]);run("heal('salve')");assert.equal(p.salve,0);
  p.hp-=5;run('heal()');assert.deepEqual([p.hp,p.herb],[p.maxhp-2,0]);run("heal('food')");assert.equal(p.food,20);
  // In a fight it takes a turn of its own, like herbs.
  p.salve=1;p.hp=20;w.battle={hp:50,max:50,atk:2,hunt:false,banditId:w.banditState.groups[0].id};run('beginBattleRecord')(false);const valid=run('validRelease')(copy(w));const before=w.worldMinute;run('render()');assert(g.app.innerHTML.includes('使用傷藥'));
  run("heal('salve')");assert.equal(p.salve,0);assert.equal(w.worldMinute-before,5);
  assert(w.battleRecord.lines.some(l=>l.m==='battle.salve-healed'));assert(w.battleRecord.lines.some(l=>l.m==='battle.hurt'),'the bandits strike back');assert.equal(run('validRelease')(copy(w)),valid);
  console.log('PASS: salve heals eight, and takes a turn in a fight');
}

function npcs(){
  const g=load(),{run}=g;
  const w=quiet(g,0),n=w.npcs.find(n=>n.role==='hunter');n.loc=0;delete n.npcActivity;n.npcProgress.loc=0;
  assert.equal(run('startNpcActivity')(n,'barrel','make-goods'),false,'no wood');
  n.cargo[4]=2;assert(run('startNpcActivity')(n,'barrel','make-goods'));assert.equal(n.cargo[4],0);assert.deepEqual(copy(n.action),{id:'make-barrel'});assert(run('npcActionText')(n).includes('製作木桶'));
  assert(run('validRelease')(copy(w)));for(const spoil of [x=>delete x.npcs.find(m=>m.id===n.id).craft,x=>x.npcs.find(m=>m.id===n.id).craft.kind='salve',x=>x.npcs.find(m=>m.id===n.id).craftJob={kind:'salve',to:9}]){const x=copy(w);spoil(x);assert(!run('validRelease')(x));}
  const held=()=>n.cargo[6]+w.towns[0].stock[6],had=held();run("startLifeActivity('wait',120)");run('advanceLifeActivity')(120);assert.equal(held(),had+1);
  // A half-made piece never leaves the region: its materials do, and a visitor kept in mind has neither piece nor plan.
  for(const kept of [false,true]){
    const v=quiet(g,0),m=v.npcs[0];Object.assign(m,{kind:'visitor',visitorUntil:v.day,followed:kept,cargo:run('goodIds').map(()=>0),craft:{kind:'salve',units:5000},craftJob:{kind:'salve',to:null}});delete m.npcActivity;
    run('expireVisitors()');const left=v.log.find(e=>e.m==='journal.visitor-left-goods');assert(left,'left with goods');assert.deepEqual(copy(left.a.goods),[{good:'herb',qty:3}]);
    if(kept){const d=v.dormantVisitors.find(x=>x.id===m.id);assert(d&&!d.craft&&!d.craftJob&&d.cargo[1]===3);}
  }
  // Crafted goods are not passed from person to person, nor asked for in contracts.
  assert.equal(run('personGoodCount')({...n,cargo:[0,0,0,0,0,3,3]},5,'cargo'),0);
  console.log('PASS: NPCs follow the same rules, and visitors leave nothing half-made');
}

// Every herb and piece of wood that goes in, and every good that comes out, is accounted for, day by day.
function ledger(seeds=['1','42']){
  const g=load({extra:`
const flow={made:0,used:0,out:0};const kinds=[5,6,7];
{const f=settleBackgroundGood;settleBackgroundGood=(...a)=>{const r=f(...a);if(r&&kinds.includes(a[2])){flow.used+=r.consumed;if(r.produced)throw Error('towns make none');}return r;};}
{const f=craftStep;craftStep=(n,u)=>{const r=f(n,u);flow.made+=r;return r;};}
const craftedHeld=()=>kinds.reduce((t,g)=>t+s.player[goodIds[g]]+s.towns.reduce((a,x)=>a+x.stock[g],0)+[...s.npcs,...(s.dormantVisitors??[])].reduce((a,n)=>a+n.cargo[g],0),0);
{const f=expireVisitors;expireVisitors=()=>{const b=craftedHeld(),r=f();flow.out+=b-craftedHeld();return r;};}`}),{run}=g,total={};
  run('render=()=>{};commit=()=>{};save=()=>{}');
  for(const seed of seeds){
    run('newGame')('帳目',seed);const w=g.s,opening=run('craftedHeld()');Object.assign(run('flow'),{made:0,used:0,out:0});
    for(let day=0;day<90;day++){
      run('advanceWorldDay()');const f=run('flow');assert.equal(run('craftedHeld()'),opening+f.made-f.used-f.out,`seed ${seed} day ${day}`);
      assert(!w.quests.some(q=>q.type==='delivery'&&q.g>4),'no contracts for crafted goods');
      assert(w.externalEconomy.rows.every(r=>[5,6,7].every(i=>r.imports[i]==='0'&&r.exports[i]==='0')),'none beyond the five towns');
      assert((w.dormantVisitors??[]).every(n=>!n.craft&&!n.craftJob));
      if(day%15===14)assert(run('validRelease')(run('hydrateJourney')(copy(w))));
      g.s=w;
    }
    for(const [k,v] of Object.entries(run('flow')))total[k]=(total[k]??0)+v;
  }
  assert(total.made>0&&total.used>0);console.log('PASS: every crafted good is accounted for, day by day',JSON.stringify(total));
}

const parts={rules,player,screen,healing,npcs,ledger},chosen=process.argv.slice(2);
for(const p of chosen.length?chosen:Object.keys(parts))parts[p]();
