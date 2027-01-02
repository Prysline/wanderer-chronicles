'use strict';
// Rented places and complex crafting: renting, iron pots, gear made by the player, NPC renters and a full account of the goods.
// Usage: node tests/workshop.cjs [part ...]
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
// A town with everybody else kept waiting, and a player with materials and money.
function quiet(g,loc=0){
  const {run}=g;run("newGame('製作','42')");const w=g.s,p=w.player;run('CONFIG').visitor.maxActive=0;run('askConfirm=()=>true;playLifeActivity=()=>true');
  for(const n of w.npcs){n.food=30;n.stamina=6000;n.satiety=6000;delete n.npcActivity;run('startNpcActivity')(n,'wait','unknown',20000);}
  Object.assign(p,{loc,food:20,iron:9,fur:9,wood:9,stamina:6000,satiety:6000});pay(g,p,100);
  run('observePlace')(w,p,'town-'+loc);run('reconcileLifeProgress')();w.log=[];return w;
}
// Money that the world's books know about.
function pay(g,n,gold){if(gold>n.gold)g.run('grantBattleLoot')(g.s,n,gold-n.gold);}
const valid=g=>assert(g.run('validRelease')(copy(g.s)),'valid save');
const count=(w,m)=>w.log.filter(e=>e.m===m).length;
const actions=g=>({start:(k,m=null,stop)=>g.run('startLifeActivity')(k,m,stop),go:(m=9999)=>g.run('advanceLifeActivity')(m),rent:k=>g.run('playerRent')(k),
  make(k,target=1){const ok=this.start(k,null,{mode:'amount',target});if(ok)this.go();return ok;}});

function rules(){
  const g=load(),{run}=g,c=run('CONFIG');
  assert.deepEqual(copy(c.workshop.stations),{forge:[1,0,0,2,0],bench:[0,0,1,0,0]});
  assert.deepEqual([c.workshop.fee,c.workshop.minutes,c.workshop.maxMinutes],[4,240,720]);
  assert.deepEqual(run('towns').map(t=>t.pot),[20,21,20,20,24]);
  // The same material as an order for that piece.
  for(const [k,t] of Object.entries(c.customOrder.types))assert.deepEqual(copy(c.workshop.recipes[k].needs),{[c.gearMaterial.types[k]]:t.qty},k);
  assert.deepEqual(['pot','huntingKnife','herbKnife','workTool','sword','armor'].map(k=>c.minuteLife.duration[k]),[120,180,180,180,360,360]);
  for(const k of run('COMPLEX_KINDS')){assert.equal(c.minuteLife.staminaRate[k],-5);assert.deepEqual(copy(run('DATA').abilityActions[k]),[4,1,3]);}
  const old=load({model:'world-v29'});assert.deepEqual(old.run('COMPLEX_KINDS'),[]);assert(!old.run('goodIds').includes('pot'));
  old.run("newGame('舊','42')");assert.equal(old.run("playerRent('forge')"),false);assert(!old.run('lifeActionsPanel()').includes('鐵鍋'));
  console.log('PASS: places, prices, recipes and earlier rules without them');
}

