'use strict';
// Iron and fur: older saves gain them safely, every piece is accounted for, and a shortage stops nobody.
// Usage: node tests/materials.cjs [part ...]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const copy=x=>JSON.parse(JSON.stringify(x)),KEY='wanderer_sandbox_v6';
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
assert.equal(source.split("RELEASE_MODEL='bandit-v24'").length,2);
// The page as a browser opens it, with what is already stored. An earlier model plays with food and herbs only.
function load({model='bandit-v24',stored={},extra='',calls={}}={}){
  const app={innerHTML:''},memory=new Map(Object.entries(stored)),fields={name:{value:'旅人'},seed:{value:'42'}};
  const g=new Function('document','localStorage','confirm','alert','calls',source.replace("RELEASE_MODEL='bandit-v24'",`RELEASE_MODEL='${model}'`)+extra+'\nreturn {run(code){return eval(code)},get s(){return s},set s(v){s=v}};')(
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
settleBackgroundGood=(w,i,g,...rest)=>{const r=background(w,i,g,...rest);if(r&&materialRule(g))calls.made[goodIds[g]]+=r.produced-r.consumed;return r;};}`;
// Everything there is: in markets, with people, on offer or on the way, and sent out of the region.
const TOTAL=`(g=>{const people=[...s.npcs,...(s.dormantVisitors??[])],sum=l=>l.reduce((a,b)=>a+b,0);
return sum(s.towns.map(t=>t.stock[g]))+s.player[goodIds[g]]+sum(people.map(n=>n.cargo[g]))+sum(s.quests.filter(q=>q.g===g).map(q=>q.heldCargo??0))+
sum((s.personalQuests??[]).filter(q=>q.g===g).map(q=>q.heldCargo??0))+Number(sum(s.externalEconomy.rows.map(x=>Number(x.exports[g])-Number(x.imports[g]))));})`;

function accounts(){
  const seen={own:0,town:0,none:0,exported:0};
  for(const seed of ['1','42','12345']){
    const calls={},g=load({calls,extra:COUNT}),run=g.run;run('newGame')('帳目',seed);
    const before=run('goodIds').map((_,i)=>run(TOTAL)(i)),gone={iron:0,fur:0},left=new Set();
    calls.used.iron=calls.used.fur=calls.made.iron=calls.made.fur=0;calls.found={iron:0,fur:0};
    for(let day=0;day<120;day++){
      const visitors=new Map(g.s.npcs.filter(n=>n.visitorUntil).map(n=>[n.id,n]));
      run('advanceWorldDay()');assert(run('validRelease')(copy(g.s)),`seed ${seed} day ${day}`);
      // A visitor nobody follows leaves the region with what they carry.
      const here=new Set([...g.s.npcs,...(g.s.dormantVisitors??[])].map(n=>n.id));
      for(const [id,n] of visitors)if(!here.has(id)&&!left.has(id)){left.add(id);gone.iron+=n.cargo[2];gone.fur+=n.cargo[3];}
      for(const [k,i] of [['iron',2],['fur',3]])
        assert.equal(run(TOTAL)(i),before[i]+calls.made[k]+(calls.found[k]??0)-calls.used[k]-gone[k],`${k}, seed ${seed} day ${day}`);
      assert(run('BigInt(economyGoldTotal(s,s.economy.accounts))===BigInt(s.economy.ledger.opening)+BigInt(s.economy.ledger.visitorIn)-BigInt(s.economy.ledger.visitorOut)+BigInt(s.economy.ledger.lootIn)+externalNetGold(s)'),'gold');
    }
    assert(calls.used.iron>100&&calls.made.iron>100&&calls.used.fur>0,JSON.stringify(calls));
    seen.exported+=g.s.externalEconomy.rows.reduce((n,x)=>n+Number(x.exports[3]),0);
    assert(g.s.externalEconomy.rows.every(x=>x.exports[2]==='0'&&x.imports[2]==='0'&&x.imports[3]==='0'));
    console.log('PASS: every piece of iron and fur is accounted for over 120 days, seed',seed,JSON.stringify({made:calls.made,used:calls.used}));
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
const parts={conversion,accounts,repairs,restocking},chosen=process.argv.slice(2);
for(const part of chosen.length?chosen:Object.keys(parts))parts[part]();
