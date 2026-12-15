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
