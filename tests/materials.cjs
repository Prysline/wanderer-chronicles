'use strict';
// Iron and fur: older saves gain them safely, every piece is accounted for, and a shortage stops nobody.
// Usage: node tests/materials.cjs [part ...]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const copy=x=>JSON.parse(JSON.stringify(x)),KEY='wanderer_sandbox_v6';
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
assert.equal(source.split("RELEASE_MODEL='world-v30'").length,2);
// The page as a browser opens it, with what is already stored. An earlier model plays with food and herbs only.
function load({model='bandit-v24',stored={},extra='',calls={}}={}){
  const app={innerHTML:''},memory=new Map(Object.entries(stored)),fields={name:{value:'旅人'},seed:{value:'42'}};
  const g=new Function('document','localStorage','confirm','alert','calls',source.replace("RELEASE_MODEL='world-v30'",`RELEASE_MODEL='${model}'`)+extra+'\nreturn {run(code){return eval(code)},get s(){return s},set s(v){s=v}};')(
    {getElementById:id=>id==='app'?app:fields[id]??null,querySelector:()=>null,querySelectorAll:()=>[],activeElement:null},
    {getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},()=>true,()=>{},calls);
  return Object.assign(g,{app,memory});
}

function conversion(){
  const now=load(),open=now.run('(i=>goodIds.slice(2).map(k=>CONFIG.materials[k].opening[i]))');
  assert.deepEqual(now.run('goodIds'),['food','herb','iron','fur']);
  const seen={dormant:0,costs:0,known:0};
  for(const model of ['bandit-v22','bandit-v23'])for(const seed of ['1','42']){
    const old=load({model});assert.deepEqual(old.run('goodIds'),['food','herb']);
    old.run('newGame')('舊旅程',seed);
    for(let day=0;day<40;day++){
      old.run("(()=>{const v=s.npcs.find(isVisitor);if(v&&retainedCount(s)<CONFIG.visitor.maxRetained)v.followed=true;})()");old.run('advanceWorldDay()');
      if(day%8!==7)continue;
      const was=copy(old.s),text=JSON.stringify(was),w=now.run('upgradeRelease')(was);
      assert(now.run('validRelease')(copy(w)),`${model} seed ${seed} day ${day}`);assert.equal(JSON.stringify(was),text,'input untouched');
      assert.equal(w.banditState.model,'bandit-v24');assert.equal(w.v,6);
      // Only the new places differ: take them out again and the old save is back.
      const back=copy(w);back.banditState.model=model;
      for(const k of ['iron','fur']){assert.equal(back.player[k],0);delete back.player[k];}
      const cut=(list,more)=>{assert.equal(list.length,4);assert.deepEqual(list.splice(2),more);};
      back.towns.forEach((t,i)=>cut(t.stock,open(i)));
      for(const n of [...back.npcs,...(back.dormantVisitors??[])]){
        cut(n.cargo,[0,0]);if(n.cargoCosts){seen.costs++;cut(n.cargoCosts,[[],[]]);}
        for(const [i,o] of Object.entries(n.marketKnowledge??{})){seen.known++;cut(o.stock,open(i));cut(o.bids,[[],[]]);if(o.incoming)cut(o.incoming,[0,0]);}
      }
      for(const x of back.externalEconomy.rows)for(const k of ['imports','exports','importGold','exportGold'])cut(x[k],['0','0']);
      for(const x of back.publicNews)x.stocks.forEach((stock,i)=>cut(stock,open(i)));
      assert.deepEqual(back,was);seen.dormant+=(was.dormantVisitors??[]).length;
      // Opening the page converts in memory; the next save stores it. A converted save is left as it is.
      const page=load({stored:{[KEY]:text}});assert(page.s);assert.equal(page.memory.get(KEY),text,'nothing is written before the next save');
      page.run('save()');const again=JSON.parse(page.memory.get(KEY));assert.equal(again.banditState.model,'bandit-v24');assert.equal(now.run('upgradeRelease')(again),again);
      if(day!==15&&day!==39)continue;
      // Anything wrong: the save comes back as it was, and the stored one stays.
      for(const [name,change] of [
        ['gold',x=>{x.player.gold=-1}],['short stock',x=>{x.towns[3].stock.pop()}],['long stock',x=>{x.towns[3].stock.push(0)}],['no stock',x=>{delete x.towns[0].stock}],
        ['long cargo',x=>{x.npcs[0].cargo.push(0)}],['short imports',x=>{x.externalEconomy.rows[2].imports.pop()}],['no rows',x=>{delete x.externalEconomy}],
        ['news',x=>{x.publicNews[0].stocks[1].push(3)}],['player iron',x=>{x.player.iron=5}],['only the name changed',x=>{x.banditState.model='bandit-v24'}]]){
        const bad=copy(was);change(bad);const raw=JSON.stringify(bad);
        assert.equal(now.run('upgradeRelease')(bad),bad,name);assert.equal(JSON.stringify(bad),raw,name);assert.equal(now.run('validRelease')(bad),false,name);
        const refused=load({stored:{[KEY]:raw}});assert.equal(refused.s,null,name);assert.equal(refused.memory.get(KEY),raw,name);
      }
      // The converted journey goes on.
      now.s=now.run('hydrateJourney')(copy(w));for(let d=0;d<20;d++){now.run('advanceWorldDay()');assert(now.run('validRelease')(copy(now.s)),`${name(model,seed)} after ${d}`);}
    }
  }
  assert(seen.dormant&&seen.costs&&seen.known,JSON.stringify(seen));
  console.log('PASS: v22 and v23 saves gain iron and fur, damaged ones are refused and kept',JSON.stringify(seen));
}
const name=(...x)=>x.join(' ');

