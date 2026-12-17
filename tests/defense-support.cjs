'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testDefenseSupport(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('S4-2B 國防','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,'bandit-v10'));
  assert(valid(s,6,'bandit-v10'));assert(!valid(s,6,'bandit-v9'));assert.equal(defenseSupportQuote().period,3);assert.equal(defenseSupportQuote().wages,21);assert.equal(defenseSupportQuote().rations,40);assert.equal(defenseSupportQuote().amount,61);assert.equal(defenseSupportTotal(s),0n);
  const initial=JSON.stringify(s),i=GARRISON.loc;
  assert.equal(defenseSupportDue(s,i),0);assert(!advanceExternalEconomy(s,[100,100,100,100,100]));assert.equal(JSON.stringify(s),initial);
  const minute=s.worldMinute;s.worldMinute=minute+3*MINUTES_PER_DAY;assert.equal(defenseSupportDue(s,i),61);assert.equal(defenseSupportDue(s,0),0);
  const cash=s.economy.accounts[i].gold,danger=s.towns[i].danger;
  s.economy.accounts[i].gold=0;s.towns[i].danger=0;assert.equal(defenseSupportDue(s,i),61);assert.equal(externalTownPlan(s,i,50).grant,61);
  s.economy.accounts[i].gold=cash+10000;s.towns[i].danger=5;assert.equal(defenseSupportDue(s,i),61);assert.equal(externalTownPlan(s,i,100).grant,61);assert.equal(externalTownPlan(s,0,100).grant,0);
  s.economy.accounts[i].gold=cash;s.towns[i].danger=danger;s.worldMinute=minute;assert.equal(JSON.stringify(s),initial);
  for(let d=1;d<=9;d++){
    advanceWorldDay();assert(valid(s,6,'bandit-v10'),'day '+s.day);assert.equal(defenseSupportTotal(s),BigInt(Math.floor(d/3)*61));
    const l=s.economy.ledger;assert.equal(economyGoldTotal(s,s.economy.accounts),BigInt(l.opening)+BigInt(l.visitorIn)+BigInt(l.lootIn)-BigInt(l.visitorOut)+externalNetGold(s));
    if(d===3){const snap=JSON.stringify(s);assert(!advanceExternalEconomy(s,[100,100,100,100,100]));assert.equal(JSON.stringify(s),snap);s=hydrateJourney(JSON.parse(snap));assert.equal(JSON.stringify(s),snap);}
  }
  const snap=JSON.stringify(s),bad=JSON.parse(snap);bad.externalEconomy.defenseSupport='184';assert(!valid(bad,6,'bandit-v10'));delete bad.externalEconomy.defenseSupport;assert(!valid(bad,6,'bandit-v10'));
  const bad2=JSON.parse(snap);bad2.externalEconomy.defenseSupport='0183';assert(!valid(bad2,6,'bandit-v10'));
  s=hydrateJourney(JSON.parse(initial));s.worldMinute=minute+3*MINUTES_PER_DAY;
  const yes=externalTownPlan(s,i,100);s.banditState.model='bandit-v9';const no=externalTownPlan(s,i,100);
  assert.equal(yes.gold-no.gold,61);assert.deepEqual(yes.stock,no.stock);assert.deepEqual(yes.row,no.row);
  s=hydrateJourney(JSON.parse(initial));assert(externalEconomyPanel().indexOf('國防撥款')<0);s.player.loc=i;observePlace(s,s.player,'town-'+i);reconcileLifeProgress();assert(externalEconomyPanel().includes('每 3 日 61 G'));
}
function runProcurement(assert,seed,days,model,reload=false){commit=()=>{};render=()=>{};save=()=>{};newGame('S4 對照',String(seed));s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,model));for(let d=0;d<days;d++){advanceWorldDay();assert(valid(s,6,model),'invalid '+model+' '+seed+' '+s.day);for(let i=0;i<towns.length;i++){const b=townOperatingBudget(i);assert(b.reserve+b.available===b.gold&&b.available>=0);}if(reload&&d===Math.floor(days/2))s=hydrateJourney(JSON.parse(JSON.stringify(s)));}return {state:JSON.stringify(s),stats:{seed,days,funds:s.economy.accounts.map(a=>a.gold),stocks:s.towns.map(t=>t.stock.slice()),net:String(externalNetGold(s))}};}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testDefenseSupport.toString()+'\nreturn testDefenseSupport(assert);')(...args,assert);
const run=new Function('document','localStorage','confirm','alert','assert','seed','days','model','reload',source+'\n'+runProcurement.toString()+'\nreturn runProcurement(assert,seed,days,model,reload);');
for(const seed of [1,42,12345,20261208,4294967295]){const a=run(...args,assert,seed,Number(process.argv[2]||30),'bandit-v10',false),b=run(...args,assert,seed,Number(process.argv[2]||30),'bandit-v10',true);assert.equal(a.state,b.state);console.log(JSON.stringify(a.stats));}
