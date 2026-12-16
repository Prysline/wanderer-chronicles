// Shared integer asset settlement. Callers own eligibility, quotes and non-asset side effects.
// No world state, price, account initialization, time or RNG changes here.
function assetCell(holder,key,unit,capacity=Number.MAX_SAFE_INTEGER,missingZero=false){
  return {holder,key:String(key),unit,capacity,missingZero};
}
function goldCell(holder,key='gold',capacity=Number.MAX_SAFE_INTEGER){
  return assetCell(holder,key,'gold',capacity);
}
function goodCell(holder,key,g,capacity=Number.MAX_SAFE_INTEGER,missingZero=false){
  return assetCell(holder,key,g===0?'food':g===1?'herb':null,capacity,missingZero);
}
// Validate all gross outgoing quantities and final capacities before any write.
// Incoming funds in this transaction cannot finance another outgoing leg.
// The only permitted non-transfer here is the existing immediate herb use.
function settleAssetMoves(moves){
  if(!Array.isArray(moves)||!moves.length)return false;
  const integer=v=>Number.isSafeInteger(v)&&v>=0,holders=new Map(),rows=[];
  function row(c){
    if(!c||!c.holder||typeof c.holder!=='object'||typeof c.key!=='string'||
      !['gold','food','herb'].includes(c.unit)||!integer(c.capacity)||typeof c.missingZero!=='boolean')return null;
    let cells=holders.get(c.holder);
    if(!cells){cells=new Map();holders.set(c.holder,cells);}
    const previous=cells.get(c.key);
    if(previous)return previous.unit===c.unit&&previous.capacity===c.capacity&&previous.missingZero===c.missingZero?previous:null;
    const d=Object.getOwnPropertyDescriptor(c.holder,c.key);
    if(d?(!Object.hasOwn(d,'value')||!d.writable):(!c.missingZero||c.key in c.holder||!Object.isExtensible(c.holder)))return null;
    const start=d?d.value:0;
    if(!integer(start)||start>c.capacity)return null;
    const next={...c,start,incoming:0,outgoing:0};cells.set(c.key,next);rows.push(next);return next;
  }
  for(const m of moves){
    if(!m||!integer(m.amount)||m.amount===0)return false;
    const from=row(m.from);if(!from)return false;
    if(m.to===null){
      if(m.reason!=='herb-use'||from.unit!=='herb')return false;
    }else{
      const to=row(m.to);
      if(!to||to===from||from.unit!==to.unit||m.reason!==undefined)return false;
      to.incoming+=m.amount;if(!integer(to.incoming))return false;
    }
    from.outgoing+=m.amount;if(!integer(from.outgoing))return false;
  }
  for(const x of rows){
    if(x.outgoing>x.start||x.incoming>x.capacity-(x.start-x.outgoing))return false;
  }
  for(const x of rows)x.holder[x.key]=x.start-x.outgoing+x.incoming;
  return true;
}

// Shared v6 reputation. Older experimental v6 NPC records without rep
// start at the same default; v5 actors and save format are not migrated.
function actorReputation(actor){return actor?.rep??CONFIG.start.rep;}
function changeQuestReputation(world,actor,delta){
  if(!actor||!Number.isSafeInteger(delta)||!Number.isSafeInteger(actorReputation(actor))||
     (actor!==world.player&&(world.v!==6||!world.npcs.includes(actor))))return false;
  const max=BigInt(Number.MAX_SAFE_INTEGER),next=BigInt(actorReputation(actor))+BigInt(delta);
  actor.rep=Number(next>max?max:next< -max?-max:next);
  return true;
}
// These policy helpers do not create cargo, escrow, or accept a quest.
// The future custody ledger must supply total outstanding contract value,
// including promised but not yet collected goods, not an individual order.
function freightCreditLimit(actor){
  const rep=actorReputation(actor),c=CONFIG.freightTrust;
  if(!actor||!Number.isSafeInteger(rep)||rep<0)return 0;
  const limit=BigInt(c.baseValue)+BigInt(rep)*BigInt(c.valuePerRep);
  return Number(limit>BigInt(Number.MAX_SAFE_INTEGER)?BigInt(Number.MAX_SAFE_INTEGER):limit);
}
function freightCreditAvailable(actor,outstandingValue=0){
  if(!Number.isSafeInteger(outstandingValue)||outstandingValue<0)return 0;
  return Math.max(0,freightCreditLimit(actor)-outstandingValue);
}
function freightCanEntrust(actor,value,outstandingValue=0){
  return Number.isSafeInteger(value)&&value>0&&value<=freightCreditAvailable(actor,outstandingValue);
}
function freightTheftRepLoss(unreturnedValue){
  if(!Number.isSafeInteger(unreturnedValue)||unreturnedValue<0)return null;
  if(unreturnedValue===0)return 0;
  const c=CONFIG.freightTrust;
  return Math.max(c.minimumTheftLoss,Number((BigInt(unreturnedValue)+BigInt(c.theftValueStep)-1n)/BigInt(c.theftValueStep)));
}

