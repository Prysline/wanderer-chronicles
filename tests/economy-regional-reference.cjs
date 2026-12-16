'use strict';
// Manual frozen observation, not a live save or release acceptance.
const fs=require('node:fs'),crypto=require('node:crypto');
const [file,output]=process.argv.slice(2);
if(!file||!output)throw Error('usage: node tests/economy-regional-reference.cjs reference.html output.json');
const bytes=fs.readFileSync(file),blob=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
if(blob!=='dda0b4816fb9f947ff14d3de33dc91b78da398a2')throw Error('Wrong fixed reference HTML');
const source=bytes.toString('utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const rep=(s,a,b)=>{if(s.split(a).length!==2)throw Error("variant anchor");return s.replace(a,b)};
const variant=(s,name)=>{if(name==="sameWholesalePrice"||name==="combined")s=rep(s,"buy=base,sell=Math.max(1,base-CONFIG.market.spread);","buy=base,sell=base;");if(name==="oneDaySupplyBuffer"||name==="combined")s=rep(s,"marketCap(g,i,world),marketTarget(i,g,world));","marketCap(g,i,world),Math.min(marketCap(g,i,world),marketTarget(i,g,world)+scaled(production)));");return s};
function regionalObservation(seed,days){
  commit=()=>{};newGame('區域市場觀測',String(seed));s.v=6;
  if(!initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)))throw Error('opening');
  let zeroBackground=0,foodEmpty=0,herbFull=0,unpaid=0;
  const minimum=towns.map(()=>Infinity),empty=towns.map(()=>0);
  for(let d=0;d<days;d++){
    advanceWorldDay();if(!valid(s,6))throw Error('invalid '+d);
    for(let i=0;i<towns.length;i++){
      const a=s.economy.accounts[i];minimum[i]=Math.min(minimum[i],a.backgroundGold);
      if(!a.backgroundGold){zeroBackground++;empty[i]++;}
      if(!s.towns[i].stock[0])foodEmpty++;
      if(s.towns[i].stock[1]===marketCap(1,i))herbFull++;
      if(!payableWorkSlots(i))unpaid++;
    }
  }
  return {seed,...(days===90?{days}:{}),zeroBackground,foodEmpty,herbFull,unpaid,
    lowFood:s.npcs.filter(n=>!isVisitor(n)&&personalFood(n)<3).length,
    residentGold:s.npcs.filter(n=>!isVisitor(n)).reduce((a,n)=>a+n.gold,0),
    background:s.economy.accounts.reduce((a,x)=>a+x.backgroundGold,0),market:s.economy.accounts.reduce((a,x)=>a+x.marketGold,0),
    accounts:s.economy.accounts,...(days===90?{minimum,empty}:{}),ledger:s.economy.ledger};
}
const run=(source,seed,days)=>new Function('document','localStorage','confirm','alert','seed','days',source+'\n'+regionalObservation.toString()+'\nreturn regionalObservation(seed,days);')({getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{},seed,days);
const seeds=[1,42,12345,20261208,4294967295];
const results30=['regional','sameWholesalePrice','oneDaySupplyBuffer','combined'].map(name=>({name,runs:seeds.map(seed=>run(variant(source,name),seed,30))}));
const results90=['sameWholesalePrice','combined'].map(name=>({name,runs:seeds.map(seed=>run(variant(source,name),seed,90))}));
fs.writeFileSync(output,JSON.stringify({referenceCommit:'2323a3dc3ddd06de8008a8e6acdc8fe1ed0d4fb4',htmlBlob:blob,results30,results90},null,2)+'\n');
console.log('PASS: 600 30-day and 900 90-day strict funded-candidate observation days');