// Counts what happens to materials without changing the rules: every piece used up, exported or found.
const COUNT=`
{const settle=settleAssetMoves;calls.used={iron:0,fur:0};
settleAssetMoves=moves=>{const ok=settle(moves);if(ok)for(const m of moves)if(m.reason==='gear-material')calls.used[m.from.unit]+=m.amount;return ok;};
calls.made={iron:0,fur:0};const background=settleBackgroundGood;
settleBackgroundGood=(w,i,g,...rest)=>{const r=background(w,i,g,...rest);if(r&&materialRule(g))calls.made[goodIds[g]]+=r.produced-r.consumed;return r;};
calls.found={iron:0,fur:0};const gathered=gatherMaterials;
gatherMaterials=(n,claim)=>{const held=()=>goodIds.slice(2).map((k,i)=>n===s.player?n[k]:n.cargo[i+2]),was=held(),dice=s.r;gathered(n,claim);
if(s.r!==dice)throw Error('the world dice moved');held().forEach((x,i)=>{calls.found[goodIds[i+2]]+=x-was[i];});};}`;
// Everything there is: in markets, with people, on offer or on the way, and sent out of the region.
const TOTAL=`(g=>{const people=[...s.npcs,...(s.dormantVisitors??[])],sum=l=>l.reduce((a,b)=>a+b,0);
return sum(s.towns.map(t=>t.stock[g]))+s.player[goodIds[g]]+sum(people.map(n=>n.cargo[g]))+sum(s.quests.filter(q=>q.g===g).map(q=>q.heldCargo??0))+
sum((s.personalQuests??[]).filter(q=>q.g===g).map(q=>q.heldCargo??0))+Number(sum(s.externalEconomy.rows.map(x=>Number(x.exports[g])-Number(x.imports[g]))));})`;

function accounts(){
  const seen={own:0,town:0,none:0,exported:0};
  for(const seed of ['1','42','12345']){
    const calls={},g=load({calls,extra:COUNT}),run=g.run;run('newGame')('帳目',seed);
    const before=run('goodIds').map((_,i)=>run(TOTAL)(i)),gone={iron:0,fur:0},left=new Set();
    for(const k of ['iron','fur'])calls.used[k]=calls.made[k]=calls.found[k]=0;
    for(let day=0;day<120;day++){
      const visitors=new Map(g.s.npcs.filter(n=>n.visitorUntil).map(n=>[n.id,n]));
      run('advanceWorldDay()');assert(run('validRelease')(copy(g.s)),`seed ${seed} day ${day}`);
      // A visitor nobody follows leaves the region with what they carry.
      const here=new Set([...g.s.npcs,...(g.s.dormantVisitors??[])].map(n=>n.id));
      for(const [id,n] of visitors)if(!here.has(id)&&!left.has(id)){left.add(id);gone.iron+=n.cargo[2];gone.fur+=n.cargo[3];}
      for(const [k,i] of [['iron',2],['fur',3]])
        assert.equal(run(TOTAL)(i),before[i]+calls.made[k]+calls.found[k]-calls.used[k]-gone[k],`${k}, seed ${seed} day ${day}`);
      assert(run('BigInt(economyGoldTotal(s,s.economy.accounts))===BigInt(s.economy.ledger.opening)+BigInt(s.economy.ledger.visitorIn)-BigInt(s.economy.ledger.visitorOut)+BigInt(s.economy.ledger.lootIn)+externalNetGold(s)'),'gold');
    }
    assert(calls.used.iron>100&&calls.made.iron>100&&calls.used.fur>0,JSON.stringify(calls));
    seen.exported+=g.s.externalEconomy.rows.reduce((n,x)=>n+Number(x.exports[3]),0);
    assert(g.s.externalEconomy.rows.every(x=>x.exports[2]==='0'&&x.imports[2]==='0'&&x.imports[3]==='0'));
    console.log('PASS: every piece of iron and fur is accounted for over 120 days, seed',seed,JSON.stringify(calls));
  }
}

