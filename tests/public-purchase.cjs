'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testPublic(assert){
  commit=()=>{};render=()=>{};save=()=>{};newGame('S4-2C','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,'bandit-v11'));
  assert(valid(s,6,'bandit-v11'));assert(!valid(s,6,'bandit-v10'));assert.equal(defenseSupportQuote().amount,61);
  const i=s.player.loc,g=1;s.quests=[];s.towns[i].stock[g]=marketTarget(i,g)-2;s.player.herb=3;
  const q=publicPurchaseQuote(i,g);assert.equal(q.remaining,2);assert(q.qty>=2);assert(q.unitPrice<=price(i,g));
  const gold=s.player.gold,town=s.economy.accounts[i].gold,stock=s.towns[i].stock[g],ledger=JSON.stringify(s.economy.ledger),total=economyGoldTotal(s,s.economy.accounts);
  assert(settlePublicPurchase(s.player,g,'personal'));assert.equal(s.player.herb,2);assert.equal(s.player.gold,gold+q.unitPrice);assert.equal(s.economy.accounts[i].gold,town-q.unitPrice);assert.equal(s.towns[i].stock[g],stock+1);assert.equal(economyGoldTotal(s,s.economy.accounts),total);assert.equal(JSON.stringify(s.economy.ledger),ledger);
  assert.equal(publicPurchaseQuote(i,g).remaining,1);assert(settlePublicPurchase(s.player,g,'personal'));assert.equal(publicPurchaseQuote(i,g).qty,0);
  let snap=JSON.stringify(s);assert(!settlePublicPurchase(s.player,g,'personal'));assert.equal(JSON.stringify(s),snap);
  s.towns[i].stock[g]--;let cash=s.economy.accounts[i].gold;s.economy.accounts[i].gold=0;snap=JSON.stringify(s);assert(!settlePublicPurchase(s.player,g,'personal'));assert.equal(JSON.stringify(s),snap);s.economy.accounts[i].gold=cash;
  const n=s.npcs.find(x=>x.role==='hunter');n.loc=i;delete n.npcActivity;delete n.npcLocal;n.cargo[g]=1;cargoCostAdd(s,n,g,1,0);assert(settlePublicPurchase(n,g,'cargo'));assert.equal(n.cargo[g],0);
  s.towns[i].stock[g]--;s.player.herb=1;const src=towns.findIndex((_,j)=>j!==i);s.towns[src].stock[g]=marketTarget(src,g)+1;
  const terms=publicDeliveryTerms(src,i,g,1);assert(terms);const delivery={type:'delivery',from:src,to:i,g,...terms,until:s.day+7,status:'open',procurement:true,id:++s.qid};s.quests.push(delivery);
  assert.equal(publicPurchaseQuote(i,g).remaining,1);s.player.loc=src;observePlace(s,s.player,'town-'+src);reconcileLifeProgress();accept(delivery.id);assert.equal(delivery.status,'active');assert.equal(publicPurchaseQuote(i,g).remaining,0);assert.equal(reservedTownDelivery(s,i,g),1);
  assert(!settlePublicPurchase(s.player,g,'cargo'));assert(publicPurchaseMarkup().includes('公開收購'));
}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testPublic.toString()+'\nreturn testPublic(assert);')(...args,assert);
console.log('PASS S4-2C public purchase');