function renting(){
  const g=load(),{run}=g,a=actions(g);let w=quiet(g),p=w.player;const town=w.economy.accounts[0].gold,refusal=(n,k)=>run('rentRefusal')(n,k);
  assert.equal(a.start('pot'),false,'nowhere to work');assert.equal(refusal(p,'bench'),'none');assert.equal(a.rent('bench'),false);
  assert(a.rent('forge'));assert.deepEqual([p.gold,w.economy.accounts[0].gold,w.worldMinute],[96,town+4,480]);assert.deepEqual(copy(w.rentals),[{by:p.id,town:0,kind:'forge',until:720}]);valid(g);
  // One renter a place, one place a renter, twelve hours at most.
  const n=w.npcs.find(n=>n.role!=='merchant');n.loc=n.npcActivity.loc=n.npcProgress.loc=0;pay(g,n,60);assert.equal(refusal(n,'forge'),'full');
  assert(a.rent('forge')&&a.rent('forge'));assert.equal(refusal(p,'forge'),'max');assert.equal(a.rent('forge'),false);assert.equal(w.rentals[0].until,1200);valid(g);
  assert.equal(count(w,'journal.rented-own'),1);assert.equal(count(w,'journal.rental-extended-own'),2);
  p.loc=3;assert.equal(refusal(p,'forge'),'elsewhere');p.loc=0;
  // Time runs on during anything else, and the place is free again at the exact minute.
  assert(a.start('wait',719));a.go();assert.equal(run('rentalOf')(p).until-w.worldMinute,1);assert(a.start('wait',30));a.go();
  assert(!Object.hasOwn(w,'rentals'));assert.equal(count(w,'journal.rental-over-own'),1);assert.equal(refusal(n,'forge'),'');valid(g);
  // Giving up frees the place without a refund.
  assert(a.rent('forge'));const gold=p.gold;assert(run('leaveRental()'));assert(!Object.hasOwn(w,'rentals'));assert.equal(p.gold,gold);assert.equal(run('leaveRental()'),false);
  p.gold=3;assert.equal(refusal(p,'forge'),'gold');
  // Two forges in the gray town: the third renter has to wait.
  w=quiet(g,3);p=w.player;const [x,y]=w.npcs;for(const m of [x,y]){m.loc=3;pay(g,m,60);delete m.npcActivity;}
  assert(a.rent('forge')&&run('rentStation')(x,'forge'));assert.equal(refusal(y,'forge'),'full');assert.equal(count(w,'journal.rented'),1);
  // Broken records are refused.
  w=quiet(g);a.rent('forge');valid(g);
  for(const spoil of [x=>x.rentals[0].until+=999,x=>x.rentals[0].until=x.worldMinute,x=>x.rentals.push({...x.rentals[0]}),x=>x.rentals.push({...x.rentals[0],by:x.npcs[0].id}),x=>x.rentals[0].town=1,x=>x.rentals[0].kind='bench',
    x=>x.rentals[0].kind='oven',x=>x.rentals[0].by=999,x=>x.rentals[0].more=1,x=>x.rentals=[],x=>x.rentals=null]){const x=copy(w);spoil(x);assert(!run('validRelease')(x),spoil.toString());}
  assert(a.start('pot',60));a.go(10);valid(g);{const x=copy(w);delete x.rentals;assert(!run('validRelease')(x),'no complex work without the place');}
  console.log('PASS: renting, extending, running out, giving up and full places');
}

function making(){
  const g=load(),{run}=g,a=actions(g);let w=quiet(g),p=w.player;
  assert(a.rent('forge'));assert(a.make('pot',2));assert.deepEqual([p.pot,p.iron,p.wood,w.worldMinute],[2,7,7,720]);assert(!w.rentals);valid(g);assert.equal(a.start('pot'),false,'four hours are over');
  for(const [k,loc,station,from,left] of [['huntingKnife',0,'forge','iron',8],['herbKnife',3,'forge','iron',8],['workTool',3,'forge','iron',8],['sword',0,'forge','iron',7],['armor',2,'bench','fur',7]]){
    w=quiet(g,loc);p=w.player;const had=p.gear.items.length;assert(a.rent(station)&&a.rent(station));assert(a.make(k),k);const item=p.gear.items.at(-1);
    assert.equal(p.gear.items.length,had+1);assert.deepEqual([item.type,item.durability,item.maxDurability,p[from]],[k,100,100,left]);
    assert.equal(w.activityResult.produced,1);assert.equal(count(w,'journal.gear-made-own'),1);run('render()');assert(g.app.innerHTML.includes(run('gearName')(k)+' +1'));valid(g);
  }
  // Time runs out half way: materials and progress stay, and the same kind of place elsewhere goes on.
  w=quiet(g);p=w.player;a.rent('forge');assert(a.make('sword'));assert.equal(w.worldMinute,720);assert.deepEqual([p.craft.kind,p.craft.units,p.iron,w.activityResult.reason],['sword',24000,7,'rental-over']);valid(g);
  run('render()');assert(g.app.innerHTML.includes('未完成：短劍 66%')&&g.app.innerHTML.includes('租用任一城的鍛造爐'));
  g.s=w=run('hydrateJourney')(copy(w));p=w.player;p.loc=3;run('reconcileLifeProgress')();run('observePlace')(w,p,'town-3');p.stamina=6000;assert.equal(a.start('pot'),false,'one piece at a time');a.rent('forge');
  assert(a.make('sword'));assert(!p.craft);assert.equal(p.gear.items.at(-1).type,'sword');assert.equal(p.iron,7);valid(g);
  // Giving up returns every material.
  w=quiet(g);p=w.player;a.rent('forge');a.start('pot',30);a.go();assert.deepEqual([p.iron,p.wood],[8,8]);assert(run('dropCraft()'));assert.deepEqual([p.iron,p.wood],[9,9]);valid(g);
  // Out of one of two materials.
  p.iron=1;a.start('pot',240);a.go();assert.deepEqual([p.pot,p.iron,w.activityResult.reason],[1,0,'no-material']);
  console.log('PASS: pots and five kinds of gear, stopped by the time and taken up again elsewhere');
}

