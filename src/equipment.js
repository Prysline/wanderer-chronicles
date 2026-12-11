// D third batch equipment core. Integrate with game activity and storage boundaries before enabling.
const Equipment = (function equipmentCore(){
  // Reversible prototype defaults, not final balance. No game RNG is consumed here.
  const types=Object.freeze({
    sword:Object.freeze({name:'短劍',slot:'weapon',action:'attack',bonus:2,price:32,wear:4}),
    armor:Object.freeze({name:'皮甲',slot:'armor',action:'defend',bonus:1,price:40,wear:4}),
    huntingKnife:Object.freeze({name:'獵刀',slot:'tool',action:'food',bonus:1,price:20,wear:8}),
    herbKnife:Object.freeze({name:'採藥刀',slot:'tool',action:'herb',bonus:1,price:24,wear:8}),
    workTool:Object.freeze({name:'勞作工具',slot:'tool',action:'work',bonus:2,price:20,wear:8})
  });
  const config=Object.freeze({maxDurability:100,repairLoss:10,stockPerType:2,restockDays:4});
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
    return n===w.player||n.role==='傭兵'?'sword':n.role==='獵人'?'herbKnife':null;
  }
  function seedActor(w,e,n){
    const gear=empty(),type=initialType(w,n);
    if(type){
      const item=allocate(e,type);
      if(!item)return null;
      gear.items.push(item);gear.slots[types[type].slot]=item.id;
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
      if(item&&item.durability>0&&types[item.type].action===action)return item;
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
    return {id:item.id,durability:item.durability,retired};
  }
  function buyPrice(item){return Math.max(1,Math.ceil(types[item.type].price*(config.maxDurability+item.durability)/(2*config.maxDurability)))}
  function sellPrice(item){return Math.floor(types[item.type].price*item.durability/(2*config.maxDurability))}
  function repairPrice(item){return Math.ceil(types[item.type].price/2)}
  const marketFor=(w,n)=>w.equipment?.markets[n.loc];
  function buy(w,n,id,reserve=0){
    if(!manage(w,n)||!n.gear||!int(reserve))return false;
    const market=marketFor(w,n),item=market?.find(i=>i.id===id);
    if(!item)return false;
    const cost=buyPrice(item);
    if(n.gold<cost||n.gold-cost<reserve)return false;
    n.gold-=cost;market.splice(market.indexOf(item),1);n.gear.items.push(item);return true;
  }
  function sell(w,n,id){
    if(!manage(w,n))return false;
    const item=find(n,id),market=marketFor(w,n);
    if(!item||!market||market.filter(i=>i.type===item.type).length>=config.stockPerType)return false;
    const amount=sellPrice(item);
    if(!amount||!int(n.gold+amount))return false;
    detach(n,item);market.push(item);n.gold+=amount;return true;
  }
  function repair(w,n,id,reserve=0){
    if(!manage(w,n)||!int(reserve))return false;
    const item=find(n,id);if(!item)return false;
    const cap=item.maxDurability-config.repairLoss,cost=repairPrice(item);
    // A repair must restore useful durability; it cannot improve resale without cost.
    if(cap<=item.durability||n.gold<cost||n.gold-cost<reserve)return false;
    n.gold-=cost;item.maxDurability=cap;item.durability=cap;return true;
  }
  // Call after a completed victory only. The battle settlement is responsible for
  // awarding at most once. No automatic equip or extra world RNG.
  function grant(w,n,type){
    if(!w.equipment||!active(w,n)||!n.gear)return null;
    const item=allocate(w.equipment,type);if(!item)return null;
    n.gear.items.push(item);return item;
  }
  function restock(w){
    const e=w.equipment;
    if(!e||w.dead||w.day-e.restockDay<config.restockDays)return 0;
    let count=0;
    for(const market of e.markets)for(const type of keys){
      if(market.some(i=>i.type===type))continue;
      const item=allocate(e,type);if(item){market.push(item);count++}
    }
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
      if(!object(i)||!int(i.id,1,e.nextId-1)||ids.has(i.id)||!own(types,i.type)||
        !int(i.maxDurability,config.repairLoss,config.maxDurability)||i.maxDurability%config.repairLoss!==0||
        !int(i.durability,0,i.maxDurability)||(i.durability===0&&i.maxDurability<=config.repairLoss))return false;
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
    return e.markets.every(m=>Array.isArray(m)&&m.every(itemOK)&&keys.every(k=>m.filter(i=>i.type===k).length<=config.stockPerType));
  }
  return Object.freeze({types,config,initialize,initializeActor,equip,unequip,bonus,wear,buyPrice,sellPrice,repairPrice,buy,sell,repair,grant,restock,valid});
})();