function repairs(){
  const g=load(),run=g.run;run('newGame')('維修','42');
  const p=g.s.player,town=g.s.towns[p.loc],made=type=>run(`(type=>{const i=Equipment.grant(s,s.player,type);i.durability=20;return i})`)(type);
  const quote=i=>run('Equipment.repairQuote')(g.s,p,i),money=()=>g.s.economy.accounts[p.loc].gold+p.gold;
  p.gold=500;
  for(const [type,k,index,plain,short] of [['workTool','iron',2,10,15],['huntingKnife','iron',2,10,15],['herbKnife','iron',2,12,18],['sword','iron',2,16,24],['armor','fur',3,20,30]]){
    town.stock[index]=5;p[k]=0;const local=run('price')(p.loc,index),cost={town:plain,none:short,own:plain-Math.min(local,Math.floor(plain/2))};
    for(const from of ['town','own','none']){
      const item=made(type),stock=from==='none'?0:5;town.stock[index]=stock;p[k]=from==='own'?3:0;
      const q=quote(item),gold=p.gold,sum=money();assert.deepEqual([q.from,q.cost],[from,cost[from]],type+' '+from);
      assert(run('playerGearAction')('repair',item.id));assert.equal(item.durability,90);assert.equal(item.maxDurability,90);
      assert.equal(p.gold,gold-cost[from]);assert.equal(money(),sum,'paid to the town');
      assert.equal(town.stock[index],stock-(from==='town'));assert.equal(p[k],from==='own'?2:0);
      const e=g.s.log.find(e=>e.m!=='journal.stamp');assert.equal(e.m,from==='own'?'journal.gear-repair-material-own':'journal.gear-repair-own');assert.equal(e.a.good,from==='own'?k:undefined);
      // Too little money, or nothing to gain: nothing is paid and nothing used.
      const poor=made(type);p[k]=1;p.gold=0;const held=JSON.stringify(g.s);assert.equal(run('playerGearAction')('repair',poor.id),false);assert.equal(JSON.stringify(g.s),held);p.gold=500;
      poor.durability=poor.maxDurability;assert.equal(run('Equipment.repair')(g.s,p,poor.id),false);assert.equal(p[k],1);p[k]=0;
    }
  }
  // The purse was filled by hand, so the opening total is corrected before the save is checked.
  run('(()=>{const l=s.economy.ledger,b=BigInt;l.opening=String(b(economyGoldTotal(s,s.economy.accounts))-b(l.visitorIn)+b(l.visitorOut)-b(l.lootIn)-externalNetGold(s))})()');
  assert(run('validRelease')(copy(g.s)));
  // An NPC follows the same rule, but not with goods promised to someone.
  const n=g.s.npcs.find(n=>n.role==='hunter'),item=n.gear.items[0];n.loc=0;n.gold=300;n.food=9;item.durability=5;n.cargo=[0,0,2,0];g.s.towns[0].stock[2]=4;
  const ask=()=>run('Equipment.repairQuote')(g.s,n,item).from;assert.equal(ask(),'own');
  n.personTradeRoute={g:2,to:1};assert.equal(ask(),'town');delete n.personTradeRoute;
  run('npcEquipmentDecision')(n);assert.equal(item.durability,90);assert.equal(n.cargo[2],1);assert.equal(g.s.towns[0].stock[2],4);assert.equal(g.s.log[0].m,'journal.gear-repaired-material');
  item.durability=5;n.cargo[2]=0;g.s.towns[0].stock[2]=0;run('npcEquipmentDecision')(n);assert.equal(item.durability,80,'repaired without any iron');
  // A market sells whatever a hunter came by; a merchant plans their own sales.
  n.cargo=[0,0,1,1];const gold=n.gold;run('npcSellMaterials')(n);assert.deepEqual(n.cargo,[0,0,0,0]);assert(n.gold>gold);
  // Only the two materials can be used up on gear.
  for(const g2 of [0,1])assert.equal(run('(g=>settleAssetMoves([{from:goodCell({[g]:3},g,g),to:null,amount:1,reason:"gear-material"}]))')(g2),false);
  console.log('PASS: repairs with own material, town material and none, for the player and NPCs');
}

