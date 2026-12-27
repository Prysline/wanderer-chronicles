// D third batch equipment core. Type definitions and prototype parameters live in CONFIG / DATA.
function isMaterialWork(k){return MATERIAL_WORK.includes(k);}
// Which gear helps with an activity: material work uses the tool made for town work.
function toolAction(kind){return isMaterialWork(kind)?'work':kind;}
const Equipment = (function equipmentCore(){
  // Reversible prototype defaults, not final balance. No game RNG is consumed here.
  const types=DATA.equipmentTypes,config=CONFIG.equipment;
  const slots=['weapon','armor','tool'];
  const keys=Object.keys(types);
  const own=(o,k)=>Object.hasOwn(o,k);
  const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
  const people=w=>[w.player,...w.npcs,...(w.dormantVisitors||[])];
  const active=(w,n)=>!w.dead&&(n===w.player||w.npcs.includes(n));
  const manage=(w,n)=>active(w,n)&&!(n===w.player&&w.battle);
  const empty=()=>({items:[],slots:{weapon:null,armor:null,tool:null}});
  function allocate(e,type){
    if(!own(types,type)||!int(e.nextId,1,Number.MAX_SAFE_INTEGER-1))return null;
    return {id:e.nextId++,type,durability:config.maxDurability,maxDurability:config.maxDurability};
  }
  function initialType(w,n){
    return n===w.player||n.role==='mercenary'?'sword':n.role==='hunter'?'herbKnife':null;
  }
  function seedActor(w,e,n){
    const gear=empty(),type=initialType(w,n);
    if(type){
      const item=allocate(e,type);
      if(item){gear.items.push(item);gear.slots[types[type].slot]=item.id;}
    }
    return gear;
  }
  // Old v:2 worlds have no equipment fields. Only one initialization is permitted.
  // Prepare the entire state before assignment; ordering by character identity is deterministic.
  function initialize(w){
    if(own(w,'equipment'))return valid(w);
    const all=people(w).slice().sort((a,b)=>a.id-b.id);
    if(all.some(n=>own(n,'gear')))return false;
    const e={nextId:1,markets:w.towns.map(()=>[]),restockDay:w.day};
    const gears=all.map(n=>seedActor(w,e,n));
    if(gears.some(g=>!g))return false;
    for(const market of e.markets)for(const type of keys){
      const item=allocate(e,type);if(!item)return false;market.push(item);
    }
    w.equipment=e;
    all.forEach((n,i)=>{n.gear=gears[i]});
    return true;
  }
  // Call only for a newly allocated active visitor, never for a returning visitor.
  function initializeActor(w,n){
    if(!w.equipment||!active(w,n))return false;
    if(own(n,'gear'))return false;
    const gear=seedActor(w,w.equipment,n);
    if(!gear)return false;
    n.gear=gear;return true;
  }
  const find=(n,id)=>n.gear?.items.find(i=>i.id===id);
  function equip(w,n,id){
    if(!manage(w,n))return false;
    const item=find(n,id);if(!item||item.durability<=0)return false;
    const slot=types[item.type].slot;
    if(n.gear.slots[slot]===id)return false;
    n.gear.slots[slot]=id;return true;
  }
  function unequip(w,n,slot){
    if(!manage(w,n)||!slots.includes(slot)||!n.gear||n.gear.slots[slot]===null)return false;
    n.gear.slots[slot]=null;return true;
  }
  function applicable(n,action){
    if(!n.gear)return null;
    for(const slot of slots){
      const item=find(n,n.gear.slots[slot]);
      if(item&&item.durability>0&&types[item.type].action===toolAction(action))return item;
    }
    return null;
  }
  function bonus(n,action){const item=applicable(n,action);return item?types[item.type].bonus:0}
  function detach(n,item){
    const slot=types[item.type].slot;
    if(n.gear.slots[slot]===item.id)n.gear.slots[slot]=null;
    n.gear.items.splice(n.gear.items.indexOf(item),1);
  }
  // Invoke once for an actually settled activity, never from a UI preview.
  function wear(w,n,action){
    if(!active(w,n))return null;
    const item=applicable(n,action);if(!item)return null;
    item.durability=Math.max(0,item.durability-types[item.type].wear);
    const retired=item.durability===0&&item.maxDurability<=config.repairLoss;
    if(retired)detach(n,item);
    return {id:item.id,type:item.type,durability:item.durability,retired};
  }
  function buyPrice(item){return Math.max(1,Math.ceil(types[item.type].price*(config.maxDurability+item.durability)/(2*config.maxDurability)))}
  function sellPrice(item){return Math.floor(types[item.type].price*item.durability/(2*config.maxDurability))}
  const plainRepair=item=>Math.ceil(types[item.type].price/2);
  // The good that gear of this type uses up, or -1 where only food and herbs exist.
  function materialOf(type){return MATERIAL_GOODS?goodIds.indexOf(CONFIG.gearMaterial.types[type]):-1}
  // An NPC does not use goods that are on their way to someone.
  function ownMaterial(w,n,g){
    if(n===w.player)return n[goodIds[g]]>0;
    return w.npcs.includes(n)&&n.cargo[g]>0&&!n.personTradeRoute&&!contractActorHeld(n.id);
  }
  // What a repair costs this person in the town they are in, and whose material it uses.
  function repairQuote(w,n,item){
    const g=materialOf(item.type),plain=plainRepair(item);
    if(g<0)return {g,from:null,cost:plain,saved:0};
    const stock=w.towns[n.loc].stock[g];
    if(ownMaterial(w,n,g)){const saved=Math.min(price(n.loc,g,stock),Math.floor(plain/2));return {g,from:'own',cost:plain-saved,saved};}
    return stock>0?{g,from:'town',cost:plain,saved:0}:{g,from:'none',cost:Math.ceil(plain*CONFIG.gearMaterial.shortagePercent/100),saved:0};
  }
  // Without a person: the price where the town has the material.
  function repairPrice(item,w=null,n=null){return n?repairQuote(w,n,item).cost:plainRepair(item)}
  function useMaterial(holder,key,g){return settleAssetMoves([{from:goodCell(holder,key,g),to:null,amount:1,reason:'gear-material'}])}
  const marketFor=(w,n)=>w.equipment?.markets[n.loc];
  function buy(w,n,id,reserve=0){
    if(!manage(w,n)||!n.gear||!int(reserve))return false;
    const market=marketFor(w,n),item=market?.find(i=>i.id===id);
    // A piece made to order goes back to the one who ordered it free, never through a sale.
    if(!item||customOrders(w).some(o=>o.id===id&&o.by.id===n.id))return false;
    const cost=buyPrice(item);
    if(!settleTownCash(w,n.loc,n,'market',true,cost,reserve))return false;
    market.splice(market.indexOf(item),1);n.gear.items.push(item);customOrderSold(w,id);return true;
  }
  function sell(w,n,id){
    if(!manage(w,n))return false;
    const item=find(n,id),market=marketFor(w,n);
    if(!item||!market||market.filter(i=>i.type===item.type).length>=config.stockPerType)return false;
    const amount=sellPrice(item);
    if(!amount||!settleTownCash(w,n.loc,n,'market',false,amount))return false;
    detach(n,item);market.push(item);return true;
  }
  // Direct ownership transfer; validate all conditions before touching either actor.
  function transfer(w,seller,buyer,id,cost,reserve=0,escrow=null){
    if(seller===buyer||!manage(w,seller)||!manage(w,buyer)||seller.loc!==buyer.loc||!seller.gear||!buyer.gear||
       !int(cost,1)||!int(reserve)||!int(seller.gold+cost))return false;
    const item=find(seller,id);
    if(!item||!sellPrice(item)||find(buyer,id))return false;
    // Escrow is a specific live funded obligation, not permission to mint money.
    if(escrow!==null&&(!Array.isArray(w.personalQuests)||!w.personalQuests.includes(escrow)||
       escrow.kind!=='gear'||escrow.type!==item.type||escrow.issuer!==buyer.id||escrow.carrier!==seller.id||
       escrow.reward!==cost||escrow.escrow!==cost||!int(escrow.until,w.day)))return false;
    if(escrow===null&&buyer.gold-cost<reserve)return false;
    const payer=escrow===null?goldCell(buyer):goldCell(escrow,'escrow',cost);
    if(!settleAssetMoves([{from:payer,to:goldCell(seller),amount:cost}]))return false;
    detach(seller,item);buyer.gear.items.push(item);return true;
  }
  function repair(w,n,id,reserve=0){
    if(!manage(w,n)||!int(reserve))return false;
    const item=find(n,id);if(!item)return false;
    const cap=item.maxDurability-config.repairLoss,quote=repairQuote(w,n,item),{g,from}=quote;
    // A repair must restore useful durability; it cannot improve resale without cost.
    if(cap<=item.durability||!settleTownCash(w,n.loc,n,'background',true,quote.cost,reserve))return false;
    // The quote has just counted the piece, so using it cannot fail after payment.
    if(from==='own'){
      if(n===w.player)useMaterial(n,goodIds[g],g);
      else{useMaterial(n.cargo,g,g);cargoCostRemove(w,n,g,1);}
    }else if(from==='town')useMaterial(w.towns[n.loc].stock,g,g);
    item.maxDurability=cap;item.durability=cap;return quote;
  }
  // Call after a completed victory only. The battle settlement is responsible for
  // awarding at most once. No automatic equip or extra world RNG.
  function grant(w,n,type){
    if(!w.equipment||!active(w,n)||!n.gear)return null;
    const item=allocate(w.equipment,type);if(!item)return null;
    n.gear.items.push(item);return item;
  }
  // A new piece for an order; it stays with the order until collected or put up for sale.
  function make(w,type){return w.equipment?allocate(w.equipment,type):null}
  function restock(w){
    const e=w.equipment;
    if(!e||w.dead||w.day-e.restockDay<config.restockDays)return 0;
    let count=0;
    const lateTurn=Math.floor((w.day-CONFIG.start.day)/config.restockDays)%2===1;
    e.markets.forEach((market,i)=>{for(const type of keys){
      if(market.some(x=>x.type===type))continue;
      const g=materialOf(type),stock=w.towns[i].stock;
      if(g>=0&&!stock[g]&&lateTurn)continue;
      const item=allocate(e,type);if(!item)continue;
      if(g>=0&&stock[g])useMaterial(stock,g,g);
      market.push(item);count++;
    }});
    e.restockDay=w.day;return count;
  }
  // Optional additive v:2 state. Reject partial schemas and duplicate identities
  // across the player, active/dormant NPCs and every town.
  function valid(w){
    const all=people(w);
    if(!own(w,'equipment'))return all.every(n=>!own(n,'gear'));
    const e=w.equipment;
    if(!object(e)||!int(e.nextId,1)||!int(e.restockDay,1,w.day)||!Array.isArray(e.markets)||e.markets.length!==w.towns.length)return false;
    const ids=new Set();
    function itemOK(i){
      if(!object(i)||!int(i.id,1,e.nextId-1)||ids.has(i.id)||typeof i.type!=='string'||!own(types,i.type)||
        !int(i.maxDurability,config.repairLoss,config.maxDurability)||i.maxDurability%config.repairLoss!==0||
        !int(i.durability,0,i.maxDurability)||(i.durability===0&&i.maxDurability<=config.repairLoss)||
        (own(i,'lifeWearUnits')&&(types[i.type].slot!=='tool'||!int(i.lifeWearUnits,0,CONFIG.minuteLife.practiceUnits-1))))return false;
      ids.add(i.id);return true;
    }
    for(const n of all){
      const g=n.gear;
      if(!object(g)||!Array.isArray(g.items)||!object(g.slots)||Object.keys(g.slots).length!==slots.length||!g.items.every(itemOK))return false;
      for(const slot of slots){
        if(!own(g.slots,slot))return false;
        const id=g.slots[slot];
        if(id!==null&&!g.items.some(i=>i.id===id&&types[i.type].slot===slot))return false;
      }
    }
    // Pieces still kept for an order share the same numbering.
    if(Array.isArray(w.customOrders)&&!w.customOrders.every(o=>!object(o)||!own(o,'item')||itemOK(o.item)))return false;
    return e.markets.every(m=>Array.isArray(m)&&m.every(itemOK)&&keys.every(k=>m.filter(i=>i.type===k).length<=config.stockPerType));
  }
  return Object.freeze({types,config,initialize,initializeActor,equip,unequip,bonus,wear,buyPrice,sellPrice,repairPrice,repairQuote,buy,sell,transfer,repair,grant,make,restock,valid});
})();

