'use strict';
// Goods are looked up in one list: another good must work without being taken for herbs.
// Usage: node tests/goods.cjs [earlier.html days seed ...]
// With an earlier two-good release that has the same rules, both must also give the same saves, byte for byte.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const copy=x=>JSON.parse(JSON.stringify(x));
const script=file=>fs.readFileSync(file,'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function load(source){
  const app={innerHTML:''};
  const g=new Function('document','localStorage','confirm','alert',source+'\ncommit=()=>{};return {run(code){return eval(code)},get s(){return s},set s(v){s=v}};')(
    {getElementById:id=>id==='app'?app:null,querySelector:()=>null,querySelectorAll:()=>[],activeElement:null},{getItem:()=>null,setItem(){},removeItem(){}},()=>true,()=>{});
  return Object.assign(g,{app});
}
const page=path.join(__dirname,'../index.html');
// The same rules with food and herbs only, as bandit-v23 had them.
function twoGoods(source){assert.equal(source.split("RELEASE_MODEL='bandit-v24'").length,2);return source.replace("RELEASE_MODEL='bandit-v24'","RELEASE_MODEL='bandit-v23'");}

// A made-up third good, with made-up numbers. Only this test ever has it.
function thirdGood(){
  const put=(source,anchor,text)=>{assert.equal(source.split(anchor).length,2,anchor);return source.replace(anchor,()=>text);};
  const names='const {towns,roads,goods,roles,names}=DATA;';
  let source=put(twoGoods(script(page)),names,names+`
goods.push('測試品');towns.forEach((t,i)=>{t.trial=9+i});CONFIG.start.trial=0;CONFIG.market.trialStock=[5,15];
DATA.consumableInfo.push({sub:'材料',description:'測試用。'});for(const k of ['imports','exports'])CONFIG.externalEconomy[k].forEach(x=>{x[2]=1;});`);
  source=put(source,"const goodIds=['food','herb',","const goodIds=['food','herb','trial',");
  const g=load(source),run=g.run,seen={delivery:0,external:0};
  for(const seed of ['1','42']){
    run('newGame')('第三種商品',seed);assert(run('validRelease')(copy(g.s)));
    assert.equal(run('inventory(2)'),'trial');assert.equal(run('goodCell({},0,2).unit'),'trial');
    assert.equal(run('price(3,2,marketTarget(3,2))'),12);assert.equal(run('externalUnitPrice(3,2,true)'),14);
    assert.deepEqual(run('personGoodPurposes(s.npcs[0],2)'),['cargo']);
    assert.equal(run('gatherYield(2)'),0);assert.equal(run('contractGatherEstimate({g:2},s.npcs[0])'),null);
    assert(!run('goodEffect(2)').includes('生命'));
    const herbs=g.s.player.herb;run('trade(2,true)');
    assert.equal(g.s.player.trial,1);assert.equal(g.s.player.herb,herbs);
    run('render()');assert(g.app.innerHTML.includes('測試品'));
    assert(run('personInfoMarkup(s.player)').includes('測試品'));assert(run('personInfoMarkup(s.npcs[0])').includes('測試品'));
    for(let day=0;day<45;day++){
      run('advanceWorldDay()');assert(run('validRelease')(copy(g.s)),`seed ${seed} day ${day}`);
      seen.delivery+=g.s.quests.some(q=>q.type==='delivery'&&q.g===2);
    }
    seen.external+=g.s.externalEconomy.rows.some(x=>x.imports[2]!=='0'||x.exports[2]!=='0');
  }
  assert(seen.external&&seen.delivery,'the third good moves: '+JSON.stringify(seen));
  // A merchant who knows a neighbouring town has none buys it here as cargo, with its cost.
  run('newGame')('商人','1');
  const held=JSON.parse(run(`(()=>{const n=s.npcs.find(n=>n.role==='merchant'),to=adj(n.loc)[0];n.placeKnowledge.places['town-'+to]={located:true,visited:true,observedAt:s.worldMinute};
    n.marketKnowledge={[to]:{at:s.worldMinute,stock:s.towns[to].stock.map((x,g)=>g===2?0:marketTarget(to,g)),cash:200,bids:goodIds.map(()=>[]),incoming:goodIds.map(()=>0)}};
    s.towns[n.loc].stock[2]=marketCap(2,n.loc);n.food=6;const plan=merchantMarketPlans(n,2,null,true)[0];
    return JSON.stringify({g:plan?.g,bought:!!plan&&merchantPurchaseBatch(n,plan),cargo:n.cargo,costs:n.cargoCosts,other:carriesOtherGood(n,2),valid:validRelease(s)})})()`));
  assert(held.bought&&held.g===2&&held.cargo[2]>0&&!held.cargo[0]&&!held.cargo[1]&&held.costs[2].length&&!held.other&&held.valid,JSON.stringify(held));
  console.log('PASS: a third good has its own price, stock, trade and saves, and is never used as herbs');
}

