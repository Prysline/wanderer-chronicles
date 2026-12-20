'use strict';
const {clockFixture,setFixtureDay}=require('./clock-fixture.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function runPolish(src,fixture){
  fixture=clockFixture(fixture);
  const copy=x=>JSON.parse(JSON.stringify(x));
  // Historical exact daily outcomes run in explicit isolation; the multi-seed observations use default rules.
  function engine(seed=12345,initial,liveNpc=false){
    let yes=true;const app={innerHTML:''},mem=new Map(initial?[['wanderer_sandbox_v5',JSON.stringify(initial)]]:[]);
    const load=new Function('document','localStorage','confirm','alert',(liveNpc?src:src.replace("try{let x=JSON.parse(localStorage.getItem(KEY));","CONFIG.minuteLife.npcEnabled=false;try{let x=JSON.parse(localStorage.getItem(KEY));"))+'\nreturn {personText,newGame,valid,render,trade,log,messageText,journalText,journalMarkup,logPersonalGoods,startBattle,attack,flee,heal,advanceWorldDay,spawnVisitor,expireVisitors,isVisitor,toggleFollow,accept,complete,abandonTown,quest,contractRow,contractReady,publishPersonContracts,personalQuests,playerContractAction,personTradeAction,playerGearAction,gearChoices,gearWear,battleMessage,roadDistance,Equipment,CONFIG,get s(){return s},get html(){return app.innerHTML}};');
    const e=load({getElementById:()=>app},{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)},()=>yes,()=>{});
    if(!initial)e.newGame('紀錄測試',String(seed));e.answer=v=>yes=v;return e;
  }
  const a=engine(),w=a.s,p=w.player;p.gold=200;w.towns[0].stock[0]=15;const gold=p.gold,food=p.food,day=w.day,rng=w.r;
  for(let i=0;i<4;i++)a.trade(0,true);
  assert.equal(w.log[0].a.qty,4);assert.equal(w.log[0].a.total,gold-p.gold);assert.equal(p.food,food+4);assert.equal(w.day,day);assert.equal(w.r,rng);
  a.trade(0,false);assert.equal(w.log[0].a.qty,1);a.log('journal.meal');a.trade(0,false);assert.equal(w.log[0].a.qty,1);
  a.log('journal.inn-rest');for(let i=0;i<80;i++)a.log('journal.bandits-appeared',{town:'town-'+i%5},'world');
  assert.equal(w.log.filter(e=>e.category==='world').length,70);assert(w.log.some(e=>e.m==='journal.inn-rest'));
  const left=w.npcs[0],right=w.npcs[1];left.loc=right.loc=0;
  a.logPersonalGoods(left,right,0,'cargo','food',4);a.logPersonalGoods(left,right,0,'cargo','food',5);
  assert.equal(w.log[0].category,'world');assert.equal(w.log[0].a.qty,2);assert.equal(w.log[0].a.total,9);assert.equal(w.log[0].a.min,4);assert.equal(w.log[0].a.max,5);
  a.logPersonalGoods(left,right,0,'cargo','cargo',4);assert.equal(w.log[0].a.qty,1);
  // References use identity, not name. Retaining a journal entry never retains an actor.
  a.spawnVisitor();const guest=w.npcs.find(a.isVisitor),id=guest.id,name=a.personText(guest);
  const arrival=w.log.find(e=>e.a?.who?.id===id);
  assert(a.journalText(arrival).includes('openPerson('+id+')'));
  a.toggleFollow(id);setFixtureDay(w,guest.visitorUntil);a.expireVisitors();
  assert((w.dormantVisitors||[]).some(n=>n.id===id));assert(a.journalText(arrival).includes('openPerson('+id+')'));
  a.toggleFollow(id);assert(!(w.dormantVisitors||[]).some(n=>n.id===id));assert(!w.npcs.some(n=>n.id===id));
  a.spawnVisitor();const other=w.npcs.find(a.isVisitor);other.name=guest.name;assert(other.id!==id);
  const history=a.journalText(arrival);assert(history.includes('historical-person'));assert(history.includes(name));assert(!history.includes('openPerson('));
  a.log('journal.went-wild',{who:other});assert(a.journalText(w.log[0]).includes('openPerson('+other.id+')'));assert(a.valid(w));
  const prior=copy(w);a.render();assert.deepEqual(copy(w),prior);
  const bad=copy(w);bad.log.find(e=>e.a?.who).a.who.id=w.nextCharacterId;assert(!a.valid(bad));
  // Sentences from older saves still mark people by position.
  const sentence={day:w.day,t:name+'離開城鎮。',category:'world',refs:[{id:other.id,start:0,end:name.length}]},kept=copy(w);kept.log=[sentence,...kept.log.filter(e=>e.category!=='world')];assert(a.valid(kept));
  const offset=copy(kept);offset.log[0].refs[0].end=100000;assert(!a.valid(offset));
  a.startBattle(false);a.attack();assert(w.battleRecord.lines.some(e=>e.m==='battle.hit'));assert(!w.log.some(e=>e.m==='battle.hit'));
  assert(a.valid(w));assert.deepEqual(copy(engine(0,copy(w)).s),copy(w));
  for(let i=0;i<30&&w.battle;i++)a.flee();assert(!w.battle&&w.battleRecord.outcome!=='active');assert(a.journalMarkup().includes('最近一場戰鬥'));assert(a.valid(w));
  const b=engine(),bw=b.s,bp=bw.player,q=bw.quests.find(q=>q.from===bp.loc&&q.type==='delivery');
  b.accept(q.id);bp.food=0;bp.herb=0;assert(b.quest(q).includes('尚缺')&&b.quest(q).includes('尚未抵達'));
  const accepted=copy(bw);b.answer(false);assert(!b.abandonTown(q.id));assert.deepEqual(copy(bw),accepted);
  b.answer(true);assert(b.abandonTown(q.id));assert.equal(q.status,'abandoned');assert.equal(bp.rep,accepted.player.rep-b.CONFIG.quest.expiryRepLoss);
  assert.equal(bw.day,accepted.day);assert.equal(bw.r,accepted.r);assert.equal(bp.gold,accepted.player.gold);assert.equal(bp.food,accepted.player.food);
  assert(!b.abandonTown(q.id));b.accept(q.id);assert.equal(q.status,'abandoned');assert(bw.log[0].a.quest.id==='delivery');assert(b.valid(bw));
  const k=engine(),kw=k.s,kp=kw.player,kn=kw.npcs.find(n=>n.role==='mercenary');kn.loc=kp.loc;kn.food=3;kn.gold=200;kn.action={id:'patrol'};
  kw.equipment.markets[kn.loc]=kw.equipment.markets[kn.loc].filter(i=>i.type!=='armor');k.publishPersonContracts();
  const kq=k.personalQuests().find(q=>q.issuer===kn.id&&q.type==='armor');assert(kq);
  const equipped=k.Equipment.grant(kw,kp,'armor'),spare=k.Equipment.grant(kw,kp,'armor');equipped.durability=80;spare.durability=100;k.Equipment.equip(kw,kp,equipped.id);
  assert(k.playerContractAction(kq.id,'accept'));assert.equal(k.contractReady(kq,kp).item.id,spare.id);
  assert(k.contractRow(kq).includes('預計交付 #'+spare.id));assert(k.contractRow(kq).includes('耐久 ≥'));
  assert(k.playerContractAction(kq.id,'finish'));assert.equal(kp.gear.slots.armor,equipped.id);assert(kn.gear.items.some(i=>i.id===spare.id));
  kw.equipment.markets[kp.loc]=kw.equipment.markets[kp.loc].filter(i=>i.type!=='armor');
  const sale=copy(kw);k.answer(false);assert(!k.playerGearAction('sell',equipped.id));assert.deepEqual(copy(kw),sale);
  k.answer(true);assert(k.playerGearAction('sell',equipped.id));assert.equal(kp.gear.slots.armor,null);assert(k.valid(kw));assert(k.html.includes('持有 '+kp.food+' · 庫存'));
  // Dynamic route display is read-only, and open offers retain their original route.
  const route=engine(77777),rw=route.s,rp=rw.player,rq=rw.quests.find(q=>q.from===0&&q.type==='delivery');
  assert(route.quest(rq).includes('最短移動 2 日'));
  route.accept(rq.id);const reward=rq.reward,until=rq.until;assert(route.quest(rq).includes('距交付地 2 日'));
  rp.loc=rq.to;assert(route.quest(rq).includes('已抵達交付地'));assert.equal(rq.reward,reward);assert.equal(rq.until,until);
  const tool=route.Equipment.grant(rw,rp,'huntingKnife'),otherTool=route.Equipment.grant(rw,rp,'herbKnife');
  const broken=route.Equipment.grant(rw,rp,'workTool');broken.durability=0;
  assert.deepEqual(route.gearChoices(rp,'tool').map(i=>i.id),[tool.id,otherTool.id]);
  assert(route.playerGearAction('equip',tool.id));assert(route.messageText(rw.log[0]).includes('裝備獵刀 #'+tool.id));assert(!rw.log[0].warning);
  assert(route.playerGearAction('equip',otherTool.id));assert.equal(rp.gear.slots.tool,otherTool.id);
  assert(route.playerGearAction('unequip','tool'));assert(route.messageText(rw.log[0]).includes('卸下採藥刀 #'+otherTool.id));
  const sword=rp.gear.items.find(i=>i.type==='sword');sword.durability=1;
  route.startBattle(false);route.attack();
  const warning=rw.log.find(e=>e.warning&&route.messageText(e).includes('短劍 #'+sword.id));assert(warning);
  assert(rw.battleRecord.warningLines.some(Boolean));assert(route.valid(rw));
  const malformed=copy(rw);malformed.battleRecord.warningLines=[];assert(!route.valid(malformed));
  const malformedLog=copy(rw);malformedLog.log.find(e=>e.warning).warning='red';assert(!route.valid(malformedLog));
  // Keep bounded warning flags in sync with the bounded history.
  for(let i=0;i<80;i++)route.battleMessage('battle.hit',{damage:i},i%2===0);
  assert.equal(rw.battleRecord.lines.length,70);assert.equal(rw.battleRecord.warningLines.length,70);assert(route.valid(rw));
  const old=engine(0,fixture);assert(old.valid(old.s));assert.deepEqual(copy(old.s),fixture);old.render();assert.deepEqual(copy(old.s),fixture);
  old.attack();assert(old.s.battleRecord.lines.some(e=>e.m==='battle.earlier-save'));assert(old.valid(old.s));
  for(const seed of [1,42,12345,20261208,4294967295]){
    const world=engine(seed,undefined,true);for(let i=0;i<365;i++){world.advanceWorldDay();assert(world.valid(world.s))}
    const again=engine(0,copy(world.s),true);for(let i=0;i<15;i++){world.advanceWorldDay();again.advanceWorldDay();assert.deepEqual(copy(world.s),copy(again.s))}
  }
  return true;
}
if(require.main===module){
  const root=path.join(__dirname,'..'),src=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  runPolish(src,JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/v0.3-a-second-save.json'),'utf8')));
  console.log('PASS: independent journal retention, actual-price trade grouping, stable visitor identity, battle history, abandon, gear safety, synthetic v4 fixture and autonomous worlds');
}
module.exports=runPolish;