function screen(){
  const g=load(),{run}=g,a=actions(g);let w=quiet(g),p=w.player;const reason=k=>run('lifeActionReason')(k),plan=(k,o)=>run('lifeAdjustmentEstimate')({...run('adjustmentDefaults')(k),...o}),offered=()=>run('COMPLEX_KINDS').filter(k=>run('lifeActionOffered')(k));
  assert.deepEqual(copy(offered()),['pot','huntingKnife','herbKnife','workTool','sword']);p.loc=2;assert.deepEqual(copy(offered()),['armor']);p.loc=1;assert.deepEqual(copy(offered()),[]);p.loc=0;
  p.wood=0;assert.equal(reason('pot'),'木材不足（0／1）');p.wood=9;assert.equal(reason('pot'),'先到裝備市集租用鍛造爐');
  const panel=()=>run('stationPanelMarkup')(w);assert(panel().includes('空位 1/1')&&panel().includes('租用 4 小時 4 G')&&panel().includes('可製作：鐵鍋、獵刀、採藥刀、勞作工具、短劍'));
  a.rent('forge');assert.equal(reason('pot'),'');assert(panel().includes('租到 第 1 日 12:00，剩 4 小時')&&panel().includes('續租 4 小時 4 G')&&panel().includes('放棄租用'),panel());
  run('render()');assert(g.app.innerHTML.includes('待辦（1）')&&g.app.innerHTML.includes('青石鎮・鍛造爐')&&g.app.innerHTML.includes('鐵料 1、木材 1・鍛造爐'));
  // The forecast stops with the rental, and says when that leaves a piece half-done.
  let e=plan('sword',{mode:'amount',target:'1'});assert(e.half&&e.zero&&e.expected===240,e.text);assert(e.text.includes('租期剩 4 小時'));
  e=plan('pot',{mode:'amount',target:'5'});assert(!e.half&&!e.zero&&e.count===2,e.text);assert(plan('pot',{mode:'time',minutes:'200'}).half===false);
  a.rent('forge');e=plan('sword',{mode:'amount',target:'1'});assert(!e.half&&e.count===1&&e.text.includes('製作短劍 1 件'));
  assert(plan('sword',{mode:'amount',target:'9'}).half);p.iron=2;e=plan('sword',{mode:'amount',target:'1'});assert(a.make('sword'));assert.equal(w.worldMinute-480,e.expected);
  // Rented by others: when the next one is free; away from home: where the own one is.
  w=quiet(g);p=w.player;const n=w.npcs[0];n.loc=0;pay(g,n,60);delete n.npcActivity;run('rentStation')(n,'forge');assert(panel().includes('已租滿，最早 第 1 日 12:00 空出'));
  w=quiet(g);p=w.player;a.rent('forge');p.loc=2;assert(panel().includes('你已租用青石鎮的鍛造爐'));p.loc=1;assert(panel().includes('這座城沒有'));
  assert(!run('isMaterialGood')(7)&&run('goodEffect')(7)==='');
  run("setLanguage('en')");p.loc=0;run('render()');assert(!/[\u4e00-\u9fff]/.test(panel()+run('lifeActionsPanel')()+run('todoMarkup')([])));
  console.log('PASS: reasons, forecasts, the places tab and the to-do line');
}