// Called on both releases with the same arguments.
const LOOKUPS=`(()=>{const out=[];for(const g of [0,1]){out.push(inventory(g),gatherYield(g),goodEffect(g));
for(let i=0;i<towns.length;i++)out.push(price(i,g),marketCap(g,i),externalUnitPrice(i,g,true),externalUnitPrice(i,g,false),publicPurchaseQuote(i,g),publicDeliveryDemand(i,g));
for(const n of s.npcs)out.push(gatherYield(g,n),personGoodPurposes(n,g),personGoodSources(n,g),personGoodPurposes(n,g).map(p=>[personGoodBid(n,g,p),personGoodBidOffer(n,g,p),personGoodNeed(n,g,p,price(n.loc,g))]),
personMerchantPlan(n,g,1),n.role==='merchant'?merchantMarketPlans(n,g,1):0,contractGatherEstimate({g},n),stackRow(g,3,n,'cargo',false),['cargo','personal'].map(c=>itemDetailMarkup('good',g,n.id,c)));
out.push(['personal','cargo','goodsMarket'].map(c=>itemDetailMarkup('good',g,s.player.id,c)),activityGoal({kind:inventory(g),stop:{mode:'amount',target:3},produced:1}));}
for(const g of [-1,2,1.5,null,undefined])out.push(publicPurchaseQuote(0,g));
for(const n of s.npcs)out.push(personTradeMarkup(n),n.cargo.some(Boolean)?merchantUnsoldRoute(n):0,personInfoMarkup(n),gatherAbilityExtra(n,'food',n.npcProgress),gatherAbilityExtra(n,'herb',n.npcProgress));
out.push(regionalEconomyProfiles(),personInfoMarkup(s.player),knownPlacesMarkup());return JSON.stringify(out)})()`;
// Saves with a wrong number of goods, or a good that does not exist.
function damaged(w){
  const list=[],bad=(name,change)=>{const x=copy(w);change(x);list.push([name,x]);};
  const trader=x=>x.npcs.find(n=>n.role==='merchant'&&Object.keys(n.marketKnowledge??{}).length),view=x=>Object.values(trader(x).marketKnowledge)[0];
  for(const [name,resize] of [['short',a=>a.pop()],['long',a=>a.push(Array.isArray(a[0])?[]:typeof a[0]==='string'?'0':0)]]){
    bad('stock '+name,x=>resize(x.towns[0].stock));bad('cargo '+name,x=>resize(x.npcs[0].cargo));bad('news '+name,x=>resize(x.publicNews[0].stocks[0]));
    for(const k of ['stock','bids','incoming'])bad(k+' seen '+name,x=>resize(view(x)[k]));
    for(const k of ['imports','exports','importGold','exportGold'])bad(k+' '+name,x=>resize(x.externalEconomy.rows[0][k]));
    bad('costs '+name,x=>{const n=trader(x);n.cargo=[1,0];n.cargoCosts=[[{qty:1,price:3}],[]];resize(n.cargoCosts);});
  }
  for(const k of ['food','herb']){bad('player '+k,x=>{x.player[k]=-1});bad('no '+k,x=>{delete x.player[k]});}
  const route=(name,cargo,g)=>bad('route '+name,x=>{const n=trader(x);delete n.cargoCosts;n.cargo=cargo;n.personTradeRoute={g,to:x===null?0:n.loc===0?1:n.loc===1?0:n.loc===4?3:1};});
  route('mixed',[1,1],0);route('empty',[0,1],0);route('unknown',[1,0],2);route('null',[1,0],null);
  for(const g of [2,-1,null])bad('contract '+g,x=>{const q=x.personalQuests.find(q=>q.kind!=='gear');q.kind='cargo';q.g=g;});
  bad('delivery',x=>{x.quests.find(q=>q.type==='delivery').g=2;});
  return list;
}
function compare(earlier,days,seeds){
  const old=load(script(earlier)),now=load(twoGoods(script(page)));
  for(const seed of seeds){
    let damage=0;
    for(const g of [old,now])g.run('newGame')('對照',seed);
    for(let day=0;day<=days;day++){
      if(day)for(const g of [old,now])g.run('advanceWorldDay()');
      assert.equal(JSON.stringify(now.s),JSON.stringify(old.s),`seed ${seed} day ${day}`);
      if(day%5===0)assert.equal(now.run(LOOKUPS),old.run(LOOKUPS),`lookups, seed ${seed} day ${day}`);
      const ready=old.s.npcs.some(n=>n.role==='merchant'&&Object.values(n.marketKnowledge??{})[0]?.incoming)&&old.s.quests.some(q=>q.type==='delivery')&&old.s.personalQuests?.some(q=>q.kind!=='gear');
      if(ready&&day%10===0){
        assert(now.run('validRelease')(copy(now.s))&&old.run('validRelease')(copy(old.s)));
        for(const [name,x] of damaged(copy(old.s))){damage++;for(const g of [old,now])assert.equal(g.run('validRelease')(copy(x)),false,`${name}, seed ${seed} day ${day}`);}
      }
    }
    assert(damage,'damaged saves were tried');
    console.log(`PASS: same saves for ${days} days, same lookups, ${damage} damaged saves refused by both, seed ${seed}`);
  }
}
const [earlier,days,...seeds]=process.argv.slice(2);
if(earlier)compare(earlier,Number(days),seeds);else thirdGood();