// v6 acquisition-cost metadata; actual cargo remains the sole physical stock.
// Known lots leave FIFO, then unknown-origin units. Unknown is not free.
function cargoCostAdd(w,n,g,qty,price){
  if(w.v!==6||!n.cargo||!Number.isSafeInteger(price)||price<1)return;
  const a=(n.cargoCosts??=[[],[]])[g],last=a[a.length-1];
  if(last?.price===price)last.qty+=qty;else a.push({qty,price});
}
function cargoCostRemove(w,n,g,qty){
  if(w.v!==6||!n.cargoCosts)return {known:0,basis:'0'};
  const a=n.cargoCosts[g];let known=0,basis=0n;
  while(qty&&a.length){const lot=a[0],take=Math.min(qty,lot.qty);qty-=take;lot.qty-=take;known+=take;basis+=BigInt(take)*BigInt(lot.price);if(!lot.qty)a.shift();}
  if(n.cargoCosts.every(x=>!x.length))delete n.cargoCosts;
  return {known,basis:String(basis)};
}
function validCargoCosts(w,n){
  if(!Object.hasOwn(n,'cargoCosts'))return true;
  const a=n.cargoCosts;
  return w.v===6&&Array.isArray(a)&&a.length===2&&a.some(x=>Array.isArray(x)&&x.length)&&a.every((lots,g)=>
    Array.isArray(lots)&&lots.every((x,i)=>x&&Object.keys(x).length===2&&Number.isSafeInteger(x.qty)&&x.qty>0&&Number.isSafeInteger(x.price)&&x.price>0&&(!i||lots[i-1].price!==x.price))&&
    lots.reduce((sum,x)=>sum+BigInt(x.qty),0n)<=BigInt(n.cargo[g]));
}

// Five distinct market/background wallets. No default funding, implicit creation,
// migration or global state lookup. Caller supplies the opening balances explicitly.
function validTownAccounts(accounts){
  return Array.isArray(accounts)&&accounts.length===towns.length&&
    new Set(accounts).size===accounts.length&&Array.from(accounts).every(a=>a&&typeof a==='object'&&!Array.isArray(a)&&
      Object.keys(a).length===2&&['marketGold','backgroundGold'].every(k=>{
        const d=Object.getOwnPropertyDescriptor(a,k);return !!d&&Object.hasOwn(d,'value')&&d.writable&&Number.isSafeInteger(d.value)&&d.value>=0;
      }));
}
function createTownAccounts(opening){
  if(!validTownAccounts(opening))return null;
  return opening.map(a=>({marketGold:a.marketGold,backgroundGold:a.backgroundGold}));
}
function townGoldCell(accounts,i,kind){
  if(!validTownAccounts(accounts)||!Number.isSafeInteger(i)||i<0||i>=accounts.length||
    !['market','background'].includes(kind))return null;
  return goldCell(accounts[i],kind+'Gold');
}
// The caller determines physical eligibility, price, demand and quantity.
// This exact-quantity primitive neither chooses a partial fill nor creates stock,
// credit or funds. The currently live game does not yet call it.
function settleTownGoodTrade(world,accounts,i,actor,g,holding,buy,qty,unitPrice,capacity,reserve=0){
  const integer=v=>Number.isSafeInteger(v)&&v>=0;
  const t=world?.towns?.[i],wallet=townGoldCell(accounts,i,'market');
  if(!t||!wallet||!actor||!(actor===world.player||world.npcs?.includes(actor))||
    ![0,1].includes(g)||!holding||holding.unit!==(g===0?'food':'herb')||
    !(holding.holder===actor&&holding.key===(g===0?'food':'herb')&&(actor===world.player||g===0)||
      actor!==world.player&&Array.isArray(actor.cargo)&&holding.holder===actor.cargo&&holding.key===String(g))||
    typeof buy!=='boolean'||!integer(qty)||!qty||!integer(unitPrice)||!unitPrice||
    !integer(capacity)||!integer(reserve)||!integer(qty*unitPrice))return false;
  if(world.v===6&&holding.holder===actor.cargo&&npcPublicDelivery(world,actor.id))return false;
  const amount=qty*unitPrice,person=goldCell(actor),stock=goodCell(t.stock,g,g,reservedMarketCapacity(world,i,g,capacity));
  if(buy&&(!integer(actor.gold)||actor.gold-amount<reserve))return false;
  const ok=settleAssetMoves(buy?
    [{from:person,to:wallet,amount},{from:stock,to:holding,amount:qty}]:
    [{from:wallet,to:person,amount},{from:holding,to:stock,amount:qty}]);
  if(ok&&holding.holder===actor.cargo){if(buy)cargoCostAdd(world,actor,g,qty,unitPrice);else cargoCostRemove(world,actor,g,qty);}
  return ok;
}

