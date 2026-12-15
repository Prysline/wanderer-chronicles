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

// Five distinct market/background wallets. No default funding, implicit creation,
// migration or global state lookup. Caller supplies the opening balances explicitly.
function validTownAccounts(accounts){
  return Array.isArray(accounts)&&accounts.length===towns.length&&
    new Set(accounts).size===accounts.length&&accounts.every(a=>a&&typeof a==='object'&&!Array.isArray(a)&&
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
    !(holding.holder===actor||Array.isArray(actor.cargo)&&holding.holder===actor.cargo)||
    typeof buy!=='boolean'||!integer(qty)||!qty||!integer(unitPrice)||!unitPrice||
    !integer(capacity)||!integer(reserve)||!integer(qty*unitPrice))return false;
  const amount=qty*unitPrice,person=goldCell(actor),stock=goodCell(t.stock,g,g,capacity);
  if(buy&&(!integer(actor.gold)||actor.gold-amount<reserve))return false;
  return settleAssetMoves(buy?
    [{from:person,to:wallet,amount},{from:stock,to:holding,amount:qty}]:
    [{from:wallet,to:person,amount},{from:holding,to:stock,amount:qty}]);
}
