'use strict';
// Current release model, not the historical v5 compatibility fixture.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const days=Number(process.argv[2]||7);
const tail=`
render=()=>{};newGame('正式模型驗收',String(seed));
assert.equal(KEY,'wanderer_sandbox_v6');assert.equal(s.v,6);assert.equal(s.banditState.model,RELEASE_MODEL);assert.equal(RELEASE_MODEL,'bandit-v22');
assert(validRelease(s));assert.equal(localStorage.getItem('wanderer_sandbox_v5'),'legacy');
assert.deepEqual(JSON.parse(localStorage.getItem(KEY)),JSON.parse(JSON.stringify(s)));
assert.equal(validRelease({...s,v:5}),false);assert.equal(validRelease({...s,banditState:{...s.banditState,model:'bandit-v17'}}),false);
assert.deepEqual(towns.map((_,i)=>backgroundThroughputScale(s,i)),[1,1,1,2,1]);assert.equal(marketVolumeScale(s),2);
assert(livelihoodWageEnabled(s)&&livelihoodServiceEnabled(s)&&publicPurchaseEnabled(s)&&transportServiceEnabled(s)&&defenseSupportEnabled(s));
assert(!northFreightEnabled(s)&&!northHerbFallback(s,4,1)&&!livelihoodSaleEnabled(s));
commit=()=>{};for(let d=0;d<days;d++){advanceWorldDay();assert(validRelease(s),'invalid day '+d);if(d===Math.floor(days/2))s=hydrateJourney(JSON.parse(JSON.stringify(s)));}
assert.equal(Number(defenseSupportTotal(s)),Math.floor(days/3)*61);return {seed,days,day:s.day,funds:s.economy.accounts.map(a=>a.gold),state:JSON.stringify(s)};
`;
for(const seed of [1,42,12345,20261208,4294967295]){
 const mem=new Map([['wanderer_sandbox_v5','legacy']]);
 const run=new Function('document','localStorage','confirm','alert','assert','seed','days',source+tail);
 const result=run({getElementById:()=>({innerHTML:''})},{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)},()=>true,()=>{},assert,seed,days);
 console.log('PASS v6 selected release',seed,days,result.funds);
}