// v:6 persistence contract. Opening distribution is explicit and only attaches
// to a new v:6 world. Never initialize a loaded journey or repair a broken ledger.
// Current v:5 game does not invoke this until all money routes are integrated.
function economyGoldTotal(world,accounts){
  if(!world||!validTownAccounts(accounts)||!world.player||!Array.isArray(world.npcs)||
     !Array.isArray(world.quests)||Object.hasOwn(world,'dormantVisitors')&&!Array.isArray(world.dormantVisitors)||
     Object.hasOwn(world,'personalQuests')&&!Array.isArray(world.personalQuests))return null;
  const actors=[world.player,...world.npcs,...(world.dormantVisitors??[])],ids=new Set();
  const integer=v=>Number.isSafeInteger(v)&&v>=0;
  let total=0n;
  for(const a of actors){
    if(!a||!integer(a.id)||!a.id||ids.has(a.id)||!integer(a.gold))return null;
    ids.add(a.id);total+=BigInt(a.gold);
  }
  for(const a of accounts)total+=BigInt(a.marketGold)+BigInt(a.backgroundGold);
  for(const q of world.personalQuests??[]){
    if(!q||!integer(q.escrow))return null;
    total+=BigInt(q.escrow);
  }
  for(const q of world.quests){
    if(!q)return null;
    if(Object.hasOwn(q,'escrow')){
      if(!integer(q.escrow))return null;
      total+=BigInt(q.escrow);
    }
  }
  if(!validWorkReservations(world)||!validTownDeliveryCapacity(world))return null;
  for(const q of workReservations(world))total+=BigInt(q.escrow);
  return total;
}
// Decimal-string cumulative counts avoid unsafe aggregate integer arithmetic
// while individual purses remain safe integer G. Canonical unsigned encoding.
function validEconomyMoneyLedger(ledger){
  const keys=['opening','visitorIn','visitorOut','lootIn'];
  return !!ledger&&typeof ledger==='object'&&!Array.isArray(ledger)&&Object.keys(ledger).length===keys.length&&
    keys.every(k=>Object.hasOwn(ledger,k)&&typeof ledger[k]==='string'&&/^(0|[1-9][0-9]*)$/.test(ledger[k]));
}
function validEconomyState(world,economy=world?.economy){
  if(!world||world.v!==6||!economy||typeof economy!=='object'||Array.isArray(economy)||
     Object.keys(economy).length!==2||!Object.hasOwn(economy,'accounts')||
     !Object.hasOwn(economy,'ledger')||!validEconomyMoneyLedger(economy.ledger))return false;
  const total=economyGoldTotal(world,economy.accounts),l=economy.ledger;
  if(total===null)return false;
  return total===BigInt(l.opening)+BigInt(l.visitorIn)+BigInt(l.lootIn)-BigInt(l.visitorOut);
}
function initializeNewEconomy(world,opening){
  if(!world||world.v!==6||Object.hasOwn(world,'economy')||
    world.worldMinute!==minuteAt(CONFIG.start.day,8)||world.day!==CONFIG.start.day||
    world.nextCharacterId!==names.length+2||world.npcs?.length!==names.length||
    world.dormantVisitors?.length||world.personalQuests?.length||Object.hasOwn(world,'workReservations'))return false;
  const accounts=createTownAccounts(opening),total=economyGoldTotal(world,accounts);
  if(total===null)return false;
  const economy={accounts,ledger:{opening:String(total),visitorIn:'0',visitorOut:'0',lootIn:'0'}};
  if(!validEconomyState(world,economy))return false;
  world.economy=economy;for(const n of world.npcs)n.rep=CONFIG.start.rep;return true;
}

// Regional trial values derived from existing targets/capacities and relative scale.
// No production/consumption or price change is implied by this data alone.
function regionalScale(i,n){return Math.max(1,Math.ceil(n*CONFIG.regionalEconomy.size[i]/100));}
function marketTarget(i,g,world=s){const base=minuteNpcEnabled()&&g===0?lifeConfig.foodTarget:CONFIG.market.stockTarget;return world?.v===6?regionalScale(i,base):base;}
function regionalServiceJobs(i,world=s){return world?.v===6?Math.max(1,Math.round(lifeConfig.serviceJobs*CONFIG.regionalEconomy.size[i]/100)):lifeConfig.serviceJobs;}
function regionalEconomyProfiles(){
  const c=CONFIG.regionalEconomy,weight=c.size.reduce((a,b)=>a+b,0);
  return towns.map((t,i)=>{
    const size=c.size[i],scale=n=>Math.max(1,Math.ceil(n*size/100));
    const target=[scale(CONFIG.minuteLife.foodTarget),scale(CONFIG.market.stockTarget)];
    const capacity=[scale(CONFIG.minuteLife.foodCap),scale(CONFIG.market.stockCap)];
    const stockValue=target[0]*t.food+target[1]*t.herb;
    return {size,target,capacity,opening:{
      marketGold:stockValue+c.liquidityDays*Math.ceil(c.worldFoodSpending*size/weight),
      backgroundGold:c.liquidityDays*Math.ceil(c.worldWorkIncome*size/weight)
    }};
  });
}
function fundedEconomy(world){return world?.v===6&&!!world.economy;}
// v:5 is deliberately preserved for existing builds and original regression.
function townCashAvailable(world,i,actor,kind,pay,amount,reserve=0){
  if(!Number.isSafeInteger(amount)||amount<0||!Number.isSafeInteger(reserve)||reserve<0||
     !Number.isSafeInteger(actor?.gold)||actor.gold<0)return false;
  if(pay&&actor.gold-amount<reserve||!pay&&!Number.isSafeInteger(actor.gold+amount))return false;
  if(world?.v===6&&!world.economy)return false;
  if(!fundedEconomy(world))return true;
  const cell=townGoldCell(world.economy.accounts,i,kind);if(!cell)return false;
  const balance=cell.holder[cell.key];
  return pay?Number.isSafeInteger(balance+amount):balance>=amount;
}
function settleTownCash(world,i,actor,kind,pay,amount,reserve=0){
  if(!townCashAvailable(world,i,actor,kind,pay,amount,reserve))return false;
  if(!amount)return true;
  if(!fundedEconomy(world)){actor.gold+=pay?-amount:amount;return true;}
  const wallet=townGoldCell(world.economy.accounts,i,kind),person=goldCell(actor);
  return settleAssetMoves([{from:pay?person:wallet,to:pay?wallet:person,amount}]);
}
function townMarketGood(world,actor,g,source,buy,qty,unitPrice,capacity,reserve=0){
  if(world.v===6&&source==='cargo'&&npcPublicDelivery(world,actor.id))return false;
  const i=actor.loc,stock=world.towns[i].stock,amount=qty*unitPrice;
  const holder=source==='cargo'?actor.cargo:actor,key=source==='cargo'?g:g===0?'food':'herb';
  if(!Number.isSafeInteger(qty)||qty<1||!Number.isSafeInteger(unitPrice)||unitPrice<1||
    !Number.isSafeInteger(amount)||!townCashAvailable(world,i,actor,'market',buy,amount,reserve))return false;
  const count=holder[key]??0;
  if(!Number.isSafeInteger(count)||count<0||
    (buy?(stock[g]<qty||!Number.isSafeInteger(count+qty)):(count<qty||stock[g]+qty>capacity)))return false;
  if(fundedEconomy(world))return settleTownGoodTrade(world,world.economy.accounts,i,actor,g,
    goodCell(holder,key,g,Number.MAX_SAFE_INTEGER,source!=='cargo'&&g===0),buy,qty,unitPrice,capacity,reserve);
  // Preserve legacy field order, amounts and behaviour for v:5 fixtures.
  if(buy){actor.gold-=amount;stock[g]-=qty;holder[key]=count+qty;}
  else{actor.gold+=amount;stock[g]+=qty;holder[key]=count-qty;}
  return true;
}
function townMarketHerbUse(world,actor,price,reserve=0,capacity=CONFIG.market.stockCap){
  const i=actor.loc,stock=world.towns[i].stock;
  if(!stock[1]||!Number.isSafeInteger(price)||price<1||!townCashAvailable(world,i,actor,'market',true,price,reserve))return false;
  if(!fundedEconomy(world)){actor.gold-=price;stock[1]--;return true;}
  return settleAssetMoves([{from:goldCell(actor),to:townGoldCell(world.economy.accounts,i,'market'),amount:price},
    {from:goodCell(stock,1,1,capacity),to:null,amount:1,reason:'herb-use'}]);
}

