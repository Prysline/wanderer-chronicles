'use strict';
const {clockFixture,setFixtureDay}=require('./clock-fixture.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
// Exact generated classic script, with the minimal DOM also used by the other core tests.
function runTradeTests(src,fixture){
  fixture=clockFixture(fixture);
  const copy=x=>JSON.parse(JSON.stringify(x));
  // Historical exact daily outcomes run in explicit isolation; the multi-seed observations use default rules.
  function engine(seed=12345,initial,liveNpc=false){
    const memory=new Map(initial?[['wanderer_sandbox_v5',JSON.stringify(initial)]]:[]),app={innerHTML:''};
    const load=new Function('document','localStorage','confirm','alert',(liveNpc?src:src.replace("try{let x=JSON.parse(localStorage.getItem(KEY));","CONFIG.minuteLife.npcEnabled=false;try{let x=JSON.parse(localStorage.getItem(KEY));"))+'\nreturn {newGame,valid,render,advanceWorldDay,personTradeMarkup,personTradeAction,personGoodQuote,personGoodCount,personGoodBand,personGearQuote,personHerbNeed,npcBuyPersonalGood,npcUseHerb,npcPersonalMerchant,price,salePriceFor,trade,startBattle,Equipment,CONFIG,gearWorldView,spawnVisitor,expireVisitors,personPair,isVisitor,get s(){return s}};');
    const e=load({getElementById:()=>app},{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)},()=>true,()=>{});
    if(!initial)e.newGame('交易測試',String(seed));return e;
  }
  const a=engine(),w=a.s,p=w.player,n=w.npcs[0];
  n.loc=p.loc;n.food=0;n.gold=200;n.cargo=[0,0];p.food=8;p.gold=200;
  const prior=copy(w),quote=a.personGoodQuote(p,n,0,'personal','food','bid');
  assert(quote);assert(a.personTradeMarkup(n).includes('對方願意購買'));a.render();assert.deepEqual(copy(w),prior);
  assert(a.personTradeAction(n.id,'sell','good',0,'personal','food'));
  assert.equal(p.food,7);assert.equal(n.food,1);assert.equal(p.gold,prior.player.gold+quote.cost);assert.equal(p.gold+n.gold,400);
  assert.equal(w.day,prior.day);assert.equal(w.r,prior.r);
  n.cargo[1]=2;const goodsBefore=copy(w),buy=a.personGoodQuote(n,p,1,'cargo','personal','ask');assert(buy);
  assert(a.personTradeAction(n.id,'buy','good',1,'cargo','personal'));assert.equal(p.herb,goodsBefore.player.herb+1);
  assert.equal(n.cargo[1],1);assert.equal(p.gold+n.gold,400);assert.equal(w.day,prior.day);
  n.food=a.CONFIG.life.npcReserve;const noSurplus=copy(w);
  assert(!a.personTradeAction(n.id,'buy','good',0,'food','personal'));assert.deepEqual(copy(w),noSurplus);
  n.loc=1;const distant=copy(w);assert(!a.personTradeAction(n.id,'buy','good',1,'cargo','personal'));assert.deepEqual(copy(w),distant);
  n.loc=p.loc;a.startBattle(false);const battle=copy(w);assert(!a.personTradeAction(n.id,'buy','good',1,'cargo','personal'));assert.deepEqual(copy(w),battle);w.battle=null;
  const b=engine(),bw=b.s,buyer=bw.npcs[0],seller=bw.npcs[1];buyer.loc=seller.loc=0;buyer.food=0;buyer.gold=200;seller.food=6;
  bw.towns[0].stock[0]=0;const total=buyer.gold+seller.gold,pc=copy(bw.player);
  assert(b.npcBuyPersonalGood(buyer,0,'food',Infinity));assert.equal(buyer.food,1);assert.equal(seller.food,5);assert.equal(buyer.gold+seller.gold,total);
  assert.equal(bw.towns[0].stock[0],0);assert.deepEqual(copy(bw.player),pc);
  const h=engine(),hw=h.s,hn=hw.npcs[0];hn.loc=hw.player.loc;hn.food=3;hn.gold=100;hn.action={id:'clear-bandits'};
  hw.towns[hn.loc].stock[1]=0;hw.npcs.forEach(x=>x.cargo=[0,0]);assert(!h.npcUseHerb(hn));assert.equal(hn.herbNeedDay,hw.day);
  const pending=copy(hw),re=h.personGoodQuote(hw.player,hn,1,'personal','herb','bid');assert(re);
  assert(h.personTradeAction(hn.id,'sell','good',1,'personal','herb'));assert.equal(hw.player.herb,pending.player.herb-1);
  assert.equal(hn.herbNeedDay,undefined);assert.equal(hn.herb,undefined);assert.deepEqual(hn.cargo,[0,0]);
  const used=copy(hw);assert(!h.personTradeAction(hn.id,'sell','good',1,'personal','herb'));assert.deepEqual(copy(hw),used);
  setFixtureDay(hw,hw.day+2);hn.herbNeedDay=hw.day-2;assert(!h.personHerbNeed(hn));assert(!h.personTradeAction(hn.id,'sell','good',1,'personal','herb'));
  const m=engine(),mw=m.s,mn=mw.npcs[0];mn.loc=mw.player.loc=0;mn.food=3;mn.gold=100;mn.cargo=[0,0];mw.player.food=6;
  mw.towns[0].stock[0]=30;mw.towns[1].stock[0]=0;mw.towns[2].stock[0]=0;
  assert(m.personTradeAction(mn.id,'sell','good',0,'personal','cargo'));assert.equal(mn.cargo[0],1);
  const route=copy(mn.personTradeRoute);assert(route&&m.valid(mw));assert.equal(m.personGoodCount(mn,0,'cargo'),0);
  const ms=engine(0,copy(mw));assert.deepEqual(copy(ms.s),copy(mw));ms.npcPersonalMerchant(ms.s.npcs[0]);assert.equal(ms.s.npcs[0].loc,route.to);
  assert.equal(ms.s.npcs[0].personTradeRoute,undefined);
  const k=engine(),kw=k.s,kp=kw.player,kn=kw.npcs.find(x=>x.role==='mercenary');kn.loc=kp.loc;kn.gold=200;kn.food=3;kp.gold=200;
  const item=k.Equipment.grant(kw,kp,'armor');assert(k.Equipment.equip(kw,kp,item.id));item.durability=80;
  assert(k.personTradeAction(kn.id,'sell','gear',item.id,'gear','gear'));
  assert(!kp.gear.items.some(x=>x.id===item.id));assert.equal(kp.gear.slots.armor,null);
  assert.equal(kn.gear.items.find(x=>x.id===item.id),item);assert.equal(item.durability,80);
  const spare=k.Equipment.grant(kw,kn,'sword');spare.durability=60;
  assert(k.personTradeAction(kn.id,'buy','gear',spare.id,'gear','gear'));assert.equal(kp.gear.items.find(x=>x.id===spare.id),spare);
  assert(k.valid(kw));
  for(let loc=0;loc<5;loc++)for(let g=0;g<2;g++)for(let stock=0;stock<=30;stock++){
    kw.towns[loc].stock[g]=stock;const band=k.personGoodBand(loc,g);
    const maxSale=Math.min(Math.max(k.CONFIG.market.sellMin,k.price(loc,g)-k.CONFIG.market.spread)+k.CONFIG.ability.tradeMax,Math.max(1,k.price(loc,g,stock+1)-1));
    assert(band.lower>=maxSale);assert(band.lower<band.upper);assert(band.upper<=k.price(loc,g));
    if(stock>0){const marketBuy=k.price(loc,g);kw.towns[loc].stock[g]--;assert(k.personGoodBand(loc,g).lower<marketBuy)}
  }
  assert(fixture.equipment&&fixture.dormantVisitors.length&&fixture.npcs.some(n=>n.visitorUntil));
  const old=engine(0,fixture);assert.deepEqual(copy(old.s),fixture);assert(old.valid(old.s));
  const local=old.s.npcs.find(x=>x.loc===old.s.player.loc);
  if(local){const raw=copy(old.s);old.personTradeMarkup(local);assert.deepEqual(copy(old.s),raw)}
  const v=engine(),vw=v.s;v.spawnVisitor();const guest=vw.npcs.find(v.isVisitor);
  guest.food=0;guest.gold=100;vw.player.food=6;guest.loc=vw.player.loc;
  assert(v.personTradeAction(guest.id,'sell','good',0,'personal','food'));
  assert.equal(guest.food,1);
  guest.followed=true;setFixtureDay(vw,guest.visitorUntil);v.expireVisitors();assert(vw.dormantVisitors.some(n=>n.id===guest.id));
  const asleep=copy(vw);assert(!v.personTradeAction(guest.id,'sell','good',0,'personal','food'));assert.deepEqual(copy(vw),asleep);
  assert(v.valid(vw));
  for(const mutate of [x=>x.npcs[0].herbNeedDay=x.day+1,x=>x.npcs[0].herbNeedDay=null,x=>x.player.herbNeedDay=1,x=>x.npcs[0].personTradeRoute={g:0,to:x.npcs[0].loc}]){
    const bad=copy(mw);mutate(bad);assert(!m.valid(bad));
  }
  const reports=[];
  for(const seed of [1,42,12345,20261208,4294967295]){
    const e=engine(seed,undefined,true),s=e.s,original=copy(s.player);let trades=0;
    for(let day=0;day<365;day++){e.advanceWorldDay();assert(e.valid(s));trades+=s.log.filter(x=>x.day===s.day&&/^(trade\.person|journal\.gear-traded)/.test(x.m)).reduce((total,x)=>total+(x.a.qty||1),0)}
    assert(trades>0);assert.deepEqual(copy(s.player),original);
    const again=engine(0,copy(s),true);for(let j=0;j<15;j++){e.advanceWorldDay();again.advanceWorldDay();assert.deepEqual(copy(e.s),copy(again.s))}
    reports.push({seed,trades});
  }
  return reports;
}
if(require.main===module){
  const root=path.join(__dirname,'..'),src=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const old=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/v0.2-d-person-trade-save.json'),'utf8'));
  const reports=runTradeTests(src,old);fs.mkdirSync(path.join(root,'acceptance-results'),{recursive:true});
  fs.writeFileSync(path.join(root,'acceptance-results/person-trade.json'),JSON.stringify(reports,null,2)+'\n');
  console.log(JSON.stringify(reports));console.log('PASS: direct trade conservation, eligibility, real demand, gear identity, price envelope, synthetic v4 fixture, five autonomous worlds and deterministic resume');
}
module.exports=runTradeTests;
