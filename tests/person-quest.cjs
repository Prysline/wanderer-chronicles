'use strict';
const {clockFixture,setFixtureDay}=require('./clock-fixture.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function runContractTests(src,fixture){
  fixture=clockFixture(fixture);
  const copy=x=>JSON.parse(JSON.stringify(x));
  // Historical exact daily outcomes run in explicit isolation; the multi-seed observations use default rules.
  // Count actual completed core operations, not the rolling UI journal sampled at
  // 08:00. A daily advance includes events from two calendar dates, and old log
  // entries may be evicted. The wrappers neither change outcomes nor consume RNG.
  const observeContracts=`
const observedContracts={published:0,accepted:0,completed:0};
const basePublish=publishPersonContracts,baseAccept=acceptContract,baseFinish=finishContract;
publishPersonContracts=function(...args){const before=s.personalQuestId||0;const result=basePublish(...args);observedContracts.published+=(s.personalQuestId||0)-before;return result;};
acceptContract=function(...args){const result=baseAccept(...args);if(result)observedContracts.accepted++;return result;};
finishContract=function(...args){const result=baseFinish(...args);if(result)observedContracts.completed++;return result;};
`;
  function engine(seed=12345,initial,liveNpc=false){
    const memory=new Map(initial?[['wanderer_sandbox_v5',JSON.stringify(initial)]]:[]),app={innerHTML:''};
    const load=new Function('document','localStorage','confirm','alert',(liveNpc?src:src.replace("try{let x=JSON.parse(localStorage.getItem(KEY));","CONFIG.minuteLife.npcEnabled=false;try{let x=JSON.parse(localStorage.getItem(KEY));"))+'\n'+(liveNpc?observeContracts:'const observedContracts=null;')+'\nreturn {observedContracts,newGame,advanceWorldDay,valid,render,personalQuests,contractOffers,publishPersonContracts,acceptContract,finishContract,contractReady,contractById,refreshPersonContracts,contractActorHeld,contractIssuerMoved,canAcceptContract,npcContractStep,playerContractAction,personTradeAction,expireVisitors,spawnVisitor,toggleFollow,contractRow,personInfoMarkup,Equipment,CONFIG,isVisitor,get s(){return s}};');
    const e=load({getElementById:()=>app},{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)},()=>true,()=>{});
    if(!initial)e.newGame('委託測試',String(seed));return e;
  }
  function prepare(e,n=e.s.npcs[0]){
    const w=e.s,p=w.player;n.loc=p.loc;n.role='mercenary';n.action={id:'patrol'};n.food=1;n.gold=200;p.food=6;
    w.towns[n.loc].stock[0]=0;
    for(const a of w.npcs){a.cargo=[0,0];delete a.personTradeRoute;if(a!==n)a.food=0}
    return n;
  }
  function offer(e,n){
    e.publishPersonContracts();const q=e.personalQuests().find(q=>q.issuer===n.id);
    assert(q&&q.kind==='food');return q;
  }
  function total(w){return w.player.gold+w.npcs.reduce((v,n)=>v+n.gold,0)+w.personalQuests.reduce((v,q)=>v+q.escrow,0)}
  const a=engine(),w=a.s,p=w.player,n=prepare(a);
  // Ordinary feasible purchases suppress publication; genuine shortage triggers it.
  w.towns[n.loc].stock[0]=1;assert(!a.contractOffers(n).some(q=>q.kind==='food'));
  w.towns[n.loc].stock[0]=0;
  const q=offer(a,n),prior=copy(w),sum=total(w);
  assert(a.contractRow(q).includes('採購糧食'));assert(a.personInfoMarkup(n).includes('發布的個人委託'));a.render();
  assert.deepEqual(copy(w),prior);
  assert(a.playerContractAction(q.id,'accept'));assert.equal(n.gold,200-q.reward);assert.equal(q.escrow,q.reward);assert.equal(q.carrier,p.id);
  assert.equal(total(w),sum);assert.equal(w.day,prior.day);assert.equal(w.r,prior.r);
  assert(!a.acceptContract(q,w.npcs[1]));assert(!a.playerContractAction(q.id,'accept'));
  const accepted=copy(w),again=engine(0,accepted);assert.deepEqual(copy(again.s),accepted);
  assert(a.playerContractAction(q.id,'finish'));assert.equal(p.food,5);assert.equal(n.food,2);
  assert.equal(p.gold,prior.player.gold+q.reward);assert.equal(total(w),sum);assert.equal(w.day,prior.day);
  assert(!a.playerContractAction(q.id,'finish'));assert(a.valid(w));
  // Actual other trade can meet the need and refunds committed money, no penalty.
  const b=engine(),bw=b.s,bn=prepare(b),bq=offer(b,bn),rep=bw.player.rep;
  assert(b.playerContractAction(bq.id,'accept'));const refund=bq.escrow;
  assert(b.personTradeAction(bn.id,'sell','good',0,'personal','food'));
  const afterFirst=bn.gold;
  assert(b.personTradeAction(bn.id,'sell','good',0,'personal','food'));
  assert(!b.contractById(bq.id));assert.equal(bw.player.rep,rep);assert(bn.gold>afterFirst);
  assert.equal(bq.escrow,0);assert(b.valid(bw));
  // Wrong location cannot deliver; an issuer move at the deadline cancels without blame.
  const c=engine(),cw=c.s,cn=prepare(c),cq=offer(c,cn);
  assert(c.playerContractAction(cq.id,'accept'));setFixtureDay(cw,cq.until);
  const oldLoc=cn.loc;cn.loc=1;const distant=copy(cw);
  assert(!c.playerContractAction(cq.id,'finish'));assert.deepEqual(copy(cw),distant);
  c.contractIssuerMoved(cn,oldLoc);assert(!c.contractById(cq.id));assert.equal(cn.gold,200);assert.equal(cw.player.rep,0);
  // Abandon and ordinary expiry refund exactly once and penalize the PC, not the issuer.
  const d=engine(),dw=d.s,dn=prepare(d),dq=offer(d,dn);
  assert(d.playerContractAction(dq.id,'accept'));assert(d.playerContractAction(dq.id,'abandon'));
  assert.equal(dn.gold,200);assert.equal(dw.player.rep,-d.CONFIG.quest.expiryRepLoss);assert(!d.playerContractAction(dq.id,'abandon'));
  const x=engine(),xw=x.s,xn=prepare(x),xq=offer(x,xn);assert(x.playerContractAction(xq.id,'accept'));
  setFixtureDay(xw,xq.until+1);x.refreshPersonContracts();assert.equal(xn.gold,200);assert.equal(xw.player.rep,-x.CONFIG.quest.expiryRepLoss);assert(!x.contractById(xq.id));
  // NPC competes for a real open contract and actually gathers; the player never participates.
  const g=engine(),gw=g.s,gn=prepare(g),gq=offer(g,gn),carrier=gw.npcs[1];
  carrier.loc=gn.loc;carrier.food=3;carrier.gold=100;const pc=copy(gw.player),fund=total(gw);
  setFixtureDay(gw,gw.day+1);assert(g.npcContractStep(carrier));assert(!g.contractById(gq.id));assert.equal(gn.food,2);
  assert.equal(carrier.gold,100+gq.reward);assert(carrier.cargo[0]>=1);assert.equal(total(gw),fund);assert.deepEqual(copy(gw.player),pc);assert(g.valid(gw));
  // Equipment uses the same unique item and removes a player's equipped reference.
  const k=engine(),kw=k.s,kn=kw.npcs.find(n=>n.role==='mercenary');kn.loc=kw.player.loc;kn.food=3;kn.gold=200;kn.action={id:'patrol'};
  kw.equipment.markets[kn.loc]=kw.equipment.markets[kn.loc].filter(i=>i.type!=='armor');
  k.publishPersonContracts();const kq=k.personalQuests().find(q=>q.issuer===kn.id);assert(kq&&kq.kind==='gear'&&kq.type==='armor');
  const armor=k.Equipment.grant(kw,kw.player,'armor');assert(k.Equipment.equip(kw,kw.player,armor.id));armor.durability=80;
  const kgold=total(kw);assert(k.playerContractAction(kq.id,'accept'));assert(k.playerContractAction(kq.id,'finish'));
  assert.equal(kn.gear.items.find(i=>i.id===armor.id),armor);assert.equal(armor.durability,80);assert.equal(kw.player.gear.slots.armor,null);assert.equal(total(kw),kgold);assert(k.valid(kw));
  // Both issuer and carrier obligations retain an expired visitor; ordinary follow is independent.
  const v=engine(),vw=v.s;v.spawnVisitor();const guest=vw.npcs.find(v.isVisitor);setFixtureDay(vw,vw.day+1);
  prepare(v,guest);const vq=offer(v,guest);guest.followed=true;
  assert(v.playerContractAction(vq.id,'accept'));setFixtureDay(vw,guest.visitorUntil);v.expireVisitors();
  assert(vw.npcs.includes(guest)&&v.contractActorHeld(guest.id));assert(v.valid(vw));assert.equal(v.contractOffers(guest).length,0);
  v.toggleFollow(guest.id);assert(vw.npcs.includes(guest)&&!guest.followed&&v.contractActorHeld(guest.id));
  assert(v.playerContractAction(vq.id,'finish'));assert(!vw.npcs.includes(guest));assert(!(vw.dormantVisitors||[]).some(n=>n.id===guest.id));assert(v.valid(vw));
  const h=engine(),hw=h.s;h.spawnVisitor();const hv=hw.npcs.find(h.isVisitor);setFixtureDay(hw,hw.day+1);
  const hn=prepare(h);hv.loc=hn.loc;hv.food=3;hv.gold=100;hv.followed=true;const hq=offer(h,hn);
  assert(h.acceptContract(hq,hv));setFixtureDay(hw,hv.visitorUntil);h.expireVisitors();assert(hw.npcs.includes(hv)&&h.contractActorHeld(hv.id));assert(h.valid(hw));
  setFixtureDay(hw,hq.until+1);h.refreshPersonContracts();h.expireVisitors();assert(!hw.npcs.includes(hv));assert(hw.dormantVisitors.some(n=>n.id===hv.id));assert(h.valid(hw));
  // Reject malformed escrow, duplicate obligations, missing participants and impossible dates.
  const bads=[z=>z.personalQuests[0].escrow++,z=>z.personalQuests[0].issuer=999999,z=>z.personalQuests.push(copy(z.personalQuests[0])),z=>z.personalQuests[0].until++,z=>z.personalQuests[0].carrier=z.personalQuests[0].issuer,z=>delete z.personalQuestId];
  for(const mutate of bads){const bad=copy(accepted);mutate(bad);assert(!a.valid(bad))}
  const old=engine(0,fixture);assert(old.s&&old.valid(old.s));assert.deepEqual(copy(old.s),fixture);
  assert(old.s.npcs.some(n=>n.personTradeRoute));assert(old.s.dormantVisitors.length);
  const reports=[];
  for(const seed of [1,42,12345,20261208,4294967295]){
    const e=engine(seed,undefined,true),s=e.s;
    const p=copy(s.player);
    for(let day=0;day<365;day++){
      e.advanceWorldDay();assert(e.valid(s));

    }
    // Frequencies are balance observations, not a fixed number of artificially generated contracts.
    assert.deepEqual(copy(s.player),p);
    const {published,accepted,completed}=e.observedContracts;
    const next=engine(0,copy(s),true);for(let j=0;j<15;j++){e.advanceWorldDay();next.advanceWorldDay();assert.deepEqual(copy(e.s),copy(next.s))}
    reports.push({seed,published,accepted,completed});
  }
  assert(reports.some(x=>x.published>0)&&reports.some(x=>x.accepted>0)&&reports.some(x=>x.completed>0),'actual default worlds must demonstrate contract activity');
  return reports;
}
if(require.main===module){
  const root=path.join(__dirname,'..'),src=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const old=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/v0.3-a-first-save.json'),'utf8'));
  const reports=runContractTests(src,old);
  fs.mkdirSync(path.join(root,'acceptance-results'),{recursive:true});fs.writeFileSync(path.join(root,'acceptance-results/person-quests.json'),JSON.stringify(reports,null,2)+'\n');
  console.log(JSON.stringify(reports));console.log('PASS: personal contract real demand, escrow, competition, goods/gear fulfillment, cancellation responsibility, obligation retention, malformed saves and autonomous worlds');
}
module.exports=runContractTests;