// External events update an explicit cumulative counter, never an inferred
// residual. Retained dormant characters remain in the tracked asset boundary.
function recordEconomyBoundary(world,kind,amount){
  if(world?.v!==6)return;
  if(!world.economy||!['visitorIn','visitorOut','lootIn'].includes(kind)||!Number.isSafeInteger(amount)||amount<0||
    !validEconomyMoneyLedger(world.economy.ledger))throw Error('invalid economy boundary event');
  const l=world.economy.ledger;l[kind]=String(BigInt(l[kind])+BigInt(amount));
}
function grantBattleLoot(world,actor,amount){
  if(world?.v===6&&(!world.economy||!Number.isSafeInteger(amount)||amount<0||!Number.isSafeInteger(actor.gold+amount)))throw Error('invalid loot award');
  recordEconomyBoundary(world,'lootIn',amount);actor.gold+=amount;
}

// Background residents buy actual available goods and pay the market; the
// market then buys only newly produced units it has room and money for.
// No stock is produced off-ledger and then discarded. Fixed base quotes are
// provisional, pending the regional demand/price batch.
function settleBackgroundGood(world,i,g,requested,production,capacity,target=capacity,wholesalePrice=null){
  const integer=x=>Number.isSafeInteger(x)&&x>=0;
  if(!fundedEconomy(world)||![0,1].includes(g)||![requested,production,capacity,target].every(integer)||target>capacity||wholesalePrice!==null&&(!integer(wholesalePrice)||!wholesalePrice))return null;
  const market=townGoldCell(world.economy.accounts,i,'market'),background=townGoldCell(world.economy.accounts,i,'background');
  const stock=world.towns[i]?.stock;
  if(!market||!background||!stock||!integer(stock[g])||stock[g]>capacity)return null;
  const base=g===0?towns[i].food:towns[i].herb,buy=base,sell=wholesalePrice??Math.max(1,base-CONFIG.market.spread);
  const affordable=(from,to,price)=>Math.min(Math.floor(from.holder[from.key]/price),Math.floor((Number.MAX_SAFE_INTEGER-to.holder[to.key])/price));
  const consumed=Math.min(requested,stock[g],affordable(background,market,buy));
  if(consumed){
    if(!settleAssetMoves([{from:background,to:market,amount:consumed*buy}]))throw Error('background consumption cash');
    stock[g]-=consumed;
  }
  const produced=Math.min(production,Math.max(0,reservedMarketCapacity(world,i,g,target)-stock[g]),affordable(market,background,sell));
  if(produced){
    if(!settleAssetMoves([{from:market,to:background,amount:produced*sell}]))throw Error('background production cash');
    stock[g]+=produced;
  }
  return {requested,consumed,production,produced,consumptionGold:consumed*buy,productionGold:produced*sell};
}
// Preserve relative industry strengths; scale abstract flow by town size.
function settleRegionalBackground(world,i,g,requested,production){
  const size=CONFIG.regionalEconomy.size[i],scaled=n=>Math.round(n*size/100);
  // Provisional wholesale candidate: no retail markup inside the background
  // exchange, and one day's productive capacity of replenishment buffer.
  // The actual volume is still bounded by stock, need and both cash accounts.
  const cap=marketCap(g,i,world),supply=scaled(production),base=g===0?towns[i].food:towns[i].herb;
  return settleBackgroundGood(world,i,g,scaled(requested),supply,cap,Math.min(cap,marketTarget(i,g,world)+supply),base);
}
// Funded v6 work reservation kernel. Admission ordering and activity lifecycle
// are callers' responsibilities. One contract reserves one base result.
// Tool premium is separately earned; unused premium returns to its payer.
function workReservations(world=s){return world.workReservations??[];}
function reservedWorkCount(world,i,type){return world.v===6?workReservations(world).filter(q=>q.loc===i&&q.type===type).length:0;}
// Funded public deliveries reserve receiving space, not physical stock.
function reservedTownDelivery(world,i,g,except=null){
  if(world.v!==6)return 0;
  return (world.quests??[]).filter(q=>q!==except&&q?.type==='delivery'&&q.status==='active'&&q.reward>0&&q.escrow===q.reward&&q.to===i&&q.g===g).reduce((sum,q)=>sum+q.qty,0);
}
function reservedMarketCapacity(world,i,g,capacity,except=null){
  return capacity-(g===0?reservedWorkCount(world,i,'production'):0)-reservedTownDelivery(world,i,g,except);
}
function validTownDeliveryCapacity(world){
  if(world.v!==6)return true;
  return world.towns.every((t,i)=>[0,1].every(g=>t.stock[g]<=reservedMarketCapacity(world,i,g,marketCap(g,i,world))));
}
function workServiceUsed(world,i){const q=world.towns[i].serviceWork;return q?.day===world.day?q.used:0;}
function workReservationFor(world,actor){return workReservations(world).find(q=>q.actor===actor.id);}
function validWorkReservations(world){
  if(!Object.hasOwn(world,'workReservations'))return true;
  const list=world.workReservations,integer=x=>Number.isSafeInteger(x)&&x>=0;
  if(world.v!==6||!Array.isArray(list)||!list.length||!world.player||!Array.isArray(world.npcs)||!Array.isArray(world.towns))return false;
  const ids=new Set(),actors=[world.player,...world.npcs];
  for(const q of list){
    if(!q||Object.keys(q).length!==8||!['actor','loc','type','wage','bonus','bonusPaid','escrow','created'].every(k=>Object.hasOwn(q,k))||
       !integer(q.actor)||ids.has(q.actor)||!integer(q.loc)||q.loc>=towns.length||!['production','service'].includes(q.type)||
       !integer(q.wage)||!q.wage||!integer(q.bonus)||!Number.isSafeInteger(q.wage+q.bonus)||
       typeof q.bonusPaid!=='boolean'||q.bonusPaid&&!q.bonus||
       q.escrow!==q.wage+(q.bonusPaid?0:q.bonus)||!integer(q.created)||q.created>world.worldMinute)return false;
    const a=actors.find(n=>n.id===q.actor);
    if(!a||a.loc!==q.loc||!workTownPosition(world,a))return false;
    ids.add(q.actor);
  }
  return world.towns.every((t,i)=>t.stock[0]+reservedWorkCount(world,i,'production')+reservedTownDelivery(world,i,0)<=marketCap(0,i,world)&&
    workServiceUsed(world,i)+reservedWorkCount(world,i,'service')<=regionalServiceJobs(i,world));
}
// Do not invoke travel geometry on untrusted save input.
function workTownPosition(world,actor){
  return actor===world.player?!world.playerLocal&&!world.playerRoad&&world.playerActivity?.kind!=='travel':
    !actor.npcLocal&&actor.npcActivity?.kind!=='travel'&&!actor.npcActivity?.roadStop;
}
function validWorkActivityLinks(world){
  if(world.v!==6)return !Object.hasOwn(world,'workReservations')&&!Object.hasOwn(world,'workDeniedAt');
  if(Object.hasOwn(world,'workDeniedAt')&&(world.workDeniedAt!==world.worldMinute||world.playerActivity?.kind==='work'))return false;
  if(world.dead&&workReservations(world).length)return false;
  for(const actor of [world.player,...world.npcs]){
    const pc=actor===world.player,a=pc?world.playerActivity:actor.npcActivity,
      progress=pc?actor.lifeProgress:actor.npcProgress,q=workReservationFor(world,actor);
    if((a?.kind==='work')!==!!q)return false;
    if(q&&(!progress||progress.loc!==actor.loc||q.created<a.startMinute||!pc&&q.created!==a.startMinute||q.created>world.worldMinute))return false;
    if(!q&&progress?.work!==0)return false;
  }
  return true;
}
function workReservationActor(world,actor){
  return fundedEconomy(world)&&actor&&(actor===world.player||world.npcs.includes(actor))&&validWorkReservations(world);
}
function reserveTownWork(world,actor,wage,bonus=0){
  if(!workReservationActor(world,actor)||!CONFIG.life.enabled||world.dead||!workTownPosition(world,actor)||
     workReservationFor(world,actor)||!Number.isSafeInteger(wage)||wage<=0||!Number.isSafeInteger(bonus)||bonus<0||
     !Number.isSafeInteger(wage+bonus)||!Number.isSafeInteger(actor.gold+wage+bonus))return null;
  const i=actor.loc,total=wage+bonus,t=world.towns[i];
  const production=t.stock[0]+reservedWorkCount(world,i,'production')+reservedTownDelivery(world,i,0)<Math.min(marketTarget(i,0,world),marketCap(0,i,world));
  const service=minuteNpcEnabled()&&workServiceUsed(world,i)+reservedWorkCount(world,i,'service')<regionalServiceJobs(i,world);
  const type=production&&townCashAvailable(world,i,actor,'market',false,total)?'production':
    service&&townCashAvailable(world,i,actor,'background',false,total)?'service':null;
  if(!type)return null;
  const q={actor:actor.id,loc:i,type,wage,bonus,bonusPaid:false,escrow:0,created:world.worldMinute};
  if(!settleAssetMoves([{from:townGoldCell(world.economy.accounts,i,type==='production'?'market':'background'),
    to:goldCell(q,'escrow',total),amount:total}]))return null;
  (world.workReservations??=[]).push(q);return q;
}
function removeWorkReservation(world,q){
  world.workReservations=workReservations(world).filter(x=>x!==q);
  if(!world.workReservations.length)delete world.workReservations;
}
function settleReservedWorkBonus(world,actor){
  if(!workReservationActor(world,actor))return false;
  const q=workReservationFor(world,actor);
  if(!q||!q.bonus||q.bonusPaid)return false;
  if(!settleAssetMoves([{from:goldCell(q,'escrow',q.wage+q.bonus),to:goldCell(actor),amount:q.bonus}]))return false;
  q.bonusPaid=true;return true;
}
function finishReservedTownWork(world,actor){
  if(!workReservationActor(world,actor))return null;
  const q=workReservationFor(world,actor);if(!q)return null;
  const t=world.towns[q.loc],escrow=goldCell(q,'escrow',q.wage+q.bonus);
  const moves=[{from:escrow,to:goldCell(actor),amount:q.wage}];
  if(q.escrow>q.wage)moves.push({from:escrow,to:townGoldCell(world.economy.accounts,q.loc,q.type==='production'?'market':'background'),amount:q.escrow-q.wage});
  if(!settleAssetMoves(moves))return null;
  if(q.type==='production')t.stock[0]++;
  else t.serviceWork={day:world.day,used:workServiceUsed(world,q.loc)+1};
  removeWorkReservation(world,q);return q.type;
}
// Provisional integer-G cancellation: earned effective work is paid in
// proportion to the locked base wage, rounded down. No complete output/slot
// is consumed on interruption; any already-earned tool premium stays paid.
function cancelReservedTownWork(world,actor,units){
  if(!workReservationActor(world,actor)||!Number.isSafeInteger(units)||units<0||units>=lifeConfig.duration.work*100)return null;
  const q=workReservationFor(world,actor);if(!q)return null;
  const paid=Number(BigInt(q.wage)*BigInt(units)/BigInt(lifeConfig.duration.work*100)),
    refund=q.escrow-paid,escrow=goldCell(q,'escrow',q.wage+q.bonus),moves=[];
  if(paid)moves.push({from:escrow,to:goldCell(actor),amount:paid});
  if(refund)moves.push({from:escrow,to:townGoldCell(world.economy.accounts,q.loc,q.type==='production'?'market':'background'),amount:refund});
  if(!moves.length||!settleAssetMoves(moves))return null;
  removeWorkReservation(world,q);return {paid,refund};
}
// Only a same-node, not-yet-started admission may be rolled back here.
// Interrupted or partly performed contracts need their own explicit policy.
function releaseUnstartedTownWork(world,actor){
  if(!workReservationActor(world,actor))return false;
  const q=workReservationFor(world,actor);
  if(!q||q.created!==world.worldMinute||q.bonusPaid)return false;
  if(!settleAssetMoves([{from:goldCell(q,'escrow',q.wage+q.bonus),to:townGoldCell(world.economy.accounts,q.loc,q.type==='production'?'market':'background'),amount:q.escrow}]))return false;
  removeWorkReservation(world,q);return true;
}

