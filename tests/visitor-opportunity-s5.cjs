'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testVisitorOpportunity(assert){
 commit=()=>{};render=()=>{};save=()=>{};newGame('S5-B','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,'bandit-v13'));assert(valid(s,6,'bandit-v13'));assert(!valid(s,6,'bandit-v12'));
 const snap=JSON.stringify(s),opts=visitorArrivalOptions();assert(opts.length>0);assert(opts.every(x=>x.weight>=1));assert.equal(JSON.stringify(s),snap);
 for(let i=0;i<towns.length;i++){const w=visitorRoleWeights(i);assert.equal(w.length,roles.length);assert(w.every(v=>Number.isSafeInteger(v)&&v>=1));}
 const i=0,old=s.economy.accounts[i].gold;s.economy.accounts[i].gold=0;const zero=visitorRoleWeights(i);assert.equal(zero[roles.indexOf('傭兵')],1);assert.equal(zero[roles.indexOf('獵人')],2);s.economy.accounts[i].gold=old;
 // Even when the player is outside town, a new visitor may arrive.
 const outside=playerOutsideTown;playerOutsideTown=()=>true;const before=s.npcs.filter(isVisitor).length,id=s.nextCharacterId,ledger=BigInt(s.economy.ledger.visitorIn);spawnVisitor();const n=s.npcs.find(n=>n.id===id);assert(n);assert.equal(s.npcs.filter(isVisitor).length,before+1);assert.equal(n.visitorUntil,s.day+CONFIG.visitor.stayDays);assert.equal(BigInt(s.economy.ledger.visitorIn)-ledger,BigInt(n.gold));assert(!visitorArrivalOptions().some(x=>x.loc===n.loc));assert.equal(n.cargo[0]+n.cargo[1],0);playerOutsideTown=outside;
 assert(valid(s,6,'bandit-v13'));const cap=CONFIG.visitor.maxActive;CONFIG.visitor.maxActive=s.npcs.filter(isVisitor).length;const full=JSON.stringify(s);spawnVisitor();assert.equal(JSON.stringify(s),full);CONFIG.visitor.maxActive=cap;
 s=hydrateJourney(JSON.parse(full));assert.equal(JSON.stringify(s),full);assert(valid(s,6,'bandit-v13'));
}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testVisitorOpportunity.toString()+'\nreturn testVisitorOpportunity(assert);')(...args,assert);
console.log('PASS S5-B visitor opportunities');