function restocking(){
  const g=load(),run=g.run;run('newGame')('補貨','42');const w=g.s,e=w.equipment,at=[];
  for(const m of e.markets)m.length=0;w.towns.forEach(t=>{t.stock[2]=0;t.stock[3]=2;});w.towns[1].stock[2]=9;
  for(let day=2;day<=33;day++){
    w.worldMinute=run('minuteAt')(day,8);for(const m of e.markets)m.length=0;const iron=w.towns.map(t=>t.stock[2]);
    run('Equipment.restock')(w);if(e.restockDay!==day)continue;
    at.push(e.markets.map(m=>m.length));assert.equal(iron[1]-w.towns[1].stock[2],Math.min(4,iron[1]));assert(w.towns.every(t=>t.stock[2]>=0&&t.stock[3]>=0));
  }
  // Every fourth day with material; without any, every other time and nothing is used.
  assert.equal(at.length,8);assert.deepEqual(at.map(x=>x[0]),[1,5,0,5,0,5,0,5]);assert.deepEqual(at.map(x=>x[1]),[5,5,1,5,0,5,0,5]);
  console.log('PASS: markets restock slower without material, but never stop');
}
function finding(){
  const g=load(),run=g.run;run('newGame')('採集','42');
  const p=g.s.player,claim=(id,baseGranted=1)=>({id,baseGranted}),gather=run('gatherMaterials'),json=()=>JSON.stringify(g.s);
  // Fur: ten in a hundred harvests in the woodland, twenty with a hunting knife, without the world's dice.
  const hunter=g.s.npcs.find(n=>n.role==='hunter'),knife=n=>{const i=run('(n=>Equipment.grant(s,n,"huntingKnife"))')(n);n.gear.slots.tool=i.id;return i;};
  const rate=(n,held)=>{let got=0;const at=g.s.worldMinute,dice=g.s.r,N=20000;for(let i=0;i<N;i++){g.s.worldMinute=at+i*7;const was=held();gather(n,claim('woodland:food'));if(held()>was)got++;if(n!==p)n.cargo=[0,0,0,0];}g.s.worldMinute=at;assert.equal(g.s.r,dice);return got/N*100;};
  hunter.gear.slots.tool=null;p.gear.slots.tool=null;
  const plain=[rate(p,()=>p.fur),rate(hunter,()=>hunter.cargo[3])];const k1=knife(p),k2=knife(hunter);const better=[rate(p,()=>p.fur),rate(hunter,()=>hunter.cargo[3])];
  for(const x of plain)assert(Math.abs(x-10)<1,plain.join());for(const x of better)assert(Math.abs(x-20)<1.3,better.join());
  k1.durability=0;assert(Math.abs(rate(p,()=>p.fur)-10)<1,'a worn-out knife does not help');k1.durability=k2.durability=100;
  // Only the woodland, only a real harvest, and for an NPC only with nothing else to carry and no business.
  const many=(n,c)=>{const at=g.s.worldMinute;for(let i=0;i<200;i++){g.s.worldMinute=at+i;gather(n,c);}g.s.worldMinute=at;};
  for(const c of [claim('woodland:food',0),claim('woodland:herb'),claim('stream:food'),claim('cache-cave-inner'),claim('cache-mine',0),undefined]){const was=json();many(p,c);many(hunter,c);assert.equal(json(),was,JSON.stringify(c));}
  many(hunter,claim('woodland:food'));assert(hunter.cargo[3]>5,'fur already in hand does not stop more');
  const posted=s=>s.personalQuests=(s.personalQuests??[]).filter(q=>q.issuer!==hunter.id);
  for(const busy of [n=>{n.cargo=[0,1,0,0]},n=>{n.cargo=[0,0,1,0]},n=>{n.personTradeRoute={g:0,to:1}},n=>{(g.s.personalQuests??=[]).push({issuer:n.id})}]){hunter.cargo=[0,0,0,0];busy(hunter);const was=json();many(hunter,claim('woodland:food'));assert.equal(json(),was);hunter.cargo=[0,0,0,0];delete hunter.personTradeRoute;posted(g.s);}
  // The mine: two pieces of food with two pieces of iron each, taken by really going there.
  const visit=left=>{
    run('newGame')('礦坑','42');const w=g.s,p=w.player;run('CONFIG').visitor.maxActive=0;
    for(const n of w.npcs){n.food=30;n.stamina=6000;run('startNpcActivity')(n,'wait','unknown',20000);}
    w.placeState.stocks['cache-mine']=left;p.food=20;p.loc=3;p.stamina=6000;w.playerLocal={placeId:'abandoned-mine'};for(const l of run('localLinks'))if(!p.placeKnowledge.routes.includes(l.id))run('discoverLink')(w,p,l);
    run('observePlace')(w,p,'abandoned-mine');run('discoverResource')(w,p,run('resourceById')('cache-mine'));run('reconcileLifeProgress')();
    return w;
  };
  for(const left of [2,1]){
    const w=visit(left),p=w.player,food=p.food;
    assert(run('startLifeActivity')('food',600,{mode:'time'},null,'steady','passive','cache-mine'),'at the mine');run('advanceLifeActivity')(600);
    assert.equal(w.activityResult.reason,'cache-empty');
    assert.equal(w.placeState.stocks['cache-mine'],0);assert.equal(p.iron,2*left);assert(p.food<=food+left);
    assert.equal(w.log.filter(e=>e.m==='journal.mine-iron-own').length,left);assert.equal(run('startLifeActivity')('food',240,{mode:'time'},null,'steady','passive','cache-mine'),false,'nothing left');
  }
  // What an NPC takes there stays unknown to a player elsewhere.
  const w=visit(2),n=w.npcs.find(n=>n.role==='hunter');n.npcLocal={home:3,purpose:'food',returning:false,visited:['abandoned-mine'],surveyed:[],placeId:'abandoned-mine'};
  const told=()=>w.log.filter(e=>/^journal\.(mine-iron|fur-found)$/.test(e.m)).length;
  gather(n,claim('cache-mine'));assert.equal(n.cargo[2],2);assert.equal(told(),1);delete w.playerLocal;gather(n,claim('cache-mine'));assert.equal(n.cargo[2],4);assert.equal(told(),1);
  n.personTradeRoute={g:0,to:1};gather(n,claim('cache-mine'));assert.equal(n.cargo[2],4);
  console.log('PASS: fur in the woodland and iron in the mine, for the player and NPCs',JSON.stringify({plain,better}));
}
function screens(){
  const NOTE='找到先前的存檔，但這個版本無法讀取。原存檔仍保留在瀏覽器中。';
  // A stored save this version cannot continue: shown, kept, exported as it was, replaced only after a yes.
  const extra='\ndownloadSave=(text,file)=>calls.files.push([text,file]);askConfirm=(m,again)=>{calls.asked.push(m);return calls.yes;};';
  for(const raw of ['{broken','{"v":6}',JSON.stringify({v:6,banditState:{model:'bandit-v99'}})]){
    const calls={files:[],asked:[],yes:false},page=load({stored:{[KEY]:raw},extra,calls});
    assert.equal(page.s,null);assert(page.app.innerHTML.includes(NOTE)&&page.app.innerHTML.includes('匯出原存檔'));
    page.run('exportUnreadableSave()');assert.deepEqual(calls.files,[[raw,'wanderer-save-original.json']]);
    page.run('startFromTitle()');assert.equal(page.s,null,'said no');assert.equal(page.memory.get(KEY),raw);
    assert.deepEqual(calls.asked,['建立新旅程會取代無法讀取的存檔。建議先匯出。仍要繼續嗎？']);
    calls.yes=true;page.run('startFromTitle()');assert(page.s);assert.equal(JSON.parse(page.memory.get(KEY)).banditState.model,'bandit-v24');assert.equal(page.run('unreadableSave'),null);
  }
  // world-v30 converts nothing: earlier journeys are kept unread until the player starts anew.
  for(const model of ['bandit-v24','world-v25','world-v26','world-v27','world-v28','world-v29']){const old=load({model});old.run("newGame('旅人','42')");const raw=old.memory.get(KEY),calls={files:[],asked:[],yes:false},page=load({model:'world-v30',stored:{[KEY]:raw},extra,calls}),saved=JSON.parse(raw);
   assert.equal(saved.worldModel??saved.banditState.model,model);assert.equal(page.s,null);assert(page.app.innerHTML.includes(NOTE));assert.equal(page.memory.get(KEY),raw);
   page.run('startFromTitle()');assert.equal(page.memory.get(KEY),raw);calls.yes=true;page.run('startFromTitle()');
   const made=JSON.parse(page.memory.get(KEY));assert.equal(made.worldModel,'world-v30');assert(!Object.hasOwn(made.banditState,'model'));}
  const calls={files:[],asked:[],yes:false},fresh=load({extra,calls});assert(!fresh.app.innerHTML.includes(NOTE));fresh.run('startFromTitle()');assert(fresh.s);assert.deepEqual(calls.asked,[]);
  const again=load({stored:{[KEY]:fresh.memory.get(KEY)},extra,calls});assert(again.s);assert.equal(again.run('unreadableSave'),null);

  const g=load(),run=g.run;run('newGame')('畫面','42');const p=g.s.player,town=g.s.towns[0];p.gold=500;
  // The hint names whose material is used; away from town only the plain price is given.
  const sword=run("Equipment.grant(s,s.player,'sword')");sword.durability=20;const row=()=>run('equipmentMarketContents()').split('id="market-own"')[1];
  town.stock[2]=5;assert(row().includes('使用城鎮的鐵料，材料費已包含。')&&row().includes('維修 16 G'));
  town.stock[2]=0;assert(row().includes('城裡缺鐵料，維修費較高。自備 1 份可以少付。')&&row().includes('維修 24 G'));
  p.iron=1;const saved=Math.min(run('price')(0,2),8);assert(row().includes(`使用自備鐵料 ×1，少付 ${saved} G。`)&&row().includes(`維修 ${16-saved} G`));p.iron=0;
  const detail=()=>run(`itemDetailMarkup('gear',${sword.id},s.player.id,'person')`);assert(detail().includes('<dd>24 G</dd>'));
  run("s.playerLocal={placeId:'woodland'}");assert(detail().includes('<dd>16 G</dd>'));delete g.s.playerLocal;
  assert(run("itemDetailMarkup('good',3,s.player.id,'personal')").includes('<small>材料</small>')&&run("itemDetailMarkup('good',0,s.player.id,'personal')").includes('<small>消耗品／食物</small>'));
  const items=run('gearPanels(s.player)');assert(items.includes('<option value="material">材料</option>')&&/data-category="material"><div class="inventory-main">材料<\/div>.*鐵料.*毛皮/.test(items));
  const old=load({model:'bandit-v23'});old.run('newGame')('兩種商品','42');assert(!old.run('gearPanels(s.player)').includes('材料'));

  // A visitor leaves with everything they carry named, or nothing but money and rations.
  for(const [cargo,text] of [[[1,0,2,3],'糧食 1、鐵料 2、毛皮 3、自用糧食 4'],[[0,0,0,0],'9 G、自用糧食 4']]){
    const n=run("(()=>{const n=createCharacter(s,null,0,9,{role:'hunter'});return n})()"),e=(()=>{n.name='person-01';n.nameText=undefined;delete n.nameText;n.food=4;n.cargo=cargo;n.visitorUntil=g.s.day;n.action={id:'rest'};g.s.npcs.push(n);run('expireVisitors()');return g.s.log[0];})();
    const said=run('messageText')(e);assert(said.includes(text)&&said.includes('離開地區'),said);assert(!g.s.npcs.includes(n));
  }
  console.log('PASS: unreadable saves, repair hints, the materials shelf and leaving visitors');
}
const parts={conversion,accounts,repairs,restocking,finding,screens},chosen=process.argv.slice(2);
for(const part of chosen.length?chosen:Object.keys(parts))parts[part]();
