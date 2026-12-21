// Shared integer asset settlement. Callers own eligibility, quotes and non-asset side effects.
// No world state, price, account initialization, time or RNG changes here.
function assetCell(holder,key,unit,capacity=Number.MAX_SAFE_INTEGER,missingZero=false){
  return {holder,key:String(key),unit,capacity,missingZero};
}
function goldCell(holder,key='gold',capacity=Number.MAX_SAFE_INTEGER){
  return assetCell(holder,key,'gold',capacity);
}
function goodCell(holder,key,g,capacity=Number.MAX_SAFE_INTEGER,missingZero=false){
  return assetCell(holder,key,goodIds[g]??null,capacity,missingZero);
}
// Validate all gross outgoing quantities and final capacities before any write.
// Incoming funds in this transaction cannot finance another outgoing leg.
// The only permitted non-transfers here are the immediate herb use and the piece of
// material that a repair or new gear uses up.
function settleAssetMoves(moves){
  if(!Array.isArray(moves)||!moves.length)return false;
  const integer=v=>Number.isSafeInteger(v)&&v>=0,holders=new Map(),rows=[];
  function row(c){
    if(!c||!c.holder||typeof c.holder!=='object'||typeof c.key!=='string'||
      c.unit!=='gold'&&!goodIds.includes(c.unit)||!integer(c.capacity)||typeof c.missingZero!=='boolean')return null;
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
      if(m.reason==='gear-material'?!Object.hasOwn(CONFIG.materials,from.unit):m.reason!=='herb-use'||from.unit!=='herb')return false;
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

// v6 acquisition-cost metadata; actual cargo remains the sole physical stock.
// Known lots leave FIFO, then unknown-origin units. Unknown is not free.
function cargoCostAdd(w,n,g,qty,price){
  if(w.v!==6||!n.cargo||!Number.isSafeInteger(price)||price<1)return;
  const a=(n.cargoCosts??=goodIds.map(()=>[]))[g],last=a[a.length-1];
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
  return w.v===6&&Array.isArray(a)&&a.length===goodIds.length&&a.some(x=>Array.isArray(x)&&x.length)&&a.every((lots,g)=>
    Array.isArray(lots)&&lots.every((x,i)=>x&&Object.keys(x).length===2&&Number.isSafeInteger(x.qty)&&x.qty>0&&Number.isSafeInteger(x.price)&&x.price>0&&(!i||lots[i-1].price!==x.price))&&
    lots.reduce((sum,x)=>sum+BigInt(x.qty),0n)<=BigInt(n.cargo[g]));
}

// One finite wallet per town. Market/background are purpose labels at
// existing call sites, never separate balances. No implicit funding or migration.
function validTownAccounts(accounts){
  return Array.isArray(accounts)&&accounts.length===towns.length&&
    new Set(accounts).size===accounts.length&&Array.from(accounts).every(a=>{
      if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).length!==1)return false;
      const d=Object.getOwnPropertyDescriptor(a,'gold');
      return !!d&&Object.hasOwn(d,'value')&&d.writable&&Number.isSafeInteger(d.value)&&d.value>=0;
    });
}
function createTownAccounts(opening){
  if(!validTownAccounts(opening))return null;
  return opening.map(a=>({gold:a.gold}));
}
function townGoldCell(accounts,i,kind){
  if(!validTownAccounts(accounts)||!Number.isSafeInteger(i)||i<0||i>=accounts.length||
    !['market','background'].includes(kind))return null;
  return goldCell(accounts[i]);
}
// The caller determines physical eligibility, price, demand and quantity.
// This exact-quantity primitive neither chooses a partial fill nor creates stock,
// credit or funds. The currently live game does not yet call it.
function settleTownGoodTrade(world,accounts,i,actor,g,holding,buy,qty,unitPrice,capacity,reserve=0){
  const integer=v=>Number.isSafeInteger(v)&&v>=0;
  const t=world?.towns?.[i],wallet=townGoldCell(accounts,i,'market');
  if(!t||!wallet||!actor||!(actor===world.player||world.npcs?.includes(actor))||
    !validGood(g)||!holding||holding.unit!==goodIds[g]||
    !(holding.holder===actor&&holding.key===goodIds[g]&&(actor===world.player||g===0)||
      actor!==world.player&&Array.isArray(actor.cargo)&&holding.holder===actor.cargo&&holding.key===String(g))||
    typeof buy!=='boolean'||!integer(qty)||!qty||!integer(unitPrice)||!unitPrice||
    !integer(capacity)||!integer(reserve)||!integer(qty*unitPrice))return false;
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
  for(const a of accounts)total+=BigInt(a.gold);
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
  if(Object.hasOwn(world,'securityState')){if(!Array.isArray(world.securityState?.jobs))return null;for(const q of world.securityState.jobs){if(!q||!integer(q.escrow))return null;total+=BigInt(q.escrow);}}
  if(Object.hasOwn(world,'garrisonState')){if(!Array.isArray(world.garrisonState?.contracts))return null;for(const q of world.garrisonState.contracts){if(!q||!integer(q.escrow))return null;total+=BigInt(q.escrow);}}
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
     Object.keys(economy).length!==3||economy.model!=='town-fund'||!Object.hasOwn(economy,'accounts')||
     !Object.hasOwn(economy,'ledger')||!validEconomyMoneyLedger(economy.ledger))return false;
  const total=economyGoldTotal(world,economy.accounts),l=economy.ledger;
  if(total===null)return false;
  if(!validExternalEconomy(world))return false;
  return total===BigInt(l.opening)+BigInt(l.visitorIn)+BigInt(l.lootIn)-BigInt(l.visitorOut)+externalNetGold(world);
}
function initializeNewEconomy(world,opening){
  if(!world||world.v!==6||Object.hasOwn(world,'economy')||
    world.worldMinute!==minuteAt(CONFIG.start.day,8)||world.day!==CONFIG.start.day||
    world.nextCharacterId!==names.length+2||world.npcs?.length!==names.length||
    world.dormantVisitors?.length||world.personalQuests?.length||Object.hasOwn(world,'workReservations'))return false;
  const accounts=createTownAccounts(opening),total=economyGoldTotal(world,accounts);
  if(total===null)return false;
  const economy={model:'town-fund',accounts,ledger:{opening:String(total),visitorIn:'0',visitorOut:'0',lootIn:'0'}};
  if(!validEconomyState(world,economy))return false;
  world.economy=economy;return true;
}

