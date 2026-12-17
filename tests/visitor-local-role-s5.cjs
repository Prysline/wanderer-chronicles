'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function testLocalVisitorRole(assert){
 commit=()=>{};render=()=>{};save=()=>{};newGame('S5 local','42');s.v=6;assert(initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening)));assert(initializeBandits(s,'bandit-v14'));assert(valid(s,6,'bandit-v14'));assert(!valid(s,6,'bandit-v13'));
 const snap=JSON.stringify(s);
 for(let i=0;i<towns.length;i++){const w=localVisitorRoleWeights(i);assert.equal(w.length,roles.length);assert(w.every(v=>Number.isSafeInteger(v)&&v>=1));}
 assert.equal(JSON.stringify(s),snap);
 const i=s.player.loc,old=s.economy.accounts[i].gold;s.economy.accounts[i].gold=0;const zero=localVisitorRoleWeights(i);assert.equal(zero[roles.indexOf('傭兵')],1);assert.equal(zero[roles.indexOf('獵人')],2);s.economy.accounts[i].gold=old;
 // The only changed choice is the role of a fresh, eligible arrival.
 const outside=playerOutsideTown;playerOutsideTown=()=>true;spawnVisitor();assert.equal(JSON.stringify(s),snap);playerOutsideTown=outside;
 const id=s.nextCharacterId,ledger=BigInt(s.economy.ledger.visitorIn);spawnVisitor();const n=s.npcs.find(n=>n.id===id);assert(n);assert.equal(n.loc,i);assert.equal(n.visitorUntil,s.day+CONFIG.visitor.stayDays);assert.equal(BigInt(s.economy.ledger.visitorIn)-ledger,BigInt(n.gold));assert.equal(n.cargo[0]+n.cargo[1],0);assert(valid(s,6,'bandit-v14'));
 const occupied=JSON.stringify(s);spawnVisitor();assert.equal(JSON.stringify(s),occupied);
 const cap=CONFIG.visitor.maxActive;CONFIG.visitor.maxActive=s.npcs.filter(isVisitor).length;s.player.loc=(i+1)%towns.length;const full=JSON.stringify(s);spawnVisitor();assert.equal(JSON.stringify(s),full);CONFIG.visitor.maxActive=cap;s=hydrateJourney(JSON.parse(occupied));assert.equal(JSON.stringify(s),occupied);
 // A deterministic ticket mapping is testable without sampling a fake world.
 const weights=localVisitorRoleWeights(i),random=rand;let ticket=0;rand=(a,b)=>{assert.equal(a,1);assert.equal(b,weights.reduce((v,w)=>v+w,0));return ticket;};
 for(let k=0;k<roles.length;k++){ticket=1+weights.slice(0,k).reduce((a,b)=>a+b,0);assert.equal(localVisitorArrivalRole(i),roles[k]);}
 rand=random;
 // Reunions bypass new role selection; create a genuine dormant visitor by expiry.
 const actor=s.npcs.find(n=>n.id===id);actor.followed=true;actor.visitorUntil=s.day;expireVisitors();assert(dormantVisitors().some(x=>x.id===id));const dormant=dormantVisitors().find(x=>x.id===id);dormant.visitorUntil=s.day-CONFIG.visitor.reunionDays-1;const previousRole=dormant.role,previousGold=dormant.gold;const rngOld=rng; rng=()=>0;const chooseOld=localVisitorArrivalRole;localVisitorArrivalRole=()=>{throw Error('reunion must not reroll role')};spawnVisitor();localVisitorArrivalRole=chooseOld;rng=rngOld;const returning=s.npcs.find(x=>x.id===id);assert(returning);assert.equal(returning.role,previousRole);assert.equal(returning.gold,previousGold);assert.equal(returning.loc,i);assert.equal(returning.visitorUntil,s.day+CONFIG.visitor.stayDays);assert(!dormantVisitors().some(x=>x.id===id));
}
const args=[{getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{}];
new Function('document','localStorage','confirm','alert','assert',source+'\n'+testLocalVisitorRole.toString()+'\nreturn testLocalVisitorRole(assert);')(...args,assert);
console.log('PASS S5 local visitor roles');
