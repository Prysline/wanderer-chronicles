// Gear made to order. First version: only the player orders, but each order names who placed it.
// Saved as w.customOrders, left out when there is none. An order holds its piece while the shop keeps it;
// once put up for sale the piece is in that town's market, and after a sale only the day is left.
// `told` is the last state the orderer learned; news reaches them only in that town.
function customOrderEnabled(w=s){return !!w&&w.v===6&&CONFIG.equipment.enabled&&MATERIAL_GOODS;}
function customOrders(w=s){return w?.customOrders??[];}
function setCustomOrders(w,list){if(list.length)w.customOrders=list;else delete w.customOrders;}
function ordersBy(w,id){return customOrders(w).filter(o=>o.by.id===id);}
// making → ready → waiting (kept in the shop, the market being full) or listed → sold.
function orderState(w,o){
  if(Object.hasOwn(o,'sold'))return 'sold';
  if(!o.item)return 'listed';
  return w.day<o.ready?'making':w.day<=o.until?'ready':'waiting';
}
// What the orderer can tell from where they are: away from that town, nothing after the keeping time.
function orderSeen(w,o){
  if(!playerOutsideTown()&&w.player.loc===o.town)return orderState(w,o);
  return w.day<o.ready?'making':w.day<=o.until?'ready':'unknown';
}
function orderMaterial(type){return goodIds.indexOf(CONFIG.gearMaterial.types[type]);}
// The cost of an order here now. Own material goes first; what is missing is bought from the town
// one piece at a time at its market price, as if bought there just before.
function orderQuote(w,n,type){
  const t=CONFIG.customOrder.types[type],g=orderMaterial(type),stock=w.towns[n.loc].stock[g];
  const own=Math.min(n[goodIds[g]],t.qty),missing=t.qty-own,prices=[];
  for(let k=0;k<Math.min(missing,stock);k++)prices.push(price(n.loc,g,stock-k));
  const material=prices.reduce((a,b)=>a+b,0);
  return {type,g,qty:t.qty,own,missing,prices,material,fee:t.fee,total:t.fee+material,days:t.days,townShort:missing>stock};
}
// Why the player cannot order this here now; empty when they can.
function orderReasons(type){
  const p=s.player,q=orderQuote(s,p,type),reasons=[];
  if(blocked())return [blockedReason()];
  if(ordersBy(s,p.id).length>=CONFIG.customOrder.maxOpen)reasons.push('order.full');
  if(q.townShort)reasons.push('order.town-short');
  else if(p.gold<q.total)reasons.push('order.short-gold');
  return reasons;
}
function placeOrder(type){
  if(!s||blocked()||playerOutsideTown()||!customOrderEnabled()||!Object.hasOwn(CONFIG.customOrder.types,type)||orderReasons(type).length)return false;
  const p=s.player,i=p.loc,q=orderQuote(s,p,type);
  const ready=s.day+q.days,until=ready+CONFIG.customOrder.keepDays-1;
  const wording={gear:type,good:goodIds[q.g],qty:q.qty,fee:q.fee,ready,until};
  const prompt=q.missing?textOf('ui.order.confirm-bought',{...wording,bought:q.missing,cost:q.material,total:q.total}):
    textOf('ui.order.confirm',wording);
  if(!askConfirm(prompt))return false;
  if(!ensureEquipment())return false;
  // Every condition was checked above, so none of these moves can fail part way.
  for(const unit of q.prices)if(!townMarketGood(s,p,q.g,'personal',true,1,unit,marketCap(q.g,i)))throw Error('order material');
  if(!settleAssetMoves([{from:goodCell(p,goodIds[q.g],q.g),to:null,amount:q.qty,reason:'gear-material'}])||
     !settleTownCash(s,i,p,'background',true,q.fee))throw Error('order payment');
  const item=Equipment.make(s,type);if(!item)throw Error('order item');
  setCustomOrders(s,[...customOrders(),{id:item.id,type,town:i,by:personValue(p),ready,until,told:'making',item}]);
  const values={place:townId(i),gear:type,item:item.id,good:goodIds[q.g],qty:q.qty,fee:q.fee,day:ready};
  if(q.missing)log('journal.order-placed-bought-own',{...values,bought:q.missing,cost:q.material});
  else log('journal.order-placed-own',values);
  commit();return true;
}
// The daily step, before the town restocks: what nobody came for goes up for sale where there is room.
function advanceCustomOrders(w){
  for(const o of customOrders(w)){
    if(!o.item||w.day<=o.until)continue;
    const market=w.equipment.markets[o.town];
    if(market.filter(i=>i.type===o.type).length>=CONFIG.equipment.stockPerType)continue;
    market.push(o.item);delete o.item;
  }
}
// Someone bought a piece from a market: if it was made to order, the order is over.
function customOrderSold(w,id){
  const o=customOrders(w).find(o=>o.id===id&&!o.item&&!Object.hasOwn(o,'sold'));
  if(!o)return;
  o.sold=w.day;if(w===s)noticeOrders();
}
const ORDER_NEWS={ready:'journal.order-ready-own',waiting:'journal.order-waiting-own',listed:'journal.order-listed-own',sold:'journal.order-sold-own'};
// In a town, the player learns what became of their orders there. A sold one is then closed.
function noticeOrders(){
  if(!customOrders().length||s.dead||playerOutsideTown())return;
  const p=s.player,left=[];
  for(const o of customOrders()){
    const now=o.by.id===p.id&&o.town===p.loc?orderState(s,o):null;
    if(now&&now!=='making'&&now!==o.told){
      const values={place:townId(o.town),gear:o.type,item:o.id};
      log(ORDER_NEWS[now],now==='sold'?{...values,day:o.sold}:values);o.told=now;
    }
    if(now!=='sold')left.push(o);
  }
  setCustomOrders(s,left);
}
// Free to take once made: from the shop, or from the market until somebody buys it.
function collectOrder(id){
  if(!s||blocked()||playerOutsideTown()||!customOrderEnabled())return false;
  noticeOrders();
  const p=s.player,o=customOrders().find(o=>o.id===id&&o.by.id===p.id&&o.town===p.loc);
  if(!o||!['ready','waiting','listed'].includes(orderState(s,o))||!p.gear)return false;
  let item=o.item;
  if(!item){
    const market=s.equipment.markets[o.town];item=market.find(i=>i.id===id);
    if(!item)return false;
    market.splice(market.indexOf(item),1);
  }
  p.gear.items.push(item);setCustomOrders(s,customOrders().filter(x=>x!==o));
  log('journal.order-collected-own',{gear:o.type,item:o.id});
  commit();return true;
}
// Orders are an optional part of a v:6 save. A damaged one rejects the whole save.
function validCustomOrders(w){
  if(!Object.hasOwn(w,'customOrders'))return true;
  const list=w.customOrders,obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const int=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  if(w.v!==6||!MATERIAL_GOODS||!CONFIG.equipment.enabled||!Array.isArray(list)||!list.length||!obj(w.equipment))return false;
  const ids=new Set(),count=new Map(),c=CONFIG.customOrder,longest=Math.max(...Object.values(c.types).map(t=>t.days));
  const base=['id','type','town','by','ready','until','told'];
  for(const o of list){
    if(!obj(o)||!int(o.id,1,w.equipment.nextId-1)||ids.has(o.id)||!Object.hasOwn(c.types,o.type)||!int(o.town,0,w.towns.length-1))return false;
    ids.add(o.id);
    // First version: the player only.
    if(!obj(o.by)||Object.keys(o.by).length!==1||o.by.id!==w.player.id)return false;
    count.set(o.by.id,(count.get(o.by.id)??0)+1);
    if(!int(o.ready,2,w.day+longest)||o.until!==o.ready+c.keepDays-1)return false;
    const held=Object.hasOwn(o,'item'),sold=Object.hasOwn(o,'sold');
    if(Object.keys(o).length!==base.length+(held||sold?1:0)||!base.every(k=>Object.hasOwn(o,k)))return false;
    if(held&&(!obj(o.item)||o.item.id!==o.id||o.item.type!==o.type))return false;
    // A piece goes up for sale only after the keeping time, so it cannot have sold before.
    if(sold&&!int(o.sold,o.until+1,w.day))return false;
    if(!held&&!sold&&!w.equipment.markets[o.town].some(i=>i.id===o.id&&i.type===o.type))return false;
    if(!held&&w.day<=o.until)return false;
    const state=sold?'sold':!held?'listed':w.day<o.ready?'making':w.day<=o.until?'ready':'waiting';
    // What the orderer learned is never ahead of what happened, and a sale is closed once told.
    const told={making:['making'],ready:['making','ready'],waiting:['making','ready','waiting'],listed:['making','ready','waiting','listed'],sold:['making','ready','waiting','listed']}[state];
    if(!told.includes(o.told))return false;
  }
  return [...count.values()].every(n=>n<=c.maxOpen);
}
