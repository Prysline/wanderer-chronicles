'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testLivelihood(assert){
 commit=()=>{};render=()=>{};save=()=>{};newGame('S5-A','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,'bandit-v12'));assert(valid(s,6,'bandit-v12'));assert(!valid(s,6,'bandit-v11'));
 const n=s.npcs.find(x=>x.role==='hunter'),i=n.loc,g=1;n.food=npcFoodReserve();n.cargo[g]=2;cargoCostAdd(s,n,g,2,0);s.quests=[];s.towns[i].stock[g]=marketTarget(i,g)-2;
 // Isolate private buyers without changing the town's actual sale kernel.
 const privateSale=npcSellPersonalGood;npcSellPersonalGood=()=>false;
 const initial=JSON.stringify(s),gold=n.gold,town=s.economy.accounts[i].gold,stock=s.towns[i].stock[g],q=publicPurchaseQuote(i,g);
 assert(q.qty>=2);assert.equal(npcSellReadyPublicGoods(n),2);assert.equal(n.cargo[g],0);assert.equal(s.towns[i].stock[g],stock+2);assert(n.gold>gold);assert.equal(n.gold-gold,town-s.economy.accounts[i].gold);assert.equal(publicPurchaseQuote(i,g).remaining,0);
 const done=JSON.stringify(s);assert.equal(npcSellReadyPublicGoods(n),0);assert.equal(JSON.stringify(s),done);
 s=hydrateJourney(JSON.parse(initial));const a=s.npcs.find(x=>x.id===n.id);a.food=0;a.cargo[0]=2;cargoCostAdd(s,a,0,2,0);s.towns[i].stock[0]=marketTarget(i,0)-3;assert(publicPurchaseQuote(i,0).qty>0);npcSellReadyPublicGoods(a);assert.equal(a.cargo[0],2);assert.equal(a.food,0);
 s=hydrateJourney(JSON.parse(initial));const b=s.npcs.find(x=>x.id===n.id);b.npcActivity={kind:'wait'};const busy=JSON.stringify(s);assert.equal(npcSellReadyPublicGoods(b),0);assert.equal(JSON.stringify(s),busy);
 s=hydrateJourney(JSON.parse(initial));const c=s.npcs.find(x=>x.id===n.id);s.banditState.model='bandit-v11';const legacy=JSON.stringify(s);assert.equal(npcSellReadyPublicGoods(c),0);assert.equal(JSON.stringify(s),legacy);
 s=hydrateJourney(JSON.parse(initial));const d=s.npcs.find(x=>x.id===n.id);const saved=contractActorHeld;contractActorHeld=id=>id===d.id||saved(id);const held=JSON.stringify(s);assert.equal(npcSellReadyPublicGoods(d),0);assert.equal(JSON.stringify(s),held);contractActorHeld=saved;
 npcSellPersonalGood=privateSale;
}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testLivelihood.toString()+'\nreturn testLivelihood(assert);')(...args,assert);
console.log('PASS S5-A livelihood sale');