// S3 outside-region boundary. No second cash account, no balance-based refill.
function externalEconomyEnabled(w=s){return w?.v===6&&['bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(w.banditState?.model);}
const EXTERNAL_FIELDS=['revenue','maintenance','unmetMaintenance','importGold','exportGold','imports','exports'];
function externalEmptyRow(){return {revenue:'0',maintenance:'0',unmetMaintenance:'0',importGold:goodIds.map(()=>'0'),exportGold:goodIds.map(()=>'0'),imports:goodIds.map(()=>'0'),exports:goodIds.map(()=>'0')};}
// S4-2B: fixed national contribution to the existing local treasury.
// No cash balance, current danger, occupancy or completion trigger.
function defenseSupportEnabled(w=s){return w?.v===6&&['bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(w.banditState?.model);}
function defenseSupportQuote(){
  const c=CONFIG.defenseSupport,g=GARRISON,cycles=c.periodDays/g.days;
  const wages=g.slots*g.days*g.wage*cycles,rations=g.slots*g.food*towns[c.rationReferenceTown].food*cycles;
  return {period:c.periodDays,wages,rations,amount:wages+rations};
}
function defenseSupportDue(w,i){
  const q=defenseSupportQuote(),elapsed=w.day-CONFIG.start.day;
  return defenseSupportEnabled(w)&&i===GARRISON.loc&&elapsed>0&&elapsed%q.period===0?q.amount:0;
}
function defenseSupportTotal(w){return defenseSupportEnabled(w)?BigInt(w.externalEconomy.defenseSupport):0n;}
function initializeExternalEconomy(w){w.externalEconomy={lastDay:w.day,rows:towns.map(externalEmptyRow),...(defenseSupportEnabled(w)?{defenseSupport:'0'}:{})};}
// S6-D: Northbound freight quotes use the current ordinary wage.
function northFreightEnabled(w=s){return w?.v===6&&['bandit-v19','bandit-v20','bandit-v21'].includes(w.banditState?.model);}
function northHerbFallback(w,i,g){return w?.v===6&&w.banditState?.model==='bandit-v21'&&i===GARRISON.loc&&g===1;}
function externalImportLimit(w,i,g){return CONFIG.externalEconomy.imports[i][g]+Number(northHerbFallback(w,i,g));}
function externalImportTarget(w,i,g,need){return northHerbFallback(w,i,g)?Math.max(need+1,Math.ceil(marketTarget(i,g,w)/2)):need+1;}
function externalUnitPrice(i,g,buy){const base=goodBasePrice(i,g);return buy?base+2:Math.max(1,base-1);}
function externalAccess(w,i){
  const links=adj(i).map(j=>roadBetween(i,j)),b=w.securityState;let risk=0;
  for(const r of links){
    const used=b?.day===w.day||b?.day===w.day-1?b.used:{};
    const factor=used['patrol:'+r.id]?75:w.garrisonState?.coverageDay===b?.day&&[r.a,r.b].includes(4)?85:used['guard:'+r.a]||used['guard:'+r.b]?90:100;
    risk+=banditRoadDanger(w,r.id)*factor;
  }
  return Math.max(50,100-Math.floor(risk/(Math.max(1,links.length)*CONFIG.world.dangerMax*2)));
}
function externalNetGold(w){
  if(!externalEconomyEnabled(w))return 0n;
  return w.externalEconomy.rows.reduce((sum,x)=>sum+BigInt(x.revenue)-BigInt(x.maintenance)+x.exportGold.reduce((a,b)=>a+BigInt(b),0n)-x.importGold.reduce((a,b)=>a+BigInt(b),0n),defenseSupportTotal(w));
}
function validExternalEconomy(w){
  if(!externalEconomyEnabled(w))return !Object.hasOwn(w,'externalEconomy');
  const b=w.externalEconomy,c=CONFIG.externalEconomy,dec=x=>typeof x==='string'&&/^(0|[1-9][0-9]*)$/.test(x)&&x.length<=32;
  if(!b||Object.keys(b).length!==(defenseSupportEnabled(w)?3:2)||!Number.isSafeInteger(b.lastDay)||b.lastDay!==w.day&&!(w.dead&&b.lastDay===w.day-1)||b.lastDay<CONFIG.start.day||!Array.isArray(b.rows)||b.rows.length!==towns.length)return false;
  const days=BigInt(b.lastDay-CONFIG.start.day);
  if(defenseSupportEnabled(w)){
    const q=defenseSupportQuote();
    if(!Number.isSafeInteger(q.period)||q.period<1||!Number.isSafeInteger(q.amount)||q.amount<1||!dec(b.defenseSupport)||BigInt(b.defenseSupport)!==days/BigInt(q.period)*BigInt(q.amount))return false;
  }else if(Object.hasOwn(b,'defenseSupport'))return false;
  return b.rows.every((x,i)=>{
    if(!x||Object.keys(x).length!==EXTERNAL_FIELDS.length||!EXTERNAL_FIELDS.every(k=>Object.hasOwn(x,k))||!['revenue','maintenance','unmetMaintenance'].every(k=>dec(x[k]))||!['importGold','exportGold','imports','exports'].every(k=>Array.isArray(x[k])&&x[k].length===goodIds.length&&x[k].every(dec)))return false;
    if(BigInt(x.revenue)>days*BigInt(c.revenue[i])||BigInt(x.maintenance)+BigInt(x.unmetMaintenance)!==days*BigInt(c.maintenance[i]))return false;
    return goodIds.every((_,g)=>BigInt(x.imports[g])<=days*BigInt(externalImportLimit(w,i,g))&&BigInt(x.exports[g])<=days*BigInt(c.exports[i][g])&&BigInt(x.importGold[g])===BigInt(x.imports[g])*BigInt(externalUnitPrice(i,g,true))&&BigInt(x.exportGold[g])===BigInt(x.exports[g])*BigInt(externalUnitPrice(i,g,false)));
  });
}
function externalTownPlan(w,i,access){
  if(!externalEconomyEnabled(w)||w!==s||!Number.isSafeInteger(access)||access<50||access>100)return null;
  const c=CONFIG.externalEconomy,stock=w.towns[i].stock.slice(),a=w.economy.accounts[i],budget=townOperatingBudget(i);
  const row={revenue:Math.floor(c.revenue[i]*access/100),maintenance:0,unmetMaintenance:0,...Object.fromEntries(['imports','exports','importGold','exportGold'].map(k=>[k,goodIds.map(()=>0)]))};
  const grant=defenseSupportDue(w,i);
  let gold=a.gold+row.revenue+grant;const protectedGold=budget.food+budget.service,limit=qty=>Math.ceil(qty*access/100);
  const need=goodIds.map((_,g)=>materialRule(g)?0:Math.ceil((g===0?lifeConfig.foodConsumption:CONFIG.market.consumption)[1]*CONFIG.regionalEconomy.size[i]/100)).map(n=>Math.round(n*backgroundThroughputScale(w,i)));
  for(let g=0;g<goodIds.length;g++){
    const qty=Math.min(limit(c.exports[i][g]),Math.max(0,stock[g]-marketTarget(i,g,w)-need[g]));
    const value=qty*externalUnitPrice(i,g,false);stock[g]-=qty;gold+=value;row.exports[g]=qty;row.exportGold[g]=value;
  }
  for(let g=0;g<goodIds.length;g++){
    const pending=reservedTownDelivery(w,i,g)+(g===0?reservedWorkCount(w,i,'production'):0),cap=reservedMarketCapacity(w,i,g,marketCap(g,i,w));
    const qty=row.exports[g]?0:Math.min(limit(externalImportLimit(w,i,g)),Math.max(0,externalImportTarget(w,i,g,need[g])-stock[g]-pending),Math.max(0,cap-stock[g]),Math.floor(Math.max(0,gold-protectedGold)/externalUnitPrice(i,g,true)));
    const value=qty*externalUnitPrice(i,g,true);stock[g]+=qty;gold-=value;row.imports[g]=qty;row.importGold[g]=value;
  }
  // External administration / infrastructure inputs, not local paid services or defense.
  row.maintenance=Math.min(c.maintenance[i],Math.max(0,gold-protectedGold));row.unmetMaintenance=c.maintenance[i]-row.maintenance;gold-=row.maintenance;
  if(!Number.isSafeInteger(gold)||gold<0||!stock.every((v,g)=>Number.isSafeInteger(v)&&v>=0&&v<=reservedMarketCapacity(w,i,g,marketCap(g,i,w))))return null;
  return {gold,stock,row,...(defenseSupportEnabled(w)?{grant}:{})};
}
function advanceExternalEconomy(w,access){
  if(!externalEconomyEnabled(w))return false;
  const b=w.externalEconomy;if(b.lastDay===w.day)return false;
  if(w.day!==b.lastDay+1||!Array.isArray(access)||access.length!==towns.length)throw Error('external economy clock skipped');
  const plans=towns.map((_,i)=>externalTownPlan(w,i,access[i]));
  if(plans.some(x=>!x))throw Error('external economy invalid plan');
  for(let i=0;i<plans.length;i++){
    const p=plans[i],x=b.rows[i];w.economy.accounts[i].gold=p.gold;
    for(let g=0;g<goodIds.length;g++)w.towns[i].stock[g]=p.stock[g];
    for(const k of EXTERNAL_FIELDS){if(Array.isArray(x[k]))for(let g=0;g<goodIds.length;g++)x[k][g]=String(BigInt(x[k][g])+BigInt(p.row[k][g]));else x[k]=String(BigInt(x[k])+BigInt(p.row[k]));}
  }
  if(defenseSupportEnabled(w))b.defenseSupport=String(BigInt(b.defenseSupport)+BigInt(plans[GARRISON.loc].grant));
  b.lastDay=w.day;return true;
}

// Regional trial values derived from existing targets/capacities and relative scale.
// No production/consumption or price change is implied by this data alone.
function regionalScale(i,n){return Math.max(1,Math.ceil(n*CONFIG.regionalEconomy.size[i]/100));}
// S6-C: separate market volume from daily abstract throughput.
// These candidates do not scale the opening treasury, actor needs or natural resources.
function marketVolumeScale(w=s){return w?.v===6&&['bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v20'].includes(w.banditState?.model)?2:1;}
// v22 freezes the selected v17 + Gray Rock local background trial; other towns unchanged.
function backgroundThroughputScale(w=s,i=-1){return w?.v===6&&['bandit-v22','bandit-v23','bandit-v24'].includes(w.banditState?.model)&&i===3?2:w?.v===6&&['bandit-v18','bandit-v20'].includes(w.banditState?.model)?2:1;}
function marketTarget(i,g,world=s){const base=minuteNpcEnabled()&&g===0?lifeConfig.foodTarget:materialRule(g)?.target??CONFIG.market.stockTarget;return world?.v===6?regionalScale(i,base)*marketVolumeScale(world):base;}
// S6-B: trial additional abstract local service demand; same funded job kernel.
function livelihoodServiceEnabled(w=s){return w?.v===6&&['bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(w.banditState?.model);}
function regionalServiceJobs(i,world=s){
  const base=lifeConfig.serviceJobs*(livelihoodServiceEnabled(world)?2:1);
  return world?.v===6?Math.max(1,Math.round(base*CONFIG.regionalEconomy.size[i]/100)):lifeConfig.serviceJobs;
}
function regionalEconomyProfiles(){
  const c=CONFIG.regionalEconomy,weight=c.size.reduce((a,b)=>a+b,0);
  return towns.map((_,i)=>{
    const size=c.size[i],scale=n=>Math.max(1,Math.ceil(n*size/100));
    const target=goodIds.map((_,g)=>scale(g===0?CONFIG.minuteLife.foodTarget:materialRule(g)?.target??CONFIG.market.stockTarget));
    const capacity=goodIds.map((_,g)=>scale(g===0?CONFIG.minuteLife.foodCap:materialRule(g)?.cap??CONFIG.market.stockCap));
    // Materials arrive as goods: they do not change the opening treasury.
    const stockValue=target.reduce((sum,qty,g)=>sum+(materialRule(g)?0:qty*goodBasePrice(i,g)),0);
    const wealth=c.wealth[i],liquidity=c.liquidity[i],industry=c.industry[i],defense=c.defense[i],
      working=c.liquidityDays*(Math.ceil(c.worldFoodSpending*size/weight)+Math.ceil(c.worldWorkIncome*size/weight));
    return {size,wealth,liquidity,industry,defense,target,capacity,opening:{
      gold:Math.round(stockValue*wealth/100)+Math.round(working*wealth*liquidity/10000)
    }};
  });
}
function fundedEconomy(world){return world?.v===6&&!!world.economy;}
// S2: reserve is a quote constraint, not another wallet or an actual deduction.
// Protect at most one day of local basic food demand and remaining service slots
// before NEW public commitments. Existing escrow has already left the wallet.
// Production wages, commodity purchases and ordinary service wages can spend
// the wallet normally. Until B3, defense shares the same residual as procurement.
function townOperatingBudget(i){
  if(!fundedEconomy(s)||!Number.isSafeInteger(i)||i<0||i>=towns.length)return null;
  const gold=s.economy.accounts[i].gold,stock=s.towns[i].stock[0],unit=price(i,0),
    pending=reservedWorkCount(s,i,'production')+reservedTownDelivery(s,i,0),
    missing=Math.max(0,marketTarget(i,0)-stock-pending),
    dayNeed=Math.ceil(lifeConfig.foodConsumption[1]*CONFIG.regionalEconomy.size[i]/100)*backgroundThroughputScale(s,i),
    food=Math.min(missing,dayNeed)*unit,
    service=serviceWorkSlots(i)*Math.max(1,baseTownWorkWage(unit)),
    reserve=Math.min(gold,food+service),available=gold-reserve;
  return {gold,food,service,reserve,available,procurement:available,defense:s.towns[i].danger>0?available:0};
}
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
  if(source==='cargo'&&npcPublicDelivery(world,actor.id))return false;
  const i=actor.loc,stock=world.towns[i].stock,amount=qty*unitPrice;
  const holder=source==='cargo'?actor.cargo:actor,key=source==='cargo'?g:goodIds[g];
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

// Background residents and industry are internal to the abstract town.
// Physical flows retain the original daily capacity and replenishment bounds;
// internal production/consumption does not pay the same wallet.
function settleBackgroundGood(world,i,g,requested,production,capacity,target=capacity,wholesalePrice=null){
  const integer=x=>Number.isSafeInteger(x)&&x>=0;
  if(!fundedEconomy(world)||!validGood(g)||![requested,production,capacity,target].every(integer)||target>capacity||wholesalePrice!==null&&(!integer(wholesalePrice)||!wholesalePrice))return null;
  const wallet=townGoldCell(world.economy.accounts,i,'market'),stock=world.towns[i]?.stock;
  if(!wallet||!stock||!integer(stock[g])||stock[g]>capacity)return null;
  const consumed=Math.min(requested,stock[g]);
  const produced=Math.min(production,Math.max(0,reservedMarketCapacity(world,i,g,target)-(stock[g]-consumed)));
  stock[g]+=produced-consumed;
  return {requested,consumed,production,produced,consumptionGold:0,productionGold:0};
}
function settleRegionalBackground(world,i,g,requested,production){
  const size=CONFIG.regionalEconomy.size[i],scaled=n=>Math.round(Math.round(n*size/100)*backgroundThroughputScale(world,i));
  const cap=marketCap(g,i,world),supply=scaled(production);
  return settleBackgroundGood(world,i,g,scaled(requested),supply,cap,Math.min(cap,marketTarget(i,g,world)+supply));
}
// Funded v6 work reservation kernel. Admission ordering and activity lifecycle
// are callers' responsibilities. One contract reserves one base result.
// Tool premium is separately earned; unused premium returns to its payer.
function workReservations(world=s){return world.workReservations??[];}
function reservedWorkCount(world,i,type){return world.v===6?workReservations(world).filter(q=>q.loc===i&&q.type===type).length:0;}
// Funded public deliveries reserve receiving space, not physical stock.
function reservedTownDelivery(world,i,g,except=null){
  if(world.v!==6)return 0;
  return (world.quests??[]).filter(q=>q!==except&&q?.type==='delivery'&&(transportQuest(q,world)?['open','active'].includes(q.status)&&!postedOffer(q,world)&&q.heldCargo===q.qty:q.status==='active'&&q.reward>0&&q.escrow===q.reward)&&q.to===i&&q.g===g).reduce((sum,q)=>sum+q.qty,0);
}
function reservedMarketCapacity(world,i,g,capacity,except=null){
  const held=g===0?garrisonFoodHeld(world,i):0;
  return (held?Math.min(capacity,marketCap(g,i,world)-held):capacity)-(g===0?reservedWorkCount(world,i,'production'):0)-reservedTownDelivery(world,i,g,except)-postedSourceHeld(world,i,g)-postedRoomHeld(world,i,g,except);
}
function validTownDeliveryCapacity(world){
  if(world.v!==6)return true;
  return world.towns.every((t,i)=>goodIds.every((_,g)=>t.stock[g]<=reservedMarketCapacity(world,i,g,marketCap(g,i,world))));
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
  return world.towns.every((t,i)=>t.stock[0]+reservedWorkCount(world,i,'production')+reservedTownDelivery(world,i,0)+garrisonFoodHeld(world,i)+postedSourceHeld(world,i,0)<=marketCap(0,i,world)&&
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
// Both existing work types draw from the same available town funds.
function servicePaymentAccount(world,i,wage){
  const a=world.economy.accounts[i];
  return a.gold>=wage?'background':null;
}
function workPayer(q){return q.type==='production'?'market':'background';}
function reserveTownWork(world,actor,wage,bonus=0){
  if(!workReservationActor(world,actor)||!CONFIG.life.enabled||world.dead||!workTownPosition(world,actor)||
     workReservationFor(world,actor)||!Number.isSafeInteger(wage)||wage<=0||!Number.isSafeInteger(bonus)||bonus<0||
     !Number.isSafeInteger(wage+bonus)||!Number.isSafeInteger(actor.gold+wage+bonus))return null;
  const i=actor.loc,total=wage+bonus,t=world.towns[i];
  const production=t.stock[0]+reservedWorkCount(world,i,'production')+reservedTownDelivery(world,i,0)<Math.min(marketTarget(i,0,world),marketCap(0,i,world)-garrisonFoodHeld(world,i)-postedSourceHeld(world,i,0));
  const service=minuteNpcEnabled()&&workServiceUsed(world,i)+reservedWorkCount(world,i,'service')<regionalServiceJobs(i,world);
  const payer=service?servicePaymentAccount(world,i,total):null;
  const type=production&&townCashAvailable(world,i,actor,'market',false,total)?'production':
    service&&payer&&townCashAvailable(world,i,actor,payer,false,total)?'service':null;
  if(!type)return null;
  const q={actor:actor.id,loc:i,type,wage,bonus,bonusPaid:false,escrow:0,created:world.worldMinute};
  if(!settleAssetMoves([{from:townGoldCell(world.economy.accounts,i,workPayer(q)),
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
  if(q.escrow>q.wage)moves.push({from:escrow,to:townGoldCell(world.economy.accounts,q.loc,workPayer(q)),amount:q.escrow-q.wage});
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
  if(refund)moves.push({from:escrow,to:townGoldCell(world.economy.accounts,q.loc,workPayer(q)),amount:refund});
  if(!moves.length||!settleAssetMoves(moves))return null;
  removeWorkReservation(world,q);return {paid,refund};
}
// Only a same-node, not-yet-started admission may be rolled back here.
// Interrupted or partly performed contracts need their own explicit policy.
function releaseUnstartedTownWork(world,actor){
  if(!workReservationActor(world,actor))return false;
  const q=workReservationFor(world,actor);
  if(!q||q.created!==world.worldMinute||q.bonusPaid)return false;
  if(!settleAssetMoves([{from:goldCell(q,'escrow',q.wage+q.bonus),to:townGoldCell(world.economy.accounts,q.loc,workPayer(q)),amount:q.escrow}]))return false;
  removeWorkReservation(world,q);return true;
}

// Existing result thresholds, now funded. Production output and service slot
// are committed only after the wage is payable. No partial wage or free output.
function townWorkPaymentKind(i,actor,wage){
  if(productionWorkSlots(i)>0&&townCashAvailable(s,i,actor,'market',false,wage))return 'production';
  if(serviceWorkSlots(i)>0&&servicePaymentAccount(s,i,wage)&&townCashAvailable(s,i,actor,servicePaymentAccount(s,i,wage),false,wage))return 'service';
  return null;
}
function settleFundedTownWork(i,actor,wage){
  if(s.v!==6){
    const type=Number.isSafeInteger(actor.gold+wage)?consumeTownWorkSlot(i):null;
    if(type)actor.gold+=wage;return type;
  }
  if(!CONFIG.life.enabled)return null;
  const type=townWorkPaymentKind(i,actor,wage);if(!type)return null;
  if(!settleTownCash(s,i,actor,type==='production'?'market':servicePaymentAccount(s,i,wage),false,wage))return null;
  if(type==='production')s.towns[i].stock[0]++;
  else s.towns[i].serviceWork={day:s.day,used:workServiceUsed(s,i)+1};
  return type;
}
function settleWorkToolBonus(i,actor,bonus,type=null){
  if(s.v!==6)return settleTownCash(s,i,actor,'market',false,bonus);
  const chosen=type??townWorkPaymentKind(i,actor,bonus);
  return !!chosen&&settleTownCash(s,i,actor,chosen==='production'?'market':servicePaymentAccount(s,i,bonus),false,bonus);
}

// Public contract funding is reserved at acceptance from the issuing town's
// background budget. Existing offers remain provisional until accepted.
// Demand-based offer generation and regional capacity are separate work.
// Public procurement uses town stock deficits, not the sum of individual
// food reserve targets. Open orders are provisional; accepted deliveries
// and paid production cover forecast demand but never increase real stock.
function publicDeliveryDemand(i,g,except=null){
  const stock=s.towns[i].stock[g],target=marketTarget(i,g),work=g===0?reservedWorkCount(s,i,'production'):0,
    accepted=reservedTownDelivery(s,i,g,except),open=s.quests.filter(q=>q!==except&&q.type==='delivery'&&q.status==='open'&&q.until>=s.day&&(postedOffer(q)||!(transportQuest(q)&&q.heldCargo===q.qty))&&q.to===i&&q.g===g).reduce((sum,q)=>sum+q.qty,0);
  return {stock,target,work,accepted,open,missing:Math.max(0,target-stock),uncommitted:Math.max(0,target-stock-work-accepted)};
}
// S4-2C: live public buy order, independent of contracts and ordinary retail.
function publicPurchaseEnabled(w=s){return w?.v===6&&['bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(w.banditState?.model);}
function publicPurchaseQuote(i,g){
  if(!publicPurchaseEnabled()||!Number.isSafeInteger(i)||i<0||i>=towns.length||!validGood(g))return null;
  const d=publicDeliveryDemand(i,g),stock=s.towns[i].stock[g],
    pricePerUnit=Math.max(1,price(i,g,stock+1)-1),budget=townOperatingBudget(i).procurement,
    capacity=Math.max(0,reservedMarketCapacity(s,i,g,marketCap(g,i))-stock);
  return {remaining:Math.min(d.uncommitted,capacity),unitPrice:pricePerUnit,
    qty:Math.min(d.uncommitted,capacity,Math.floor(budget/pricePerUnit))};
}
function canPublicPurchase(n,g,source){
  if(!publicPurchaseEnabled()||!n||!(n===s.player||s.npcs.includes(n))||s.dead||
    !workTownPosition(s,n)||n===s.player&&townBlocked()||n!==s.player&&(n.npcActivity||n.personTradeRoute||contractActorHeld(n.id))||
    (n===s.player?source!=='personal':source!=='cargo'))return false;
  const q=publicPurchaseQuote(n.loc,g),held=source==='cargo'?n.cargo[g]:n[inventory(g)];
  return !!q&&q.qty>0&&Number.isSafeInteger(held)&&held>0&&Number.isSafeInteger(n.gold+q.unitPrice);
}
function settlePublicPurchase(n,g,source){
  if(!canPublicPurchase(n,g,source))return false;
  const q=publicPurchaseQuote(n.loc,g);
  if(!townMarketGood(s,n,g,source,false,1,q.unitPrice,marketCap(g,n.loc)))return false;
  trainAbility(n,'trade');
  if(n===s.player)log('journal.public-sale-own',{good:goodIds[g],price:q.unitPrice});
  else log('journal.public-sale',{who:n,good:goodIds[g],price:q.unitPrice});
  return true;
}
function sellPublicGood(g){
  if(settlePublicPurchase(s.player,g,'personal'))commit();
}
function publicDeliverySource(i,g){
  // Do not advertise exporting rations already needed by the source town.
  return Math.max(0,s.towns[i].stock[g]-marketTarget(i,g));
}
// Reference transport cost uses public road topology and ordinary walking,
// not any particular actor's wallet or private knowledge. Existing work
// and meal costs are the units; a small existing labor bonus is the margin.
function publicTransportFee(from,to){
  const stamina=lifeConfig.npcRestTarget,wage=Math.max(1,northFreightEnabled()&&to===GARRISON.loc?baseTownWorkWage(price(from,0)):Math.floor((price(from,0)+CONFIG.life.workWageExtra)/2));
  let work=lifeConfig.duration.work;
  for(let k=0;k<5;k++){
    const next=Math.ceil(lifeConfig.duration.work*100/lifeEfficiency(Math.max(0,stamina+work*lifeConfig.staminaRate.work)));
    if(next<=work)break;work=next;
  }
  const recovery=Math.ceil(Math.min(stamina,work*(-lifeConfig.staminaRate.work))/lifeConfig.staminaRate.rest);
  let best=Infinity;
  function visit(loc,st,minutes,seen){
    if(loc===to){
      const meals=roadMeals(6000,minutes),rest=Math.ceil(Math.max(0,stamina-st)/lifeConfig.staminaRate.rest);
      const fee=meals*price(from,0)+Math.ceil((minutes+rest)*wage/(work+recovery))+CONFIG.personQuest.laborBonus;
      best=Math.min(best,fee);return;
    }
    for(const next of adj(loc)){
      if(seen.has(next))continue;
      const e=roadEstimate(roadDeparture(loc,next,'steady'),st);
      const visited=new Set(seen);visited.add(next);visit(next,e.stamina,minutes+e.minutes,visited);
    }
  }
  visit(from,stamina,0,new Set([from]));return best;
}
function demandProcurementEnabled(w=s){return w?.v===6&&['bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(w.banditState?.model);}
// S4-2A: buyer-owned consignment; no commodity capital from carrier.
function transportServiceEnabled(w=s){return w?.v===6&&['bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(w.banditState?.model);}
function transportQuest(q,w=s){return transportServiceEnabled(w)&&q?.type==='delivery'&&q.transportOnly===true;}
function transportPurchaseCost(q){
  if(q.heldCargo===q.qty)return 0;
  if(!Number.isSafeInteger(q.qty)||q.qty<=0||publicDeliverySource(q.from,q.g)<q.qty)return null;
  const stock=s.towns[q.from].stock[q.g];let total=0;
  for(let k=0;k<q.qty;k++)total+=price(q.from,q.g,stock-k);
  return Number.isSafeInteger(total)&&total>0?total:null;
}
function transportDeadline(from,to){return s.day+CONFIG.quest.deliveryDays+(roadDistance(from,to)-1)*CONFIG.quest.extraRoadDays;}
// Offer reservation (from bandit-v23). A published offer already owns its cargo and
// the demand town's purchase money and fee, so the board never shows an offer
// whose goods were sold meanwhile. The purchase is paid only on acceptance.
function offerReservationEnabled(w=s){return w?.v===6&&['bandit-v23','bandit-v24'].includes(w.banditState?.model);}
function postedOffer(q,w=s){return offerReservationEnabled(w)&&q?.status==='open'&&Object.hasOwn(q,'posted');}
// Withheld cargo stays in the source warehouse and keeps using its space.
function postedSourceHeld(world,i,g){
  return offerReservationEnabled(world)?(world.quests??[]).filter(q=>postedOffer(q,world)&&q.from===i&&q.g===g).reduce((sum,q)=>sum+q.qty,0):0;
}
// The destination also keeps room from publication, so a full market never
// blocks the board. Only room: goods nobody has taken yet are not on their way,
// and counting them as arriving would make a town produce less food.
function postedRoomHeld(world,i,g,except=null){
  return offerReservationEnabled(world)?(world.quests??[]).filter(q=>q!==except&&postedOffer(q,world)&&q.to===i&&q.g===g).reduce((sum,q)=>sum+q.qty,0):0;
}
function postDeliveryOffer(q){
  const cost=transportPurchaseCost(q);if(cost===null)return false;
  const stock=s.towns[q.from].stock,total=q.reward+cost;
  if(townOperatingBudget(q.to).procurement<total||!settleAssetMoves([
    {from:townGoldCell(s.economy.accounts,q.to,'background'),to:assetCell(q,'escrow','gold',total,true),amount:total},
    {from:goodCell(stock,q.g,q.g,marketCap(q.g,q.from)),to:goodCell(q,'heldCargo',q.g,q.qty,true),amount:q.qty}]))return false;
  q.goodsCost=cost;q.origin=q.from;q.posted={notice:null};return true;
}
// Return all but keep units to the source and their share of the money.
function shrinkPostedOffer(q,keep=0){
  if(!postedOffer(q)||!Number.isSafeInteger(keep)||keep<0||keep>=q.qty)return false;
  const cost=Math.ceil(q.goodsCost*keep/q.qty),refund=keep?q.goodsCost-cost:q.escrow,units=q.qty-keep;
  const moves=[{from:goodCell(q,'heldCargo',q.g,q.qty),to:goodCell(s.towns[q.from].stock,q.g,q.g,marketCap(q.g,q.from)),amount:units}];
  if(refund)moves.push({from:goldCell(q,'escrow',q.escrow),to:townGoldCell(s.economy.accounts,q.to,'background'),amount:refund});
  if(!settleAssetMoves(moves))return false;
  if(keep){q.qty=keep;q.goodsCost=cost;}else{delete q.heldCargo;delete q.origin;delete q.posted;}
  return true;
}
function withdrawPostedOffer(q){if(!shrinkPostedOffer(q))throw Error('offer withdrawal failed');q.status='expired';}
function townDayFoodNeed(i){return Math.ceil(lifeConfig.foodConsumption[1]*CONFIG.regionalEconomy.size[i]/100)*backgroundThroughputScale(s,i);}
function nextOfferNode(){
  if(!offerReservationEnabled())return Infinity;
  return Math.min(Infinity,...s.quests.filter(q=>postedOffer(q)&&q.posted.notice&&q.posted.notice.at>s.worldMinute).map(q=>q.posted.notice.at-s.worldMinute));
}
// The source town knows its own hunger at once. A fall in remote demand is
// noticed there and reaches this board only after the shortest walk.
function settlePostedOffers(){
  if(!offerReservationEnabled())return;
  for(const q of s.quests.filter(q=>postedOffer(q))){
    if(q.g===0&&s.towns[q.from].stock[0]<townDayFoodNeed(q.from)){withdrawPostedOffer(q);continue;}
    const p=q.posted;
    if(p.notice&&p.notice.at<=s.worldMinute){
      const keep=p.notice.qty;p.notice=null;
      if(!keep){withdrawPostedOffer(q);continue;}
      if(!shrinkPostedOffer(q,keep))throw Error('offer reduction failed');
    }
    if(!p.notice){
      const need=publicDeliveryDemand(q.to,q.g,q).uncommitted;
      if(need<q.qty)p.notice={at:s.worldMinute+roadDistance(q.from,q.to)*lifeConfig.roadMinutes,qty:need};
    }
  }
}
function validPostedOffers(w){
  return w.quests.every(q=>{
    if(!Object.hasOwn(q,'posted'))return true;
    const int=x=>Number.isSafeInteger(x)&&x>=0,p=q.posted,n=p?.notice;
    return postedOffer(q,w)&&transportQuest(q,w)&&q.origin===q.from&&q.heldCargo===q.qty&&!Object.hasOwn(q,'carrier')&&
      int(q.goodsCost)&&q.goodsCost>0&&q.escrow===q.reward+q.goodsCost&&p!==null&&typeof p==='object'&&Object.keys(p).length===1&&Object.hasOwn(p,'notice')&&
      (n===null||typeof n==='object'&&Object.keys(n).length===2&&int(n.at)&&n.at>w.worldMinute&&n.at<=w.worldMinute+roadDistance(q.from,q.to)*lifeConfig.roadMinutes&&int(n.qty)&&n.qty<q.qty);
  });
}
function reserveTransport(q,n){
  if(!transportQuest(q)||!s.quests.includes(q)||!workTownPosition(s,n)||q.from!==n.loc||!canReserveTownQuest(q)||q.until<s.day)return false;
  if(postedOffer(q)){
    if(!settleAssetMoves([{from:goldCell(q,'escrow',q.escrow),to:townGoldCell(s.economy.accounts,q.from,'market'),amount:q.goodsCost}]))return false;
    delete q.posted;return true;
  }
  const cost=transportPurchaseCost(q);if(cost===null)return false;
  const accounts=s.economy.accounts,stock=s.towns[q.from].stock,payer=townGoldCell(accounts,q.to,'background');
  const moves=[{from:payer,to:assetCell(q,'escrow','gold',q.reward,true),amount:q.reward}];
  if(cost) moves.push({from:payer,to:townGoldCell(accounts,q.from,'market'),amount:cost},
    {from:goodCell(stock,q.g,q.g,reservedMarketCapacity(s,q.from,q.g,marketCap(q.g,q.from))),to:goodCell(q,'heldCargo',q.g,q.qty,true),amount:q.qty});
  if(!settleAssetMoves(moves))return false;
  if(cost){q.goodsCost=cost;q.origin=q.from;}
  return true;
}
function handoffTransport(q,n){
  if(!transportQuest(q)||!s.quests.includes(q)||q.status!=='active'||q.returning!==true||q.escrow!==0||q.heldCargo!==q.qty||
    (q.carrier===undefined?n!==s.player:q.carrier!==n.id||!s.npcs.includes(n))||!workTownPosition(s,n))return false;
  const i=n.loc;
  if(i===q.to){
    if(!settleAssetMoves([{from:goodCell(q,'heldCargo',q.g,q.qty),to:goodCell(s.towns[i].stock,q.g,q.g,reservedMarketCapacity(s,i,q.g,marketCap(q.g,i),q)),amount:q.qty}]))return false;
    delete q.heldCargo;q.status='abandoned';
  }else{
    q.from=i;q.reward=q.transportReward=publicTransportFee(i,q.to);q.until=transportDeadline(i,q.to);q.status='open';
  }
  delete q.returning;delete q.carrier;
  if(n===s.player)log('journal.cargo-returned-own',{town:townId(i)});else log('journal.cargo-returned',{who:n});
  return true;
}
function returnTransport(q){
  if(!transportQuest(q)||q.status!=='active'||q.returning||q.heldCargo!==q.qty||q.escrow!==q.reward)return false;
  if(!settleAssetMoves([{from:goldCell(q,'escrow',q.reward),to:townGoldCell(s.economy.accounts,q.to,'background'),amount:q.reward}]))return false;
  q.returning=true;
  const n=q.carrier===undefined?s.player:s.npcs.find(n=>n.id===q.carrier);
  if(n&&workTownPosition(s,n)&&!handoffTransport(q,n))throw Error('consignment handover failed');
  return true;
}
function townQuestPayer(q,w=s){return demandProcurementEnabled(w)&&q.type==='delivery'?q.to:q.from;}
function publicDeliveryTerms(from,to,g,limit){
  const stock=s.towns[from].stock[g],transportReward=publicTransportFee(from,to),
    // S4 demand town pays; older candidates retain the original source payer.
    budget=townOperatingBudget(demandProcurementEnabled()?to:from).procurement;
  for(let qty=limit;qty>0;qty--){
    if(transportServiceEnabled()){
      const goodsCost=transportPurchaseCost({from,to,g,qty});
      if(goodsCost!==null&&Number.isSafeInteger(goodsCost+transportReward)&&goodsCost+transportReward<=budget)
        return {qty,reward:transportReward,transportReward,goodsCost,payer:to,transportOnly:true};
      continue;
    }
    const unitReward=Math.max(price(from,g,stock-qty+1),price(to,g)),
      reward=transportReward+unitReward*qty;
    if(Number.isSafeInteger(reward)&&reward>0&&reward<=budget)return {qty,reward,unitReward,transportReward,...(demandProcurementEnabled()?{payer:to}:{})};
  }
  return null;
}
function publicDeliveryHasTerms(q){
  return Number.isSafeInteger(q.unitReward)&&q.unitReward>0&&Number.isSafeInteger(q.transportReward)&&q.transportReward>0&&
    q.reward===q.unitReward*q.qty+q.transportReward;
}
function validPublicDeliveryTerms(w){
  return w.quests.every(q=>{
    const enabled=demandProcurementEnabled(w),delivery=q.type==='delivery';
    if(transportServiceEnabled(w)&&delivery){
      const int=x=>Number.isSafeInteger(x)&&x>0,own=Object.hasOwn(q,'heldCargo'),origin=Object.hasOwn(q,'origin');
      if(q.transportOnly!==true||q.payer!==q.to||q.procurement!==true||Object.hasOwn(q,'unitReward')||!int(q.goodsCost)||!int(q.transportReward)||q.reward!==q.transportReward)return false;
      if(origin&&(!Number.isSafeInteger(q.origin)||q.origin<0||q.origin>=towns.length||q.origin===q.to))return false;
      if(q.status==='active'&&(!own||!origin)||own&&(!['open','active'].includes(q.status)||q.heldCargo!==q.qty||!origin)||q.status==='open'&&own!==origin)return false;
      if(Object.hasOwn(q,'returning')&&(q.status!=='active'||q.returning!==true||q.escrow!==0))return false;
      if(q.status==='active'&&!q.returning&&q.escrow!==q.reward)return false;
      if(q.status==='done'&&!origin)return false;
      return true;
    }
    if(['transportOnly','goodsCost','origin','returning'].some(k=>Object.hasOwn(q,k)))return false;
    if(enabled&&delivery){
      if(q.payer!==q.to||q.procurement!==true||!publicDeliveryHasTerms(q))return false;
      if(q.status==='active'&&q.carrier===undefined)return q.heldCargo===q.qty;
      return !Object.hasOwn(q,'heldCargo');
    }
    if(Object.hasOwn(q,'payer')||Object.hasOwn(q,'heldCargo'))return false;
    return !Object.hasOwn(q,'unitReward')&&!Object.hasOwn(q,'transportReward')||w.v===6&&delivery&&q.procurement===true&&publicDeliveryHasTerms(q);
  });
}
function publicDeliveryOfferAvailable(q){
  if(s.v!==6||!q.procurement)return true;
  if(transportQuest(q)&&q.heldCargo===q.qty)return q.status==='open';
  const d=publicDeliveryDemand(q.to,q.g,q);
  return d.uncommitted>=q.qty&&publicDeliverySource(q.from,q.g)>=q.qty;
}
function publicDeliveryLimit(from,to,g,remaining,except=null){
  return Math.max(0,Math.min(remaining,publicDeliverySource(from,g),
    reservedMarketCapacity(s,to,g,marketCap(g,to),except)-s.towns[to].stock[g]));
}
function refreshPublicDeliveryOffers(){
  if(s.v!==6)return;
  const claimed=new Map(),usedSources=new Set();
  for(const q of s.quests.filter(q=>q.type==='delivery'&&q.status==='open').sort((a,b)=>a.id-b.id)){
    if(transportQuest(q)&&q.heldCargo===q.qty){usedSources.add(q.from);continue;}
    if(offerReservationEnabled()){expireTownQuest(q);continue;}
    const key=q.to+':'+q.g,already=claimed.get(key)??0,d=publicDeliveryDemand(q.to,q.g,q);
    const limit=publicDeliveryLimit(q.from,q.to,q.g,d.uncommitted-already,q);
    if(!q.procurement||usedSources.has(q.from)||!limit){expireTownQuest(q);continue;}
    const terms=publicDeliveryTerms(q.from,q.to,q.g,limit);
    if(!terms){expireTownQuest(q);continue;}
    Object.assign(q,terms);claimed.set(key,already+q.qty);usedSources.add(q.from);
  }
}
function makeFundedDeliveryQuest(i){
  if(s.quests.some(q=>q.from===i&&q.type==='delivery'&&['open','active'].includes(q.status)))return null;
  const targets=CONFIG.quest.longDistance?towns.map((_,j)=>j).filter(j=>j!==i&&Number.isFinite(roadDistance(i,j))):adj(i),offers=[];
  for(const to of targets)for(const g of goodIds.keys()){
    const d=publicDeliveryDemand(to,g),limit=publicDeliveryLimit(i,to,g,d.uncommitted-d.open);
    if(!limit)continue;
    const terms=publicDeliveryTerms(i,to,g,limit);if(!terms)continue;
    const extra=roadDistance(i,to)-1;
    offers.push({type:'delivery',from:i,to,g,...terms,until:s.day+CONFIG.quest.deliveryDays+extra*CONFIG.quest.extraRoadDays,status:'open',procurement:true,priority:d.uncommitted/d.target});
  }
  const best=offers.sort((a,b)=>b.priority-a.priority||a.reward-b.reward||a.to-b.to||a.g-b.g)[0];
  if(!best||!Number.isSafeInteger(s.qid+1))return null;
  const {priority,...offer}=best,q={...offer,id:s.qid+1};
  if(offerReservationEnabled()&&!postDeliveryOffer(q))return null;
  s.qid++;s.quests.push(q);return q;
}
function townQuestCapacityAvailable(q){
  return s.v!==6||q.type!=='delivery'||Number.isSafeInteger(q.qty)&&q.qty>0&&s.towns[q.to].stock[q.g]+q.qty<=reservedMarketCapacity(s,q.to,q.g,marketCap(q.g,q.to),q);
}
function canReserveTownQuest(q){
  if(s.v!==6)return true;
  if(postedOffer(q))return townQuestCapacityAvailable(q);
  if(!q||q.status!=='open'||!Number.isSafeInteger(q.reward)||q.reward<=0||
    (q.escrow??0)!==0||!s.economy)return false;
  const payer=townQuestPayer(q),cell=townGoldCell(s.economy.accounts,payer,'background');
  const budget=townOperatingBudget(payer),cost=transportQuest(q)?transportPurchaseCost(q):0;
  return cost!==null&&!!cell&&!!budget&&(q.type==='hunt'?budget.defense:budget.procurement)>=q.reward+cost&&townQuestCapacityAvailable(q)&&publicDeliveryOfferAvailable(q);
}
function reserveTownQuest(q){
  if(s.v!==6)return true;
  if(!canReserveTownQuest(q)||demandProcurementEnabled()&&q.type==='delivery')return false;
  return settleAssetMoves([{from:townGoldCell(s.economy.accounts,townQuestPayer(q),'background'),
    to:assetCell(q,'escrow','gold',q.reward,true),amount:q.reward}]);
}
// Self-funded cargo purchase or explicitly supplied personal goods. Lock the
// physical cargo separately from personal rations; return it to the carrier
// on cancellation, never teleport it to the source or refund a completed sale.
function playerProcurementCost(q){
  if(!demandProcurementEnabled()||q.type!=='delivery'||q.status!=='open'||!Number.isSafeInteger(q.qty)||q.qty<=0||q.qty>publicDeliverySource(q.from,q.g))return null;
  const stock=s.towns[q.from].stock[q.g];let cost=0;
  for(let k=0;k<q.qty;k++)cost+=price(q.from,q.g,stock-k);
  return Number.isSafeInteger(cost)&&cost>0?cost:null;
}
function reservePlayerProcurement(q,own=false){
  if(transportQuest(q))return reserveTransport(q,s.player);
  if(!demandProcurementEnabled()||q.type!=='delivery'||q.payer!==q.to||!s.quests.includes(q)||!workTownPosition(s,s.player)||s.player.loc!==q.from||!canReserveTownQuest(q))return false;
  const p=s.player,cost=playerProcurementCost(q);if(!own&&(cost===null||p.gold<cost)||own&&p[inventory(q.g)]<q.qty)return false;
  const accounts=s.economy.accounts,stock=s.towns[q.from].stock;
  const moves=[{from:townGoldCell(accounts,q.to,'background'),to:assetCell(q,'escrow','gold',q.reward,true),amount:q.reward},
    {from:own?goodCell(p,inventory(q.g),q.g):goodCell(stock,q.g,q.g,reservedMarketCapacity(s,q.from,q.g,marketCap(q.g,q.from))),to:goodCell(q,'heldCargo',q.g,q.qty,true),amount:q.qty}];
  if(!own)moves.push({from:goldCell(p),to:townGoldCell(accounts,q.from,'market'),amount:cost});
  return settleAssetMoves(moves);
}
function refundTownQuest(q){
  if(transportQuest(q)&&q.status==='active')return returnTransport(q);
  if(s.v!==6||q.status==='open'&&!q.escrow)return true;
  if(q.status!=='active'||q.escrow!==q.reward||!s.economy)return false;
  const moves=[{from:goldCell(q,'escrow',q.reward),to:townGoldCell(s.economy.accounts,townQuestPayer(q),'background'),amount:q.reward}];
  if(demandProcurementEnabled()&&q.type==='delivery'&&q.carrier===undefined){
    if(q.heldCargo!==q.qty)return false;
    moves.push({from:goodCell(q,'heldCargo',q.g,q.qty),to:goodCell(s.player,inventory(q.g),q.g),amount:q.qty});
  }
  if(!settleAssetMoves(moves))return false;
  if(Object.hasOwn(q,'heldCargo'))delete q.heldCargo;
  return true;
}
function expireTownQuest(q){
  if(postedOffer(q)){withdrawPostedOffer(q);return;}
  if(transportQuest(q)&&q.heldCargo===q.qty){
    if(q.status==='open'){q.until=transportDeadline(q.from,q.to);return;}
    if(q.status==='active'){if(!q.returning&&!returnTransport(q))throw Error('transport expiry failed');return;}
  }
  if(!refundTownQuest(q))throw Error('town quest refund failed');
  if(q.carrier!==undefined){const n=contractActor(q.carrier);if(n)log('journal.public-expired',{who:n,quest:questValue(q)});delete q.carrier;}
  q.status='expired';
}
function settleTownQuestReward(q,actor){
  if(s.v!==6||!s.economy||!s.quests.includes(q)||q.status!=='active'||q.escrow!==q.reward||
    (q.carrier===undefined?actor!==s.player:!s.npcs.includes(actor)||q.carrier!==actor.id||!workTownPosition(s,actor))||q.to!==actor.loc||q.until<s.day)return false;
  if(transportQuest(q)){
    if(q.returning||q.heldCargo!==q.qty||!workTownPosition(s,actor))return false;
    if(!settleAssetMoves([{from:goldCell(q,'escrow',q.reward),to:goldCell(actor),amount:q.reward},{from:goodCell(q,'heldCargo',q.g,q.qty),to:goodCell(s.towns[q.to].stock,q.g,q.g,reservedMarketCapacity(s,q.to,q.g,marketCap(q.g,q.to),q)),amount:q.qty}]))return false;
    delete q.heldCargo;return true;
  }
  const moves=[{from:goldCell(q,'escrow',q.reward),to:goldCell(actor),amount:q.reward}];
  if(q.type==='delivery'){
    if(demandProcurementEnabled()&&actor===s.player&&q.heldCargo!==q.qty)return false;
    moves.push({from:actor===s.player?(demandProcurementEnabled()?goodCell(q,'heldCargo',q.g,q.qty):goodCell(actor,inventory(q.g),q.g)):goodCell(actor.cargo,q.g,q.g),
      to:goodCell(s.towns[q.to].stock,q.g,q.g,reservedMarketCapacity(s,q.to,q.g,marketCap(q.g,q.to),q)),amount:q.qty});
  }else if(q.type!=='hunt'||!q.done||actor!==s.player)return false;
  if(!settleAssetMoves(moves))return false;
  if(actor!==s.player)cargoCostRemove(s,actor,q.g,q.qty);
  if(Object.hasOwn(q,'heldCargo'))delete q.heldCargo;
  return true;
}

// Evaluate a locally advertised delivery using actual purchase prices and
// known roads only. Initial option: market surplus, empty cargo, walking.
function publicDeliveryRoutes(n,to,deadline){
  const plans=[],stats=actorRoadStats(n),known=n.placeKnowledge?.routes??[];
  function visit(loc,stamina,satiety,food,minutes,meals,legs,seen){
    if(s.worldMinute+minutes>deadline)return;
    if(loc===to){
      const trip={minutes,meals,stamina,legs};
      plans.push({...trip,...merchantTravelCost(n,trip)});return;
    }
    for(const next of adj(loc)){
      const r=roadBetween(loc,next);
      if(seen.has(next)||!known.includes(r.id))continue;
      for(const mode of ROAD_MODES){
        if(mode==='carriage')continue;
        const e=roadEstimate(roadDeparture(loc,next,mode),stamina,...stats);
        if(!Number.isFinite(e.minutes)||e.minutes<=0)continue;
        const used=roadMeals(satiety,e.minutes);
        if(used>food)continue;
        const visited=new Set(seen);visited.add(next);
        visit(next,e.stamina,clamp(satiety-e.minutes*lifeConfig.hungerPerMinute+used*lifeConfig.mealGain,0,6000),
          food-used,minutes+e.minutes,meals+used,[...legs,{from:loc,to:next,mode,minutes:e.minutes}],visited);
      }
    }
  }
  visit(n.loc,n.stamina,n.satiety,personalFood(n),0,0,[],new Set([n.loc]));
  return plans;
}
function publicDeliveryNpcPlan(q,n){
  if(s.v!==6||!minuteNpcEnabled()||!q||!s.quests.includes(q)||q.type!=='delivery'||q.procurement!==true||
    q.status!=='open'||q.until<s.day||q.from!==n?.loc||q.to===n.loc||
    !Number.isSafeInteger(q.qty)||q.qty<=0||!Number.isSafeInteger(q.reward)||q.reward<=0||
    !s.npcs.includes(n)||!workTownPosition(s,n)||n.npcActivity||n.personTradeRoute||
    contractActorHeld(n.id)||!contractOpenActor(n)||n.cargo.some(Boolean)||
    personalFood(n)<lifeConfig.npcBuyBelow||n.stamina<lifeConfig.npcRestBelow||
    (!transportQuest(q)||q.heldCargo!==q.qty)&&publicDeliverySource(n.loc,q.g)<1)return null;
  if(transportQuest(q)){
    if(!canReserveTownQuest(q))return null;
    const deadline=Math.min((q.until+1)*MINUTES_PER_DAY-1,isVisitor(n)?n.visitorUntil*MINUTES_PER_DAY-1:Infinity);
    const plans=publicDeliveryRoutes(n,q.to,deadline).map(trip=>({kind:'public',questId:q.id,g:q.g,to:q.to,qty:q.qty,cost:0,revenue:q.reward,net:q.reward-trip.mealCost-trip.timeCost,...trip})).filter(p=>p.net>0);
    return plans.sort((a,b)=>b.net-a.net||a.minutes-b.minutes)[0]??null;
  }
  const i=n.loc,stock=s.towns[i].stock[q.g],sources=[],flexible=publicDeliveryHasTerms(q);
  const limit=Math.min(q.qty,publicDeliverySource(i,q.g));
  if(!flexible&&limit<q.qty)return null;
  const deadline=Math.min((q.until+1)*MINUTES_PER_DAY-1,isVisitor(n)?n.visitorUntil*MINUTES_PER_DAY-1:Infinity);
  const routes=publicDeliveryRoutes(n,q.to,deadline);
  if(!routes.length)return null;
  let cost=0,best=null;
  for(let qty=1;qty<=limit;qty++){
    const unit=price(i,q.g,stock-qty+1);cost+=unit;
    sources.push({market:true,order:qty-1,cost:unit});
    if(!flexible&&qty!==q.qty)continue;
    const reward=flexible?q.transportReward+q.unitReward*qty:q.reward;
    if(!Number.isSafeInteger(cost)||cost>=reward||demandProcurementEnabled()&&!canReserveTownQuest({...q,qty,reward}))continue;
    // Actual solvency and capacity are checked at acceptance as well.
    for(const trip of routes){
      const reserve=Math.max(personReserve(n),Math.max(0,lifeConfig.npcBuyBelow-(personalFood(n)-trip.meals))*price(i,0));
      if(n.gold-cost<reserve||!townCashAvailable(s,i,n,'market',true,cost,reserve))continue;
      const net=reward-cost-trip.mealCost-trip.timeCost;
      if(net<=0)continue;
      const plan={kind:'public',questId:q.id,g:q.g,to:q.to,qty,cost,revenue:reward,net,reserve,sources:sources.slice(),...trip};
      if(!best||net>best.net||net===best.net&&(plan.minutes<best.minutes||plan.minutes===best.minutes&&plan.qty>best.qty))best=plan;
    }
  }
  return best;
}
function npcProcurementOpportunity(n){
  if(s.v!==6||!s.npcs.includes(n)||!workTownPosition(s,n)||n.npcActivity||n.personTradeRoute||contractActorHeld(n.id))return null;
  const choices=s.quests.map(q=>publicDeliveryNpcPlan(q,n)).filter(Boolean);
  if(CONFIG.personQuest.enabled)for(const q of personalQuests()){
    const p=contractNpcPlan(q,n);
    if(p)choices.push({...p,action:p.kind,kind:'personal',questId:q.id});
  }
  if(CONFIG.personTrade.enabled&&n.role==='merchant')for(const g of goodIds.keys()){
    for(const p of merchantMarketPlans(n,g,null,true))choices.push({...p,kind:'trade'});
  }
  return choices.sort((a,b)=>b.net-a.net||(a.minutes??Infinity)-(b.minutes??Infinity)||
    (a.kind<b.kind?-1:a.kind>b.kind?1:0)||(a.questId??0)-(b.questId??0)||(a.to??0)-(b.to??0))[0]??null;
}

function npcPublicDelivery(w,id){
  return w.v===6?(w.quests??[]).find(q=>q.status==='active'&&q.carrier===id)??null:null;
}
function playerTownQuest(q){return q.status==='active'&&q.carrier===undefined;}
function validNpcPublicDeliveries(w){
  const seen=new Set();
  for(const q of w.quests){
    if(!Object.hasOwn(q,'carrier'))continue;
    const n=w.npcs.find(n=>n.id===q.carrier);
    if(w.v!==6||q.status!=='active'||q.type!=='delivery'||q.procurement!==true||
      !Number.isSafeInteger(q.carrier)||!n||seen.has(n.id)||(transportQuest(q,w)?q.heldCargo!==q.qty:n.cargo[q.g]<q.qty)||
      n.personTradeRoute||personalQuests(w).some(p=>p.carrier===n.id||p.carrier!==null&&p.issuer===n.id&&p.kind==='cargo'))return false;
    seen.add(n.id);
  }
  return true;
}
// Reserve reward and buy cargo atomically, before spending travel time.
function acceptNpcPublicDelivery(q,n){
  const p=publicDeliveryNpcPlan(q,n);
  if(!p||!Number.isSafeInteger(n.gold-p.cost+p.revenue))return false;
  if(transportQuest(q)){
    if(!reserveTransport(q,n))return false;
    q.carrier=n.id;q.status='active';log('journal.public-delivery',{who:n,quest:questValue(q)});return true;
  }
  const terms={...q,qty:p.qty,reward:p.revenue};
  if(!canReserveTownQuest(terms))return false;
  const stock=s.towns[q.from].stock,accounts=s.economy.accounts;
  const moves=[{from:townGoldCell(accounts,townQuestPayer(q),'background'),to:assetCell(q,'escrow','gold',p.revenue,true),amount:p.revenue},
    {from:goldCell(n),to:townGoldCell(accounts,q.from,'market'),amount:p.cost},
    {from:goodCell(stock,q.g,q.g,reservedMarketCapacity(s,q.from,q.g,marketCap(q.g,q.from))),to:goodCell(n.cargo,q.g,q.g),amount:p.qty}];
  if(!settleAssetMoves(moves))return false;
  for(const o of p.sources){cargoCostAdd(s,n,q.g,1,o.cost);trainAbility(n,'trade');}
  q.qty=p.qty;q.reward=p.revenue;q.carrier=n.id;q.status='active';
  log('journal.public-accepted',{who:n,quest:questValue(q),good:goodIds[q.g],qty:q.qty,cost:p.cost});
  return true;
}
function finishNpcPublicDelivery(n){
  const q=npcPublicDelivery(s,n.id);
  if(!q||!settleTownQuestReward(q,n))return false;
  q.status='done';delete q.carrier;n.action={id:'done-public'};
  log('journal.public-done',{who:n,quest:questValue(q),reward:q.reward});
  return true;
}
function npcPublicDeliveryStep(n){
  const q=npcPublicDelivery(s,n.id);if(!q||!workTownPosition(s,n)||n.npcActivity)return false;
  if(transportQuest(q)&&q.returning)return handoffTransport(q,n);
  if(finishNpcPublicDelivery(n))return true;
  if(n.loc===q.to)return false;
  const routes=publicDeliveryRoutes(n,q.to,(q.until+1)*MINUTES_PER_DAY-1).sort((a,b)=>
    a.mealCost+a.timeCost-b.mealCost-b.timeCost||a.minutes-b.minutes||a.legs.length-b.legs.length);
  const leg=routes[0]?.legs[0];
  return !!leg&&startNpcTravel(n,leg.to,'public-quest',{profit:0,mode:leg.mode});
}
