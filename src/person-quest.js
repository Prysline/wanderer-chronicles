// v0.3-A second delivery: actual procurement contracts, no parallel inventory.
function personalQuests(w=s){return Array.isArray(w?.personalQuests)?w.personalQuests:[]}
function contractHeldIn(w,id){return personalQuests(w).some(q=>q&&Number.isSafeInteger(q.carrier)&&(q.issuer===id||q.carrier===id))}
function contractActorHeld(id){return CONFIG.personQuest.enabled&&contractHeldIn(s,id)}
function contractActor(id){return id===s.player.id?s.player:s.npcs.find(n=>n.id===id)}
function contractOpenActor(n){return !!n&&(!isVisitor(n)||s.day<n.visitorUntil)}
function contractById(id){return personalQuests().find(q=>q.id===id)}
function contractLabel(q){return q.kind==='gear'?'取得'+Equipment.types[q.type].name:'採購'+goods[q.g]+' ×1'}
function contractNeed(q,n){
  if(!n)return null;
  if(q.kind==='food')return (s.v===6?!!personFoodDemand(n)?.missing:CONFIG.life.enabled&&personalFood(n)<npcFoodReserve())?{purpose:'food'}:null;
  if(q.kind==='cargo'){if(n.cargo[q.g])return null;const route=personMerchantPlan(n,q.g,q.reward);return route?{purpose:'cargo',route}:null}
  if(s.v===6){const d=personGearDemand(n,q.type);return d?.needsReplacement&&!d.repairAffordable?{min:d.procurementMin}:null;}
  if(!CONFIG.equipment.enabled||!personWantedGear(n).includes(q.type))return null;
  const item=bestOwned(gearActorView(n),q.type)[0];
  if(item&&item.durability>CONFIG.equipment.npcRepairAt)return null;
  if(item&&item.maxDurability-CONFIG.equipment.repairLoss>item.durability&&
     n.gold-Equipment.repairPrice(item)>=personReserve(n))return null;
  return {min:Math.max(CONFIG.equipment.npcRepairAt,item?item.durability+CONFIG.equipment.repairLoss:0)};
}
function contractGearItem(q,n,need){
  if(!need)return null;
  const gear=gearActorView(n).gear,equipped=new Set(Object.values(gear?.slots||{}));
  return (gear?.items||[]).filter(i=>i.type===q.type&&i.durability>need.min&&
    Equipment.sellPrice(i)>0&&(n===s.player||!equipped.has(i.id)))
    .sort((a,b)=>Number(equipped.has(a.id))-Number(equipped.has(b.id))||a.durability-b.durability||a.id-b.id)[0]||null;
}
function contractSource(q,n){return personGoodSources(n,q.g).find(source=>personGoodCount(n,q.g,source)>0)}
function contractLocalSupply(q,n,need){
  if(q.kind==='gear'){
    const m=gearWorldView().equipment?.markets[n.loc]||[];
    if(m.some(i=>i.type===q.type&&i.durability>need.min&&n.gold-Equipment.buyPrice(i)>=personReserve(n)))return true;
    return personPartners(n).some(p=>(p.gear?.items||[]).some(i=>i.type===q.type&&i.durability>need.min&&personGearQuote(p,n,i.id,'ask')));
  }
  if(s.towns[n.loc].stock[q.g]>0&&personGoodNeed(n,q.g,need.purpose,price(n.loc,q.g))&&
     n.gold-price(n.loc,q.g)>=personReserve(n))return true;
  return personPartners(n).some(p=>personGoodSources(p,q.g).some(source=>personGoodQuote(p,n,q.g,source,need.purpose,'ask')));
}
function contractOffers(n){
  if(!CONFIG.personQuest.enabled||!CONFIG.personTrade.enabled||!contractOpenActor(n)||!personNpcCanAct(n)||
    personalQuests().some(q=>q.issuer===n.id))return [];
  const c=CONFIG.personQuest,offers=[];
  // Non-emergency reserve only: daily survival has already been processed.
  if(personalFood(n)>=CONFIG.survival.dailyFood&&personalFood(n)<npcFoodReserve())
    offers.push({kind:'food',g:0,reward:price(n.loc,0)+c.laborBonus});
  if(n.role==='商人')for(let g=0;g<goods.length;g++)
    offers.push({kind:'cargo',g,reward:price(n.loc,g)+c.laborBonus});
  for(const type of personWantedGear(n)){
    const possible=(s.equipment?.markets||[]).flatMap(m=>m.filter(i=>i.type===type&&i.durability>CONFIG.equipment.npcRepairAt));
    if(possible.length)offers.push({kind:'gear',type,reward:Math.min(...possible.map(Equipment.buyPrice))+c.laborBonus});
  }
  return offers.filter(q=>{
    const need=contractNeed(q,n);
    return need&&n.gold-q.reward>=personReserve(n)&&!contractLocalSupply(q,n,need)&&
      (q.kind!=='gear'||s.equipment.markets.some(m=>m.some(i=>i.type===q.type&&i.durability>need.min&&Equipment.buyPrice(i)<q.reward)));
  });
}
function publishPersonContracts(){
  if(!CONFIG.personQuest.enabled)return;
  for(const n of s.npcs){
    const q=contractOffers(n)[0];if(!q)continue;
    if(!Number.isSafeInteger((s.personalQuestId||0)+1)||!Number.isSafeInteger(s.day+CONFIG.personQuest.days))continue;
    s.personalQuestId=(s.personalQuestId||0)+1;
    (s.personalQuests??=[]).push({...q,id:s.personalQuestId,issuer:n.id,carrier:null,created:s.day,until:s.day+CONFIG.personQuest.days,escrow:0});
    logPeople([n,'發布個人委託：'+contractLabel(q)+'，'+q.reward+' G。']);
  }
}
function canAcceptContract(q,n){
  if(!CONFIG.personQuest.enabled||!q||!personalQuests().includes(q)||q.carrier!==null||q.escrow!==0||!n||!contractOpenActor(n)||s.day>q.until)return false;
  const issuer=contractActor(q.issuer);
  if(!contractOpenActor(issuer)||!personPair(n,issuer)||!contractNeed(q,issuer)||issuer.gold-q.reward<personReserve(issuer))return false;
  const count=personalQuests().filter(x=>x.carrier===n.id).length;
  return count<(n===s.player?CONFIG.personQuest.playerMax:1);
}
function acceptContract(q,n){
  if(!canAcceptContract(q,n))return false;
  const issuer=contractActor(q.issuer);
  if(!settleAssetMoves([{from:goldCell(issuer),to:goldCell(q,'escrow',q.reward),amount:q.reward}]))return false;
  q.carrier=n.id;
  logPeople([n,'接受',issuer,'的個人委託：'+contractLabel(q)+'，報酬已預留。']);
  return true;
}
function removeContract(q){s.personalQuests=personalQuests().filter(x=>x!==q)}
function closeContract(q,reason,penalty=false){
  if(!q||!personalQuests().includes(q))return false;
  const issuer=contractActor(q.issuer),carrier=contractActor(q.carrier);
  if(q.escrow){
    if(!issuer||!settleAssetMoves([{from:goldCell(q,'escrow',q.reward),to:goldCell(issuer),amount:q.escrow}]))return false;
  }
  if(penalty&&carrier===s.player)s.player.rep-=CONFIG.quest.expiryRepLoss;
  logPeople([issuer||'委託人','的個人委託「'+contractLabel(q)+'」'+reason+(penalty&&carrier===s.player?'，聲望 −'+CONFIG.quest.expiryRepLoss:'')+'。'],carrier===s.player?'player':'world',penalty);
  removeContract(q);return true;
}
function contractReady(q,n){
  if(!q||!personalQuests().includes(q)||q.carrier!==n?.id||!n||s.day>q.until)return null;
  const issuer=contractActor(q.issuer),need=contractNeed(q,issuer);
  if(!need||!personPair(n,issuer)||!Number.isSafeInteger(n.gold+q.escrow)||q.escrow!==q.reward)return null;
  if(q.kind==='gear'){const item=contractGearItem(q,n,need);return item?{issuer,need,item}:null}
  const source=contractSource(q,n);return source?{issuer,need,source}:null;
}
function finishContract(q,n){
  const ready=contractReady(q,n);if(!ready)return false;
  const {issuer,need,item,source}=ready;
  if(item){
    if(!ensureEquipment()||!Equipment.transfer(s,n,issuer,item.id,q.escrow,0,q))return false;
    Equipment.equip(s,issuer,item.id);
  }else{
    if(!movePersonGood(n,issuer,q.g,source,need.purpose,need.route,[{from:goldCell(q,'escrow',q.reward),to:goldCell(n),amount:q.escrow}]))return false;
  }
  trainAbility(n,'trade');trainAbility(issuer,'trade');
  if(n===s.player)s.player.rep+=CONFIG.quest.completeRep;
  logPeople([n,'完成',issuer,'的個人委託：'+contractLabel(q)+'，+'+q.reward+' G。']);
  removeContract(q);return true;
}
function refreshPersonContracts(){
  if(!CONFIG.personQuest.enabled)return;
  for(const q of personalQuests().slice()){
    const issuer=contractActor(q.issuer);
    if(!issuer||!contractNeed(q,issuer))closeContract(q,'需求已消失，取消');
    else if(q.carrier===null&&(!contractOpenActor(issuer)||issuer.gold-q.reward<personReserve(issuer)))closeContract(q,'撤回');
    else if(s.day>q.until)closeContract(q,q.carrier===null?'到期撤回':'逾期失敗',q.carrier!==null);
  }
}
function withdrawIssuerContracts(n){
  if(!CONFIG.personQuest.enabled)return;
  for(const q of personalQuests().slice())if(q.issuer===n.id&&q.carrier===null)closeContract(q,'委託人離開，撤回');
}
function contractIssuerMoved(n,from){
  if(!CONFIG.personQuest.enabled||from===n.loc)return;
  for(const q of personalQuests().slice()){
    if(q.issuer!==n.id||q.carrier===null)continue;
    const carrier=contractActor(q.carrier);if(!carrier)continue;
    const remaining=minuteNpcEnabled()?q.until*MINUTES_PER_DAY-1-s.worldMinute:q.until-s.day+Number(carrier!==s.player&&s.npcs.indexOf(carrier)>s.npcs.indexOf(n));
    const eta=to=>minuteNpcEnabled()?roadActorEta(carrier,to):roadDistance(carrier.loc,to);
    if(eta(from)<=remaining&&eta(n.loc)>remaining)closeContract(q,'委託人移動造成無法按期交付，無責取消');
  }
}
function playerContractAction(id,action){
  if(!s||blocked())return false;
  const q=contractById(id),p=s.player;if(!q)return false;
  if(action==='finish'){const ready=contractReady(q,p);if(ready?.item&&!confirmEquippedTransfer(p,ready.item.id,'交付'))return false}
  const ok=action==='accept'?acceptContract(q,p):action==='finish'?finishContract(q,p):
    action==='abandon'&&q.carrier===p.id?closeContract(q,'承接人放棄',true):false;
  if(ok){refreshPersonContracts();expireVisitors();commit()}return !!ok;
}
function contractRouteFits(q,n,via,to){
  return minuteNpcEnabled()?roadActorEta(n,to,via)<=q.until*MINUTES_PER_DAY-1-s.worldMinute:roadDistance(n.loc,via)+roadDistance(via,to)<=q.until-s.day;
}
function contractNpcCanTry(q,n){
  if(n.personTradeRoute||!canAcceptContract(q,n)||(!minuteNpcEnabled()&&q.created>=s.day))return false;
  const issuer=contractActor(q.issuer),need=contractNeed(q,issuer);
  if(q.kind!=='gear')return !!contractSource(q,n)||personalFood(n)>=CONFIG.survival.dailyFood||n.gold>=personReserve(n)+price(n.loc,0);
  if(contractGearItem(q,n,need))return true;
  return (s.equipment?.markets||[]).some((m,i)=>contractRouteFits(q,n,i,issuer.loc)&&m.some(item=>item.type===q.type&&item.durability>need.min&&Equipment.buyPrice(item)<q.reward&&n.gold-Equipment.buyPrice(item)>=personReserve(n)));
}
function contractMove(n,to,q){
  if(n.loc===to)return false;
  const next=adj(n.loc).slice().sort((a,b)=>roadDistance(a,to)-roadDistance(b,to)||a-b)[0];
  if(next===undefined||roadDistance(next,to)>=roadDistance(n.loc,to))return false;
  delete n.personTradeRoute;if(minuteNpcEnabled()){const contract=q??personalQuests().find(x=>x.carrier===n.id);return startNpcTravel(n,next,'履行個人委託',contract?{deadline:contract.until*MINUTES_PER_DAY-1,target:to}:{});}n.loc=next;n.action='前往'+towns[next].n+'履行個人委託';if(q)finishContract(q,n);return true;
}
function contractBuyGear(q,n,need){
  const market=s.equipment.markets[n.loc],options=[];
  for(const item of market)if(item.type===q.type&&item.durability>need.min)
    options.push({item,cost:Equipment.buyPrice(item)});
  for(const p of personPartners(n))for(const item of p.gear?.items||[])if(item.type===q.type&&item.durability>need.min&&personGearSale(p,item))
    options.push({item,p,cost:personGearPrice(item,'ask')});
  const o=options.filter(o=>o.cost<q.reward&&n.gold-o.cost>=personReserve(n)).sort((a,b)=>a.cost-b.cost||a.item.id-b.item.id)[0];
  if(!o)return false;
  const ok=o.p?Equipment.transfer(s,o.p,n,o.item.id,o.cost,personReserve(n)):Equipment.buy(s,n,o.item.id,personReserve(n));
  if(ok){trainAbility(n,'trade');if(o.p)trainAbility(o.p,'trade');logPeople([n,'採購委託所需'+Equipment.types[q.type].name+' #'+o.item.id+'。'])}
  return ok;
}
function contractBuyGood(q,n){
  const t=s.towns[n.loc],g=q.g,options=[];
  if(t.stock[g]>0)options.push({cost:price(n.loc,g)});
  for(const p of personPartners(n))for(const source of personGoodSources(p,g))
    options.push({p,source,cost:personGoodAsk(p,g,source)});
  const o=options.filter(o=>o.cost<q.reward&&n.gold-o.cost>=personReserve(n)&&(!o.p||Number.isSafeInteger(o.p.gold+o.cost))).sort((a,b)=>a.cost-b.cost||(a.p?.id||0)-(b.p?.id||0))[0];
  if(!o||n.personTradeRoute||!Number.isSafeInteger(n.cargo[g]+1))return false;
  if(o.p){if(!movePersonGood(o.p,n,g,o.source,'cargo',undefined,[{from:goldCell(n),to:goldCell(o.p),amount:o.cost}]))return false;trainAbility(o.p,'trade')}
  else if(!townMarketGood(s,n,g,'cargo',true,1,o.cost,marketCap(g,n.loc),personReserve(n)))return false;
  trainAbility(n,'trade');logPeople([n,'購入委託所需'+goods[g]+'。']);return true;
}
function npcContractStep(n){
  if(!CONFIG.personQuest.enabled)return false;
  let q=personalQuests().find(q=>q.carrier===n.id);
  if(!q){q=personalQuests().find(q=>contractNpcCanTry(q,n));if(!q||!acceptContract(q,n))return false}
  const issuer=contractActor(q.issuer),need=contractNeed(q,issuer);
  if(!need){closeContract(q,'需求已消失，取消');return false}
  if(finishContract(q,n)){n.action='完成個人委託';return false}
  if(q.kind==='gear'){
    if(!contractGearItem(q,n,need))contractBuyGear(q,n,need);
    if(finishContract(q,n)){n.action='完成個人委託';return false}
    if(contractGearItem(q,n,need))return contractMove(n,issuer.loc,q);
    const market=(s.equipment?.markets||[]).map((m,i)=>({i,m})).filter(o=>o.i!==n.loc&&contractRouteFits(q,n,o.i,issuer.loc)&&o.m.some(i=>i.type===q.type&&i.durability>need.min&&Equipment.buyPrice(i)<q.reward&&n.gold-Equipment.buyPrice(i)>=personReserve(n))).sort((a,b)=>roadDistance(n.loc,a.i)-roadDistance(n.loc,b.i)||a.i-b.i)[0];
    return !!market&&contractMove(n,market.i);
  }
  if(contractSource(q,n))return contractMove(n,issuer.loc,q);
  const g=q.g;
  if(contractBuyGood(q,n)){
    if(finishContract(q,n)){n.action='完成個人委託';return false}
    return contractMove(n,issuer.loc,q);
  }
  // Gathering consumes the one existing major action, and uses normal yield/wear.
  if(n.personTradeRoute)return false;
  const action=g===0?'food':'herb';if(minuteNpcEnabled())return startNpcActivity(n,action,'contract');prepareNpcGear(n,action);
  const qty=gatherYield(g,n);if(!Number.isSafeInteger(n.cargo[g]+qty))return false;
  n.cargo[g]+=qty;trainAbility(n,action);gearWear(n,action);n.action=g===0?'採集委託糧食':'採集委託藥草';
  logPeople([n,'採集'+goods[g]+' ×'+qty+'以履行個人委託。']);finishContract(q,n);return true;
}
function validPersonQuests(w){
  const has=Object.hasOwn(w,'personalQuests'),hasId=Object.hasOwn(w,'personalQuestId');
  if(!has&&!hasId)return true;
  if(!has||!hasId||!Array.isArray(w.personalQuests)||!Number.isSafeInteger(w.personalQuestId)||w.personalQuestId<1)return false;
  const qs=w.personalQuests,ids=new Set(),issuers=new Set(),carriers=new Map(),npcs=new Map(w.npcs.map(n=>[n.id,n]));
  for(const q of qs){
    if(!q||typeof q!=='object'||Array.isArray(q)||!Number.isSafeInteger(q.id)||q.id<1||q.id>w.personalQuestId||ids.has(q.id)||!npcs.has(q.issuer)||issuers.has(q.issuer)||
      !Number.isSafeInteger(q.created)||q.created<1||q.created>w.day||q.until!==q.created+CONFIG.personQuest.days||q.until<w.day-(w.dead?1:0)||
      !Number.isSafeInteger(q.reward)||q.reward<1||q.reward>1000||!['food','cargo','gear'].includes(q.kind))return false;
    if(q.kind==='gear'?!Object.hasOwn(Equipment.types,q.type)||Object.hasOwn(q,'g'):!(q.g===0||q.g===1)||q.kind==='food'&&q.g!==0||Object.hasOwn(q,'type'))return false;
    if(q.carrier===null){if(q.escrow!==0||isVisitor(npcs.get(q.issuer))&&npcs.get(q.issuer).visitorUntil<=w.day&&!w.dead)return false}
    else{
      if(q.carrier===q.issuer||(!npcs.has(q.carrier)&&q.carrier!==w.player.id)||q.escrow!==q.reward||!Number.isSafeInteger(npcs.get(q.issuer).gold+q.escrow))return false;
      const count=(carriers.get(q.carrier)||0)+1;carriers.set(q.carrier,count);
      if(count>(q.carrier===w.player.id?CONFIG.personQuest.playerMax:1))return false;
    }
    ids.add(q.id);issuers.add(q.issuer);
  }
  return true;
}
