'use strict';
// Current release model, not the historical v5 compatibility fixture.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const days=Number(process.argv[2]||7);
const seeds=[1,42,12345,20261208,4294967295,...(days===30?[77777,20261217,314159265]:[])];
const tail=`
render=()=>{};newGame('正式模型驗收',String(seed));
assert.equal(KEY,'wanderer_sandbox_v6');assert.equal(s.v,6);assert.equal(s.worldModel,RELEASE_MODEL);assert(!Object.hasOwn(s.banditState,'model'));assert.equal(RELEASE_MODEL,'world-v28');
assert(validRelease(s));assert.equal(localStorage.getItem('wanderer_sandbox_v5'),'legacy');
assert.deepEqual(JSON.parse(localStorage.getItem(KEY)),JSON.parse(JSON.stringify(s)));
assert.equal(validRelease({...s,v:5}),false);assert.equal(validRelease({...s,worldModel:'bandit-v17'}),false);
{const {worldModel,...old}=s,v24={...old,banditState:{model:'bandit-v24',...s.banditState}};assert.equal(validRelease(v24),false);assert.deepEqual(upgradeRelease(v24),v24);
assert.equal(validRelease({...s,banditState:{...s.banditState,model:RELEASE_MODEL}}),false);assert.equal(validRelease({...old,banditState:{model:RELEASE_MODEL,...s.banditState}}),false);}
assert.deepEqual(towns.map((_,i)=>backgroundThroughputScale(s,i)),[1,1,1,2,1]);assert.equal(marketVolumeScale(s),2);
assert(livelihoodWageEnabled(s)&&livelihoodServiceEnabled(s)&&publicPurchaseEnabled(s)&&transportServiceEnabled(s)&&defenseSupportEnabled(s));
assert(!northFreightEnabled(s)&&!northHerbFallback(s,4,1)&&!livelihoodSaleEnabled(s));
commit=()=>{};
const observations={empty:towns.map(()=>goodIds.map(()=>0)),noBudget:towns.map(()=>0),lowCash:{},lowFood:{},actions:{}};
for(let d=0;d<days;d++){
 advanceWorldDay();assert(validRelease(s),'invalid day '+d);
 for(let i=0;i<towns.length;i++){const b=townOperatingBudget(i);assert.equal(b.reserve+b.available,b.gold);assert(b.available>=0);observations.noBudget[i]+=Number(b.available===0);for(let g=0;g<goodIds.length;g++)observations.empty[i][g]+=Number(s.towns[i].stock[g]===0);}
 for(const n of s.npcs){observations.lowCash[n.role]=(observations.lowCash[n.role]||0)+Number(n.gold<5);observations.lowFood[n.role]=(observations.lowFood[n.role]||0)+Number((n.food??0)<3);const k=n.role+':'+n.action.id;observations.actions[k]=(observations.actions[k]||0)+1;}
 if(d===Math.floor(days/2)){const saved=JSON.stringify(s);s=hydrateJourney(JSON.parse(saved));assert.equal(JSON.stringify(s),saved);}
}
assert.equal(Number(defenseSupportTotal(s)),Math.floor(days/3)*110);
return {seed,days,day:s.day,funds:s.economy.accounts.map(a=>a.gold),stocks:s.towns.map(t=>t.stock),external:s.externalEconomy,ledger:s.economy.ledger,observations};
`;
const runs=[];
for(const seed of seeds){
 const mem=new Map([['wanderer_sandbox_v5','legacy']]);
 const run=new Function('document','localStorage','confirm','alert','assert','seed','days',source+tail);
 const result=run({getElementById:()=>({innerHTML:''})},{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)},()=>true,()=>{},assert,seed,days);
 runs.push(result);console.log('PASS v6 selected release',seed,days,result.funds);
}
if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify({model:'world-v28',days,seeds,runs},null,2)+'\n');