// Existing result thresholds, now funded. Production output and service slot
// are committed only after the wage is payable. No partial wage or free output.
function townWorkPaymentKind(i,actor,wage){
  if(productionWorkSlots(i)>0&&townCashAvailable(s,i,actor,'market',false,wage))return 'production';
  if(serviceWorkSlots(i)>0&&townCashAvailable(s,i,actor,'background',false,wage))return 'service';
  return null;
}
function settleFundedTownWork(i,actor,wage){
  if(s.v!==6){
    const type=Number.isSafeInteger(actor.gold+wage)?consumeTownWorkSlot(i):null;
    if(type)actor.gold+=wage;return type;
  }
  if(!CONFIG.life.enabled)return null;
  const type=townWorkPaymentKind(i,actor,wage);if(!type)return null;
  if(!settleTownCash(s,i,actor,type==='production'?'market':'background',false,wage))return null;
  if(type==='production')s.towns[i].stock[0]++;
  else s.towns[i].serviceWork={day:s.day,used:workServiceUsed(s,i)+1};
  return type;
}
function settleWorkToolBonus(i,actor,bonus,type=null){
  if(s.v!==6)return settleTownCash(s,i,actor,'market',false,bonus);
  const chosen=type??townWorkPaymentKind(i,actor,bonus);
  return !!chosen&&settleTownCash(s,i,actor,chosen==='production'?'market':'background',false,bonus);
}