function npcs(){
  const g=load(),{run}=g;let w=quiet(g,3),n=w.npcs.find(n=>n.role==='mercenary');
  const idle=(m,loc)=>{m.loc=loc;m.cargo.fill(0);m.npcProgress.loc=loc;delete m.npcActivity;pay(g,m,60);run('observePlace')(w,m,'town-'+loc);};idle(n,3);
  n.cargo[2]=1;n.cargo[4]=1;assert.equal(run('startNpcActivity')(n,'pot','make-goods'),false,'no forge yet');
  // Same rent, materials and time as the player.
  const gold=n.gold;assert(run('rentStation')(n,'forge'));assert.equal(n.gold,gold-4);assert(run('startNpcActivity')(n,'pot','make-goods'));assert.deepEqual([n.cargo[2],n.cargo[4]],[0,0]);assert(run('npcActionText')(n).includes('製作鐵鍋'));valid(g);
  const held=()=>n.cargo[7]+w.towns[3].stock[7],had=held();run("startLifeActivity('wait',120)");run('advanceLifeActivity')(119);assert.equal(held(),had);run('advanceLifeActivity')(1);assert.equal(held(),had+1);
  assert.equal(run('npcPotPlans')({...n,kind:'visitor',visitorUntil:99}).length,0,'visitors do not rent');
  // The rent never touches the food money.
  w=quiet(g,3);n=w.npcs.find(n=>n.role==='mercenary');idle(n,3);const keep=run('personReserve')(n);assert.equal(run('rentStation')(n,'forge',n.gold-3),false);assert(run('npcPotPlans')(n).every(p=>n.gold-p.cost>=keep));
  // A half-made pot without a forge to be had is given up, and its materials come back.
  n.craft={kind:'pot',units:5000};const [x,y]=w.npcs.filter(m=>m!==n);for(const m of [x,y]){idle(m,3);assert(run('rentStation')(m,'forge'));}
  assert.equal(run('npcPotJob')(n),false);assert(!n.craft);assert.deepEqual([n.cargo[2],n.cargo[4]],[1,1]);
  assert.equal(run('personGoodCount')({...n,cargo:[0,0,0,0,0,0,0,3]},7,'cargo'),0);
  console.log('PASS: NPCs rent by the same rules, keep their food money and give up what they cannot finish');
}

// Every pot, and the iron, fur and wood behind unfinished work, is accounted for, day by day.
function ledger(seeds=['1','42','12345']){
  const g=load({extra:`
const flow={made:0,used:0,out:0,rents:0};
{const f=settleBackgroundGood;settleBackgroundGood=(...a)=>{const r=f(...a);if(r&&a[2]===7){flow.used+=r.consumed;if(r.produced)throw Error('towns make none');}return r;};}
{const f=craftStep;craftStep=(n,u)=>{const k=n.craft.kind,r=f(n,u);if(k==='pot')flow.made+=r;if(isGearKind(k))throw Error('NPCs make no gear');return r;};}
{const f=rentStation;rentStation=(...a)=>{const r=f(...a);if(r){flow.rents++;if(isVisitor(a[0]))throw Error('a visitor rented');}return r;};}
const potsHeld=()=>s.player.pot+s.towns.reduce((a,x)=>a+x.stock[7],0)+[...s.npcs,...(s.dormantVisitors??[])].reduce((a,n)=>a+n.cargo[7],0);
{const f=expireVisitors;expireVisitors=()=>{const b=potsHeld(),r=f();flow.out+=b-potsHeld();return r;};}`}),{run}=g,total={};
  run('render=()=>{};commit=()=>{};save=()=>{}');
  for(const seed of seeds){
    run('newGame')('帳目',seed);const w=g.s,opening=run('potsHeld()');Object.assign(run('flow'),{made:0,used:0,out:0,rents:0});
    for(let day=0;day<90;day++){
      run('advanceWorldDay()');const f=run('flow');assert.equal(run('potsHeld()'),opening+f.made-f.used-f.out,`seed ${seed} day ${day}`);
      assert(!w.quests.some(q=>q.type==='delivery'&&q.g===7),'no contracts for pots');assert(w.externalEconomy.rows.every(r=>r.imports[7]==='0'&&r.exports[7]==='0'&&r.unmetMaintenance==='0'));
      assert((w.rentals??[]).every(r=>r.until>w.worldMinute));if(day%15===14)assert(run('validRelease')(run('hydrateJourney')(copy(w))));g.s=w;
    }
    for(const [k,v] of Object.entries(run('flow')))total[k]=(total[k]??0)+v;
  }
  assert(total.made>0&&total.rents>0);console.log('PASS: every pot is accounted for, day by day',JSON.stringify(total));
}

const parts={rules,renting,making,screen,npcs,ledger},chosen=process.argv.slice(2);
for(const p of chosen.length?chosen:Object.keys(parts))parts[p]();
