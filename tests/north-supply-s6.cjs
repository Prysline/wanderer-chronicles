'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testNorthSupply(assert){
 commit=()=>{};render=()=>{};save=()=>{};
 const init=model=>{newGame('S6 north','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,model));assert(valid(s,6,model));};
 for(const [baseline,model,scale] of [['bandit-v16','bandit-v19',1],['bandit-v18','bandit-v20',2],['bandit-v16','bandit-v21',1]]){
  init(baseline);const before=JSON.stringify(s.economy),stocks=JSON.stringify(s.towns.map(t=>t.stock)),fees=towns.map((_,i)=>towns.map((_,j)=>publicTransportFee(i,j))),grant=defenseSupportQuote().amount;
  init(model);assert.equal(JSON.stringify(s.economy),before);assert.equal(JSON.stringify(s.towns.map(t=>t.stock)),stocks);assert.equal(defenseSupportQuote().amount,grant);assert.equal(marketVolumeScale(),scale);assert.equal(backgroundThroughputScale(),scale);assert(livelihoodServiceEnabled());assert(livelihoodWageEnabled());assert(!livelihoodSaleEnabled());
  for(let i=0;i<towns.length;i++)for(let j=0;j<towns.length;j++)if(i!==j){const fee=publicTransportFee(i,j);if(j===GARRISON.loc)assert(fee>=fees[i][j]);else assert.equal(fee,fees[i][j]);}
  const i=GARRISON.loc,t=s.towns[i],a=s.economy.accounts[i];t.stock[1]=0;const balance=a.gold;const plan=externalTownPlan(s,i,100);assert(plan);const fallback=model==='bandit-v21';assert.equal(plan.row.imports[1],fallback?2:1);assert.equal(plan.row.importGold[1],plan.row.imports[1]*externalUnitPrice(i,1,true));assert.equal(a.gold,balance);
  assert.equal(externalTownPlan(s,i,50).row.imports[1],1);
  t.stock[1]=fallback?6:marketTarget(i,1);assert.equal(externalTownPlan(s,i,100).row.imports[1],0);
  t.stock[1]=4;if(fallback)assert.equal(externalTownPlan(s,i,100).row.imports[1],2);
  a.gold=0;t.stock[0]=0;t.stock[1]=0;assert.equal(externalTownPlan(s,i,100).row.imports[1],0);a.gold=balance;
  for(let j=0;j<towns.length;j++)for(const g of [0,1])assert.equal(externalImportLimit(s,j,g),CONFIG.externalEconomy.imports[j][g]+Number(fallback&&j===i&&g===1));
  const state=JSON.stringify(s);assert.equal(JSON.stringify(hydrateJourney(JSON.parse(state))),state);
  for(let day=0;day<3;day++){advanceWorldDay();assert(valid(s,6,model));}
 }
}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testNorthSupply.toString()+'\nreturn testNorthSupply(assert);')(...args,assert);
console.log('PASS S6 northern supply candidates');