// Public contract funding is reserved at acceptance from the issuing town's
// background budget. Existing offers remain provisional until accepted.
// Demand-based offer generation and regional capacity are separate work.
// Public procurement uses town stock deficits, not the sum of individual
// food reserve targets. Open orders are provisional; accepted deliveries
// and paid production cover forecast demand but never increase real stock.
function publicDeliveryDemand(i,g,except=null){
  const stock=s.towns[i].stock[g],target=marketTarget(i,g),work=g===0?reservedWorkCount(s,i,'production'):0,
    accepted=reservedTownDelivery(s,i,g,except),open=s.quests.filter(q=>q!==except&&q.type==='delivery'&&q.status==='open'&&q.until>=s.day&&q.to===i&&q.g===g).reduce((sum,q)=>sum+q.qty,0);
  return {stock,target,work,accepted,open,missing:Math.max(0,target-stock),uncommitted:Math.max(0,target-stock-work-accepted)};
}
function publicDeliverySource(i,g){
  // Do not advertise exporting rations already needed by the source town.
  return Math.max(0,s.towns[i].stock[g]-marketTarget(i,g));
}
function publicDeliveryQuote(from,to,g,qty){
  const stock=s.towns[from].stock[g],extra=roadDistance(from,to)-1;
  let purchase=0;for(let k=0;k<qty;k++)purchase+=price(from,g,stock-k);
  return Math.max(purchase,price(to,g)*qty)+CONFIG.quest.deliveryBonus[0]+extra*CONFIG.quest.extraRoadReward;
}
function publicDeliveryOfferAvailable(q){
  if(s.v!==6||!q.procurement)return true;
  const d=publicDeliveryDemand(q.to,q.g,q);
  return d.uncommitted>=q.qty&&publicDeliverySource(q.from,q.g)>=q.qty;
}
function refreshPublicDeliveryOffers(){
  if(s.v!==6)return;
  // Review only unaccepted orders. A change in demand never cancels paid
  // delivery obligations. Preserve legacy IDs in history.
  const claimed=new Map(),usedSources=new Set();
  for(const q of s.quests.filter(q=>q.type==='delivery'&&q.status==='open').sort((a,b)=>a.id-b.id)){
    const key=q.to+':'+q.g,already=claimed.get(key)??0,d=publicDeliveryDemand(q.to,q.g,q);
    if(!q.procurement||usedSources.has(q.from)||d.uncommitted-already<q.qty||publicDeliverySource(q.from,q.g)<q.qty||
       !canReserveTownQuest(q)){expireTownQuest(q);continue;}
    const reward=publicDeliveryQuote(q.from,q.to,q.g,q.qty);
    if(!Number.isSafeInteger(reward)||reward<=0||s.economy.accounts[q.from].backgroundGold<reward){expireTownQuest(q);continue;}
    q.reward=reward;claimed.set(key,already+q.qty);usedSources.add(q.from);
  }
}
function makeFundedDeliveryQuest(i){
  if(s.quests.some(q=>q.from===i&&q.type==='delivery'&&['open','active'].includes(q.status)))return null;
  const targets=CONFIG.quest.longDistance?towns.map((_,j)=>j).filter(j=>j!==i&&Number.isFinite(roadDistance(i,j))):adj(i),offers=[];
  for(const to of targets)for(const g of [0,1]){
    const d=publicDeliveryDemand(to,g),qty=Math.min(CONFIG.quest.deliveryQty,publicDeliverySource(i,g),Math.max(0,d.uncommitted-d.open));
    if(!qty)continue;
    const reward=publicDeliveryQuote(i,to,g,qty);
    if(!Number.isSafeInteger(reward)||reward<=0||s.economy.accounts[i].backgroundGold<reward)continue;
    const extra=roadDistance(i,to)-1;
    offers.push({type:'delivery',from:i,to,g,qty,reward,until:s.day+CONFIG.quest.deliveryDays+extra*CONFIG.quest.extraRoadDays,status:'open',procurement:true,priority:d.uncommitted/d.target});
  }
  const best=offers.sort((a,b)=>b.priority-a.priority||a.reward-b.reward||a.to-b.to||a.g-b.g)[0];
  if(!best||!Number.isSafeInteger(s.qid+1))return null;
  const {priority,...offer}=best,q={...offer,id:++s.qid};s.quests.push(q);return q;
}
function townQuestCapacityAvailable(q){
  return s.v!==6||q.type!=='delivery'||Number.isSafeInteger(q.qty)&&q.qty>0&&s.towns[q.to].stock[q.g]+q.qty<=reservedMarketCapacity(s,q.to,q.g,marketCap(q.g,q.to),q);
}
function canReserveTownQuest(q){
  if(s.v!==6)return true;
  if(!q||q.status!=='open'||!Number.isSafeInteger(q.reward)||q.reward<=0||
    (q.escrow??0)!==0||!s.economy)return false;
  const cell=townGoldCell(s.economy.accounts,q.from,'background');
  return !!cell&&cell.holder[cell.key]>=q.reward&&townQuestCapacityAvailable(q)&&publicDeliveryOfferAvailable(q);
}
function reserveTownQuest(q){
  if(s.v!==6)return true;
  if(!canReserveTownQuest(q))return false;
  return settleAssetMoves([{from:townGoldCell(s.economy.accounts,q.from,'background'),
    to:assetCell(q,'escrow','gold',q.reward,true),amount:q.reward}]);
}
function refundTownQuest(q){
  if(s.v!==6||q.status==='open'&&!q.escrow)return true;
  if(q.status!=='active'||q.escrow!==q.reward||!s.economy)return false;
  return settleAssetMoves([{from:goldCell(q,'escrow',q.reward),
    to:townGoldCell(s.economy.accounts,q.from,'background'),amount:q.reward}]);
}
function expireTownQuest(q){
  const late=s.v===6&&q.status==='active'&&q.carrier!=null&&s.day>q.until?s.npcs.find(n=>n.id===q.carrier):null;
  if(!refundTownQuest(q))throw Error('town quest refund failed');
  if(late){changeQuestReputation(s,late,-CONFIG.quest.expiryRepLoss);logPeople([late,'公共委託逾期，聲望 −'+CONFIG.quest.expiryRepLoss+'。']);}
  q.status='expired';delete q.carrier;
}
// Public delivery: a local posted order, known adjacent road, actual
// purchased cargo and escrow before departure. No speculative financing.
function npcPublicDelivery(w,id){
  return w.v===6?(w.quests??[]).find(q=>q.status==='active'&&q.carrier===id):undefined;
}
function validPublicCarriers(w){
  const used=new Set();
  for(const q of w.quests){
    if(!Object.hasOwn(q,'carrier'))continue;
    if(w.v!==6||q.status!=='active'||q.type!=='delivery'||q.procurement!==true||!Number.isSafeInteger(q.carrier)||used.has(q.carrier))return false;
    const n=w.npcs.find(a=>a.id===q.carrier);
    if(!n||n.npcLocal||n.personTradeRoute||!adj(q.from).includes(q.to)||!n.placeKnowledge?.routes.includes(roadBetween(q.from,q.to).id)||
       n.cargo[q.g]!==q.qty||n.cargo[1-q.g]!==0||q.until<w.day||
       (w.personalQuests??[]).some(x=>x.carrier!=null&&(x.carrier===n.id||x.issuer===n.id)))return false;
    if(n.npcActivity?.kind!=='travel'||n.loc!==q.from||n.npcActivity.to!==q.to||n.npcActivity.goal!=='公共採購交貨')return false;
    if(!Array.isArray(n.cargoCosts?.[q.g])||n.cargoCosts[q.g].reduce((a,x)=>a+(Number.isSafeInteger(x?.qty)?x.qty:0),0)!==q.qty)return false;
    used.add(q.carrier);
  }
  return true;
}
function npcPublicDeliveryPlan(q,n){
  if(s.v!==6||!q?.procurement||q.type!=='delivery'||!s.quests.includes(q)||!n||n===s.player||
     !s.npcs.includes(n)||n.npcActivity||n.npcLocal||npcWorkRequested(n)||!contractOpenActor(n)||
     contractActorHeld(n.id)||n.personTradeRoute||n.cargo.some(Boolean)||personalFood(n)<lifeConfig.npcBuyBelow||
     n.loc!==q.from||!adj(q.from).includes(q.to)||!n.placeKnowledge.routes.includes(roadBetween(q.from,q.to).id)||
     q.until<s.day||!canReserveTownQuest(q))return null;
  const trip=npcTravelChoice(n,q.to,'公共採購交貨',{profit:0});
  if(!trip||trip.fare||s.worldMinute+trip.minutes>=q.until*MINUTES_PER_DAY||
    isVisitor(n)&&s.worldMinute+trip.minutes>=n.visitorUntil*MINUTES_PER_DAY)return null;
  const stock=s.towns[q.from].stock[q.g],prices=[];
  for(let k=0;k<q.qty;k++)prices.push(price(q.from,q.g,stock-k));
  const cost=prices.reduce((sum,x)=>sum+x,0),reserve=Math.max(personReserve(n),
    Math.max(0,lifeConfig.npcBuyBelow-(personalFood(n)-trip.meals))*price(n.loc,0));
  if(!townCashAvailable(s,n.loc,n,'market',true,cost,reserve))return null;
  const {mealCost,timeCost}=merchantTravelCost(n,trip),net=q.reward-cost-mealCost-timeCost;
  return net>0?{cost,prices,net,reserve,minutes:trip.minutes}:null;
}
function acceptNpcPublicDelivery(q,n){
  const p=npcPublicDeliveryPlan(q,n);if(!p)return false;
  const F=s.economy.accounts,stock=s.towns[q.from].stock,g=q.g;
  if(!settleAssetMoves([
    {from:townGoldCell(F,q.from,'background'),to:assetCell(q,'escrow','gold',q.reward,true),amount:q.reward},
    {from:goldCell(n),to:townGoldCell(F,q.from,'market'),amount:p.cost},
    {from:goodCell(stock,g,g,reservedMarketCapacity(s,q.from,g,marketCap(g,q.from))),to:goodCell(n.cargo,g,g),amount:q.qty}
  ]))return false;
  q.status='active';q.carrier=n.id;
  for(const unit of p.prices)cargoCostAdd(s,n,g,1,unit);
  if(!startNpcTravel(n,q.to,'公共採購交貨',{profit:0})||n.npcActivity?.kind!=='travel')throw Error('public delivery departure changed');
  logPeople([n,'承接公共採購，購入'+goods[g]+' ×'+q.qty+'（'+p.cost+' G），前往'+towns[q.to].n+'。']);
  return true;
}
function finishNpcPublicDelivery(n){
  const q=npcPublicDelivery(s,n.id);
  if(!q||!settleTownQuestReward(q,n))return false;
  q.status='done';delete q.carrier;
  trainAbility(n,'trade');changeQuestReputation(s,n,CONFIG.quest.completeRep);logPeople([n,'完成公共採購：'+questName(q)+'，+'+q.reward+' G，聲望 +'+CONFIG.quest.completeRep+'。']);
  return true;
}
function npcChoosePublicDelivery(n){
  if(s.v!==6||contractActorHeld(n.id)||n.npcActivity||n.cargo.some(Boolean))return false;
  const options=s.quests.map(q=>({q,p:npcPublicDeliveryPlan(q,n)})).filter(x=>x.p)
    .sort((a,b)=>b.p.net-a.p.net||a.p.minutes-b.p.minutes||a.q.id-b.q.id);
  const best=options[0];if(!best)return false;
  const privateNet=Math.max(0,...personalQuests().map(q=>contractNpcPlan(q,n)?.net??0));
  const tradeNet=n.role==='商人'?Math.max(0,...[0,1].flatMap(g=>merchantMarketPlans(n,g,null,true).map(p=>p.net))):0;
  return best.p.net>Math.max(privateNet,tradeNet)&&acceptNpcPublicDelivery(best.q,n);
}
function settleTownQuestReward(q,actor){
  if(s.v!==6||!s.economy||!s.quests.includes(q)||q.status!=='active'||q.escrow!==q.reward||
    !actor||q.to!==actor.loc||q.until<s.day||!workTownPosition(s,actor)||
    (actor===s.player?Object.hasOwn(q,'carrier'):q.carrier!==actor.id||q.type!=='delivery'||!s.npcs.includes(actor)))return false;
  const moves=[{from:goldCell(q,'escrow',q.reward),to:goldCell(actor),amount:q.reward}];
  if(q.type==='delivery'){
    moves.push({from:actor===s.player?goodCell(actor,inventory(q.g),q.g):goodCell(actor.cargo,q.g,q.g),
      to:goodCell(s.towns[q.to].stock,q.g,q.g,reservedMarketCapacity(s,q.to,q.g,marketCap(q.g,q.to),q)),amount:q.qty});
  }else if(q.type!=='hunt'||!q.done)return false;
  const ok=settleAssetMoves(moves);if(ok&&actor!==s.player)cargoCostRemove(s,actor,q.g,q.qty);return ok;
}
