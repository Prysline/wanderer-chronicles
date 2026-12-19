'use strict';
// Frozen funded candidate observation; not the current game acceptance runner.
const fs=require('node:fs'),crypto=require('node:crypto');
const [file,output]=process.argv.slice(2);
if(!file||!output)throw Error('usage: node tests/economy-funded-reference.cjs reference.html output.json');
const bytes=fs.readFileSync(file),blob=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
if(blob!=='b6009581fa0616a99ab7f9fb6ece0620001c935c')throw Error('Wrong fixed reference HTML');
const source=bytes.toString('utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function observeFundedReference(seed,days,quest=false){
  commit=()=>{};newGame('有限資金整體觀測',String(seed));s.v=6;
  if(!initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)))throw Error('opening');
  const initial=economyGoldTotal(s,s.economy.accounts);
  let accepted=null;
  if(quest){const q=s.quests.find(q=>q.from===0&&q.type==='delivery');accept(q.id);if(q.status!=='active'||q.escrow!==q.reward)throw Error('accept');accepted=q;}
  let checked=0,zeroMarket=0,zeroBackground=0,minCash=Infinity,foodEmpty=Array(towns.length).fill(0),herbFull=Array(towns.length).fill(0);
  for(let d=0;d<days;d++){
    advanceWorldDay();
    if(!validEconomyState(s))throw Error('money invariant seed '+seed+' day '+(d+1));
    const legacy=JSON.parse(JSON.stringify(s));legacy.v=5;delete legacy.economy;
    if(!valid(legacy))throw Error('structure seed '+seed+' day '+(d+1));
    checked++;
    for(let i=0;i<towns.length;i++){
      const a=s.economy.accounts[i];minCash=Math.min(minCash,a.marketGold,a.backgroundGold);
      if(!a.marketGold)zeroMarket++;if(!a.backgroundGold)zeroBackground++;
      if(!s.towns[i].stock[0])foodEmpty[i]++;
      if(s.towns[i].stock[1]===marketCap(1))herbFull[i]++;
    }
  }
  if(accepted&&(accepted.status!=='expired'||accepted.escrow!==0))throw Error('actual expiration failed');
  return {seed,days:checked,initial:String(initial),final:String(economyGoldTotal(s,s.economy.accounts)),ledger:s.economy.ledger,
    minCash,zeroMarket,zeroBackground,foodEmpty,herbFull,residentGold:s.npcs.filter(n=>!isVisitor(n)).reduce((a,n)=>a+n.gold,0),
    lowGold:s.npcs.filter(n=>!isVisitor(n)&&n.gold<5).length,lowFood:s.npcs.filter(n=>!isVisitor(n)&&personalFood(n)<3).length,
    accounts:s.economy.accounts,stock:s.towns.map(t=>t.stock),...(accepted?{expiredQuest:{id:accepted.id,status:accepted.status,escrow:accepted.escrow}}:{})};
}
const run=(seed,days,quest=false)=>new Function('document','localStorage','confirm','alert','seed','days','quest',source+'\n'+observeFundedReference.toString()+'\nreturn observeFundedReference(seed,days,quest);')({getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{},seed,days,quest);
const report={referenceCommit:'26997f0bf51a6289871424fd23631a3c166a6bcd',htmlBlob:blob,scope:"Funded v6 candidate, old market capacities/prices and existing quest generation; legacy structural validation plus independent economy invariant, not official v6 save validation",runs:[1,42,12345,20261208,4294967295].map(seed=>run(seed,30)),expiry:run(42,15,true)};
fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log('PASS: 150 funded observation days plus 15-day actual expiry scenario');
