'use strict';
// Published deliveries own their cargo and money; remote news takes time.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const page=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
assert.equal(page.split("RELEASE_MODEL='world-v27'").length,2);
// bandit-v24 is the last model that continues older saves; later models keep its delivery rules.
const source=page.replace("RELEASE_MODEL='world-v27'","RELEASE_MODEL='bandit-v24'");
const previous=page.replace("RELEASE_MODEL='world-v27'","RELEASE_MODEL='bandit-v22'");
function play(code,body,...extra){
  const mem=new Map(),names=extra.map((_,i)=>'x'+i);
  return new Function('document','localStorage','confirm','alert','assert',...names,code+'\nrender=()=>{};commit=()=>{};\n'+body)(
    {getElementById:()=>({innerHTML:''})},{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)},()=>true,()=>{},assert,...extra);
}
play(source,`
newGame('委託保留','42');assert.equal(s.banditState.model,'bandit-v24');CONFIG.visitor.maxActive=0;
for(const n of s.npcs){n.food=30;n.stamina=6000;startNpcActivity(n,'wait','unknown',20000);}
for(const q of s.quests)expireTownQuest(q);s.quests=[];s.player.loc=0;observePlace(s,s.player,'town-0');reconcileLifeProgress();s.player.food=30;
for(let i=0;i<towns.length;i++)for(let g=0;g<goodIds.length;g++)s.towns[i].stock[g]=marketTarget(i,g);
s.towns[0].stock[0]+=4;s.towns[1].stock[0]-=4;
const sum=()=>Number(economyGoldTotal(s,s.economy.accounts)),food=()=>s.towns[0].stock[0]+s.towns[1].stock[0]+s.quests.reduce((n,q)=>n+(q.heldCargo??0),0);
const gold0=sum(),food0=food(),source0=s.towns[0].stock[0],funds=s.economy.accounts.map(a=>a.gold);
const q=makeFundedDeliveryQuest(0);assert(q&&q.to===1&&q.g===0&&q.qty===4);
// Publishing moves the goods and the money aside, pays nobody and creates nothing.
assert.equal(s.towns[0].stock[0],source0-4);assert.equal(q.heldCargo,4);assert.equal(q.escrow,q.reward+q.goodsCost);
assert.equal(s.economy.accounts[0].gold,funds[0]);assert.equal(s.economy.accounts[1].gold,funds[1]-q.escrow);
assert.equal(sum(),gold0);assert.equal(food(),food0);assert(validRelease(s));
// The destination is not blocked and no second offer asks for the same need.
assert.equal(reservedTownDelivery(s,1,0),0);assert.equal(publicDeliveryDemand(1,0).open,4);assert.equal(makeFundedDeliveryQuest(0),null);
const posted=JSON.stringify(s),load=()=>{s=hydrateJourney(JSON.parse(posted));return s.quests[0];},wait=m=>{const day=s.day;advancePlayerTime(m,'wait',{playerNeeds:false});assert(validRelease(s));if(s.day===day)assert.equal(sum(),gold0);};
for(const edit of [x=>x.escrow--,x=>x.heldCargo--,x=>x.goodsCost++,x=>x.posted={},x=>x.posted.notice={at:1,qty:1},x=>x.posted.notice={at:s.worldMinute+60,qty:4},x=>x.status='done',x=>x.origin=2]){
  const bad=JSON.parse(posted);edit(bad.quests[0]);assert(!validRelease(bad),edit.toString());}
{const bad=JSON.parse(posted);bad.banditState.model='bandit-v22';assert(!valid(bad,6,'bandit-v22'));}
// Selling out the source market no longer hurts the published offer.
{const a=load();s.towns[0].stock[0]=townDayFoodNeed(0);assert.deepEqual(townQuestReasons(a),[]);wait(60);assert.equal(a.status,'open');
 const market=s.economy.accounts[0].gold,cost=a.goodsCost;accept(a.id);assert.equal(a.status,'active');assert.equal(a.escrow,a.reward);assert(!Object.hasOwn(a,'posted'));assert.equal(s.economy.accounts[0].gold,market+cost);assert.equal(reservedTownDelivery(s,1,0),4);assert(validRelease(s));}
// The source town's own hunger takes the food back at once, with all the money.
{const a=load();s.towns[0].stock[0]=townDayFoodNeed(0)-1;wait(1);assert.equal(a.status,'expired');assert.equal(s.economy.accounts[1].gold,funds[1]);assert.equal(s.towns[0].stock[0],townDayFoodNeed(0)+3);}
// Remote demand is gone: nothing shows before the news has walked here.
const road=roadDistance(0,1)*lifeConfig.roadMinutes;
{const a=load();s.towns[1].stock[0]+=4;const start=s.worldMinute;wait(1);assert.deepEqual(a.posted.notice,{at:start+road,qty:0});
 assert.deepEqual(townQuestReasons(a),[]);wait(road-2);assert.equal(a.status,'open');assert.equal(a.qty,4);
 const late=JSON.stringify(s);accept(a.id);assert.equal(a.status,'active');assert.equal(a.qty,4);s.worldMinute>start&&assert(validRelease(s));
 s=hydrateJourney(JSON.parse(late));const b=s.quests[0];wait(1);assert.equal(b.status,'expired');assert.equal(s.economy.accounts[1].gold,funds[1]);assert.equal(s.towns[0].stock[0],source0);}
// Accepted before the news: the courier is still paid for the delivery.
{const a=load();s.towns[1].stock[0]+=4;wait(1);accept(a.id);const gold=s.player.gold,room=s.towns[1].stock[0];
 s.player.loc=1;reconcileLifeProgress();complete(a.id);assert.equal(a.status,'done');assert.equal(s.player.gold,gold+a.reward);assert.equal(s.towns[1].stock[0],room+4);assert.equal(sum(),gold0);}
// The destination keeps room from publication, without counting the goods as arriving.
{const a=load(),cap=marketCap(0,1);assert.equal(reservedMarketCapacity(s,1,0,cap),cap-4);assert.equal(publicDeliveryDemand(1,0).accepted,0);
 const p=s.player;p.loc=1;p.food+=cap;let sold=0;while(townMarketGood(s,p,0,'personal',false,1,1,cap))sold++;
 assert(sold>0);assert.equal(s.towns[1].stock[0],cap-4);p.food-=cap-sold;p.loc=0;reconcileLifeProgress();assert(validRelease(s));
 assert.deepEqual(townQuestReasons(a),[]);accept(a.id);assert.equal(a.status,'active');assert(validRelease(s));
 p.loc=1;reconcileLifeProgress();complete(a.id);assert.equal(a.status,'done');assert.equal(s.towns[1].stock[0],cap);assert(validRelease(s));}
// A partial fall shrinks the offer and returns the matching share.
{const a=load(),cost=a.goodsCost,reward=a.reward;s.towns[1].stock[0]+=3;wait(1);assert.equal(a.posted.notice.qty,1);wait(road);
 assert.equal(a.status,'open');assert.equal(a.qty,1);assert.equal(a.heldCargo,1);assert.equal(a.goodsCost,Math.ceil(cost/4));assert.equal(a.reward,reward);assert.equal(a.posted.notice,null);assert.equal(s.towns[0].stock[0],source0-1);assert.equal(s.economy.accounts[1].gold,funds[1]-a.escrow);}
// The deadline returns everything without a penalty.
{const a=load(),rep=s.player.rep;a.until=s.day;wait(nextWorldMidnight(s.worldMinute)-s.worldMinute);assert.equal(a.status,'expired');assert.equal(s.player.rep,rep);assert(!Object.hasOwn(a,'heldCargo'));assert(!a.escrow);}
// Splitting the same wait does not move the news.
{const run=steps=>{const a=load();s.towns[1].stock[0]+=3;for(const m of steps)wait(m);return [a.qty,a.goodsCost,a.escrow,s.towns.map(t=>t.stock),s.economy.accounts.map(x=>x.gold)];};
 assert.deepEqual(run([road]),run([7,60,road-67]));}
`);
// The earlier release keeps its journeys: old offers stay until the next refresh.
const old=play(previous,`newGame('舊旅程','12345');for(let d=0;d<6;d++)advanceWorldDay();advancePlayerTime(600,'wait',{playerNeeds:false});assert(validRelease(s));assert(s.quests.some(q=>q.type==='delivery'&&q.status==='open'));return JSON.stringify(s);`);
play(source,`
assert(!validRelease(JSON.parse(x0)));const untouched=JSON.parse(x0);untouched.player.gold=-1;upgradeRelease(untouched);assert.equal(untouched.banditState.model,'bandit-v22');
const w=upgradeRelease(JSON.parse(x0));assert(validRelease(w));const before=JSON.parse(x0);addMaterials(before);before.banditState.model='bandit-v24';assert.deepEqual(w,before);
s=hydrateJourney(w);const kept=s.quests.filter(q=>q.type==='delivery'&&q.status==='open').map(q=>q.id);
advancePlayerTime(60,'wait',{playerNeeds:false});assert(validRelease(s));assert(s.quests.filter(q=>q.type==='delivery'&&q.status==='open').every(q=>kept.includes(q.id)));
for(let d=0;d<30;d++){advanceWorldDay();assert(validRelease(s));assert(s.quests.every(q=>q.type!=='delivery'||q.status!=='open'||q.heldCargo===q.qty));}
`,old);
// Ordinary play: every published delivery can be taken at every hour.
for(const seed of [1,42,12345])play(source,`
newGame('架上委託',String(x0));let offers=0;
for(let h=0;h<45*24;h++){advancePlayerTime(60,'wait',{playerNeeds:false});reconcileLifeProgress();
 for(const q of s.quests)if(postedOffer(q)){offers++;assert(canReserveTownQuest(q),'blocked '+x0+'/'+h);}
 if(h%24===0)assert(validRelease(s));}
assert(offers>500);console.log('PASS offers stay available',x0,offers);
`,seed);
// Two extremes: a player who fills each destination as soon as an offer appears,
// and one who fills two towns with herbs every day.
for(const [seed,mode] of [[1,'offer'],[42,'offer'],[1,'herbs'],[42,'herbs']])play(source,`
newGame('一直賣',String(x0));let offers=0,sold=0;const seen=new Set(),starving=[0,0],home=s.player.loc;
const fill=(i,g)=>{const p=s.player,k=inventory(g),have=p[k];p.loc=i;p[k]=9999;while(townMarketGood(s,p,g,'personal',false,1,Math.max(1,salePriceFor(p,i,g)),marketCap(g,i)))sold++;p[k]=have;p.loc=home;};
for(let h=1;h<=45*24;h++){advancePlayerTime(60,'wait',{playerNeeds:false});reconcileLifeProgress();
 if(x1==='offer')for(const q of s.quests.filter(q=>postedOffer(q)&&!seen.has(q.id))){seen.add(q.id);fill(q.to,q.g);}
 if(x1==='herbs'&&h%24===12)for(const i of [3,4])fill(i,1);
 for(const q of s.quests)if(postedOffer(q)){offers++;assert(canReserveTownQuest(q),'blocked '+x0+'/'+h);}
 starving[0]+=s.npcs.filter(n=>n.satiety===0).length;starving[1]+=s.npcs.length;
 if(h%24===0)assert(validRelease(s),'state '+x0+'/'+h);}
assert(offers>100&&sold>100);assert(starving[0]/starving[1]<.02);console.log('PASS selling without end',x1,x0,offers,sold);
`,seed,mode);
console.log('PASS offer reservation');