/* Game integration: read-only previews do not materialize an old save.
   A successful equipment action or actual world/activity settlement does so once. */
function ensureEquipment(){return CONFIG.equipment.enabled&&Equipment.initialize(s)}
function gearBonus(n,action){return CONFIG.equipment.enabled?Equipment.bonus(n,action):0}
function gearWear(n,action){
  if(!CONFIG.equipment.enabled)return;
  const worn=Equipment.wear(s,n,action);
  if(worn&&(worn.retired||worn.durability===0)){
    const kind=worn.retired?'gear-retired':'gear-broken',gear={gear:worn.type,item:worn.id};
    log('journal.'+kind,{who:n,...gear},undefined,true);
    if(n===s.player&&s.battle&&CONFIG.journal.categorized)battleMessage('battle.'+kind,gear,true);
  }
}
function gearWorldView(){
  if(s.equipment)return s;
  const preview=JSON.parse(JSON.stringify(s));
  return Equipment.initialize(preview)?preview:s;
}
function gearActorView(n){
  if(n.gear)return n;
  const w=gearWorldView();
  return [w.player,...w.npcs,...(w.dormantVisitors||[])].find(p=>p.id===n.id)||n;
}
function bestOwned(n,type){
  return n.gear?.items.filter(i=>i.type===type).sort((a,b)=>b.durability-a.durability||b.maxDurability-a.maxDurability||a.id-b.id)||[];
}
function prepareNpcGear(n,action){
  if(!CONFIG.equipment.enabled||n===s.player||!n.gear)return;
  const type=Object.keys(Equipment.types).find(k=>Equipment.types[k].action===toolAction(action));
  const item=bestOwned(n,type)[0];
  if(item?.durability>0)Equipment.equip(s,n,item.id);
}
function npcEquipmentDecision(n){
  if(!CONFIG.equipment.enabled||!n.gear)return;
  const c=CONFIG.equipment,market=s.equipment.markets[n.loc];
  const wanted=personWantedGear(n);
  // After food and herbs: keep at least the cost of the next two rations not held.
  const reserve=minuteNpcEnabled()?personReserve(n,3):Math.max(0,c.npcReserveFood-personalFood(n))*price(n.loc,0);
  for(const type of wanted){
    const owned=bestOwned(n,type),item=owned[0];
    if(item){
      const repaired=item.durability<=c.npcRepairAt&&Equipment.repair(s,n,item.id,reserve);
      if(repaired){
        const own=repaired.from==='own';
        Equipment.equip(s,n,item.id);log(own?'journal.gear-repaired-material':'journal.gear-repaired',{who:n,gear:type,item:item.id,...(own?{good:goodIds[repaired.g]}:{})});return;
      }
      if(item.durability>0&&Equipment.equip(s,n,item.id))return;
      if(!CONFIG.personTrade.enabled||item.durability>0)continue;
    }
    const offer=market.filter(i=>i.type===type&&i.durability>0)
      .sort((a,b)=>b.durability-a.durability||Equipment.buyPrice(a)-Equipment.buyPrice(b)||a.id-b.id)[0];
    if(CONFIG.personTrade.enabled&&npcBuyPersonalGear(n,type,offer,reserve))return;
    if(offer&&Equipment.buy(s,n,offer.id,reserve)){
      Equipment.equip(s,n,offer.id);trainAbility(n,'trade');
      log('journal.gear-bought',{who:n,gear:type,item:offer.id});return;
    }
  }
  // Sell only duplicate spare gear (never a currently equipped item).
  for(const item of n.gear.items.slice()){
    if(Object.values(n.gear.slots).includes(item.id)||bestOwned(n,item.type).length<2)continue;
    if(CONFIG.personTrade.enabled&&npcSellPersonalGear(n,item))return;
    if(Equipment.sell(s,n,item.id)){
      trainAbility(n,'trade');log('journal.gear-sold',{who:n,gear:item.type,item:item.id});return;
    }
  }
}
function equipmentDrop(n){
  if(!CONFIG.equipment.enabled||!n.gear)return;
  // The existing completed encounter supplies a deterministic roll; no free refresh.
  const hash=(s.r^Math.imul(s.day>>>0,2654435761)^Math.imul(n.id>>>0,2246822519))>>>0;
  if(hash/4294967296>=CONFIG.equipment.dropChance)return;
  const type=(hash&1)?'armor':'sword',item=Equipment.grant(s,n,type);
  if(item)log('journal.gear-looted',{who:n,gear:type,item:item.id});
}
// action is 'sell' or 'deliver'.
function confirmEquippedTransfer(n,id,action){
  const g=gearActorView(n).gear;
  if(!g||!Object.values(g.slots).includes(id))return true;
  const item=g.items.find(i=>i.id===id);
  return !!item&&askConfirm(textOf('ui.confirm.'+action+'-worn',{gear:item.type,id:String(id),now:String(item.durability),max:String(item.maxDurability)}));
}
function playerGearAction(action,id,tab){
  if(!s||blocked()||!CONFIG.equipment.enabled||playerOutsideTown()&&['buy','sell','repair'].includes(action))return false;
  const view=tab===2||tab===3?capturePersonUI():null;
  const w=s.equipment?s:gearWorldView(),p=w.player;
  const item=action==='buy'?w.equipment?.markets[p.loc]?.find(i=>i.id===id):p.gear?.items.find(i=>i.id===(action==='unequip'?p.gear.slots[id]:id));
  let ok=false;
  if(action==='equip')ok=Equipment.equip(w,p,id);
  else if(action==='unequip')ok=Equipment.unequip(w,p,id);
  else if(action==='buy')ok=Equipment.buy(w,p,id);
  else if(action==='sell'){if(!confirmEquippedTransfer(p,id,'sell'))return false;ok=Equipment.sell(w,p,id)}
  else if(action==='repair')ok=Equipment.repair(w,p,id);
  if(!ok)return false;
  s=w;
  if(action==='buy'||action==='sell')trainAbility(s.player,'trade');
  if(ok.from==='own')log('journal.gear-repair-material-own',{gear:item.type,item:item.id,good:goodIds[ok.g]});
  else log('journal.gear-'+action+'-own',{gear:item.type,item:item.id});
  commit();
  if(tab===2||tab===3){openPerson(s.player.id);personTab(tab);restorePersonUI(view)}
  else if(['buy','sell','repair'].includes(action))document.getElementById('equipment-market')?.setAttribute?.('open','');
  return true;
}
