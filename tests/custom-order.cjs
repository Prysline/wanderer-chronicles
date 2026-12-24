'use strict';
// Gear made to order: every piece and coin is accounted for, news waits for the town, and a damaged order refuses the save.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const copy=x=>JSON.parse(JSON.stringify(x)),KEY='wanderer_sandbox_v6';
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function load(stored={}){
  const app={innerHTML:''},memory=new Map(Object.entries(stored)),fields={name:{value:'旅人'},seed:{value:'42'}};
  const g=new Function('document','localStorage','confirm','alert',source+'\naskConfirm=()=>true;showNotice=()=>{};\nreturn {run(code){return eval(code)},get s(){return s},set s(v){s=v}};')(
    {getElementById:id=>id==='app'?app:fields[id]??null,querySelector:()=>null,querySelectorAll:()=>[],activeElement:null},
    {getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},()=>true,()=>{});
  return Object.assign(g,{app,memory});
}
function start(seed='42'){const g=load();g.run('newGame')('旅人',seed);return g;}
// Money given for a test is entered as opening money, so the economy's totals still add up.
function giveGold(g,amount){g.s.player.gold+=amount;const l=g.s.economy.ledger;l.opening=String(BigInt(l.opening)+BigInt(amount));}
const days=(g,n)=>{for(let d=0;d<n;d++)g.run('advanceWorldDay()');};
const order=(g,id)=>g.s.customOrders?.find(o=>o.id===id);
const valid=g=>g.run('validRelease')(copy(g.s));
const lastOrderNews=g=>g.s.log.filter(e=>e.m?.startsWith('journal.order-')).map(e=>e.m);
// Iron and fur held anywhere, plus what the economy counts for every town.
const material=(g,k)=>{const s=g.s,i=g.run('goodIds').indexOf(k);return s.player[k]+s.towns.reduce((a,t)=>a+t.stock[i],0)+[...s.npcs,...(s.dormantVisitors??[])].reduce((a,n)=>a+n.cargo[i],0);};
const townCash=g=>JSON.stringify(g.s.economy?.accounts);

function placing(){
  // Own material: the material leaves the world and the fee goes to the town.
  const g=start();g.s.player.iron=3;
  const gold=g.s.player.gold,stock=copy(g.s.towns[0].stock),iron=material(g,'iron'),cash=townCash(g),next=g.s.equipment.nextId;
  assert.deepEqual(g.run("orderReasons('sword')"),[]);
  assert.equal(g.run("placeOrder('sword')"),true);
  assert.equal(g.s.player.gold,gold-13);assert.equal(g.s.player.iron,1);assert.deepEqual(g.s.towns[0].stock,stock);
  assert.equal(material(g,'iron'),iron-2);assert.notEqual(townCash(g),cash);
  const o=order(g,next);
  assert.deepEqual(o,{id:next,type:'sword',town:0,by:{id:g.s.player.id},ready:g.s.day+3,until:g.s.day+12,told:'making',item:{id:next,type:'sword',durability:100,maxDurability:100}});
  assert.equal(g.s.equipment.nextId,next+1);assert.equal(g.s.log[0].m,'journal.order-placed-own');
  assert(valid(g));
  // Missing material is bought from the town one piece at a time, at its market price.
  const h=start();h.s.player.fur=1;
  const q=h.run("orderQuote(s,s.player,'armor')"),gold2=h.s.player.gold,fur=h.s.towns[0].stock[3],furAll=material(h,'fur');
  assert.equal(q.missing,1);assert.equal(q.prices.length,1);assert.equal(q.total,16+q.prices[0]);
  assert.equal(h.run("placeOrder('armor')"),true);
  assert.equal(h.s.player.gold,gold2-q.total);assert.equal(h.s.player.fur,0);assert.equal(h.s.towns[0].stock[3],fur-1);assert.equal(material(h,'fur'),furAll-2);
  assert.equal(h.s.log[0].m,'journal.order-placed-bought-own');assert.equal(h.s.log[0].a.cost,q.prices[0]);
  // Two pieces short: the second costs what the town asks once the first is gone.
  const k=start(),two=k.run("orderQuote(s,s.player,'sword')"),stock2=k.s.towns[0].stock[2];
  assert.deepEqual(two.prices,[k.run('price(0,2,'+stock2+')'),k.run('price(0,2,'+(stock2-1)+')')]);
  // The town without enough: no order, nothing moves.
  const t=start();t.s.towns[0].stock[2]=1;const before=JSON.stringify(t.s);
  assert.deepEqual(t.run("orderReasons('sword')"),['order.town-short']);assert.equal(t.run("placeOrder('sword')"),false);assert.equal(JSON.stringify(t.s),before);
  t.s.player.iron=1;assert.deepEqual(t.run("orderReasons('sword')"),[]);
  // Not enough money.
  const m=start();giveGold(m,5-m.s.player.gold);assert.deepEqual(m.run("orderReasons('workTool')"),['order.short-gold']);assert.equal(m.run("placeOrder('workTool')"),false);
  // At most three at once, in any towns.
  const n=start();giveGold(n,500);n.s.player.iron=9;
  for(const type of ['workTool','herbKnife','huntingKnife'])assert.equal(n.run(`placeOrder('${type}')`),true);
  assert.deepEqual(n.run("orderReasons('sword')"),['order.full']);assert.equal(n.run("placeOrder('sword')"),false);assert(valid(n));
  // Away from town, or busy: no order.
  const r=start();r.s.player.iron=2;r.s.playerLocal={placeId:'woodland'};assert.equal(r.run("placeOrder('sword')"),false);
  console.log('PASS: placing an order, buying what is missing, refusals');
}

function collecting(){
  const g=start();g.s.player.iron=2;g.run("placeOrder('sword')");const id=g.s.equipment.nextId-1,o=order(g,id);
  assert.equal(g.run('collectOrder('+id+')'),false,'not made yet');
  days(g,2);assert.equal(order(g,id).told,'making');assert(!lastOrderNews(g).includes('journal.order-ready-own'));
  days(g,1);assert.equal(g.s.day,o.ready);
  // In town when it is done: told at once.
  assert.equal(order(g,id).told,'ready');assert(lastOrderNews(g).includes('journal.order-ready-own'));
  const gold=g.s.player.gold;
  assert.equal(g.run('collectOrder('+id+')'),true);
  assert.equal(g.s.player.gold,gold);assert(g.s.player.gear.items.some(i=>i.id===id));assert.equal(g.s.customOrders,undefined);
  assert.equal(g.s.log[0].m,'journal.order-collected-own');assert(valid(g));
  console.log('PASS: made in the given days, told in town, collected free');
}

function awayAndSold(){
  const g=start();g.s.player.iron=2;g.run("placeOrder('sword')");const id=g.s.equipment.nextId-1,o=copy(order(g,id));
  // The player is elsewhere (another town) for the whole time.
  g.s.player.loc=1;
  const market=()=>g.s.equipment.markets[0];
  // Room for it: the town's own sword goes to someone else first.
  market().splice(0,market().length,...market().filter(i=>i.type!=='sword'));
  days(g,o.until-g.s.day);assert.equal(g.run('orderState(s,s.customOrders[0])'),'ready');assert(market().every(i=>i.id!==id));
  const seen=()=>g.run('orderSeen(s,s.customOrders[0])');assert.equal(seen(),'ready');
  days(g,1);assert(market().some(i=>i.id===id),'put up for sale after the keeping time');assert(!order(g,id).item);
  assert.equal(order(g,id).told,'making','nobody told the player');assert(valid(g));
  // What the player sees away from that town does not change with what happened there.
  assert.equal(seen(),'unknown');
  // A shopper buys it.
  // Someone who is really in that town and free.
  const here=()=>g.s.npcs.find(n=>n.loc===0&&!n.npcLocal&&g.run('workTownPosition')(g.s,n)&&g.run('npcInTransit')(n)===false);
  let n=here();for(let k=0;!n&&k<96;k++){g.run("advancePlayerTime(60,'wait',{playerNeeds:false})");n=here();}
  assert(n&&market().some(i=>i.id===id),'a shopper in town');
  n.gold+=100;{const l=g.s.economy.ledger;l.opening=String(BigInt(l.opening)+100n);}
  assert.equal(g.run('Equipment.buy')(g.s,n,id),true);
  assert.equal(order(g,id).sold,g.s.day);assert(valid(g));assert(!lastOrderNews(g).includes('journal.order-sold-own'));
  assert.equal(seen(),'unknown');
  // Still counted until the player hears of it.
  assert.equal(g.run('ordersBy(s,s.player.id)').length,1);
  // Back in that town: told, and the order is closed. Material and fee are not returned.
  const gold=g.s.player.gold;g.s.player.loc=0;g.run('noticeOrders()');
  assert.equal(g.s.customOrders,undefined);assert.equal(g.s.log[0].m,'journal.order-sold-own');assert.equal(g.s.log[0].a.day,g.s.day);assert.equal(g.s.player.gold,gold);
  assert(valid(g));
  console.log('PASS: put up for sale, sold while away, told only on return');
}

function waitingAndListed(){
  const g=start();g.s.player.iron=2;g.run("placeOrder('sword')");const id=g.s.equipment.nextId-1,o=copy(order(g,id));
  g.s.player.loc=1;
  // The market already has two swords: it stays in the shop.
  const market=()=>g.s.equipment.markets[0];
  while(market().filter(i=>i.type==='sword').length<2)market().push(g.run('Equipment.make')(g.s,'sword'));
  days(g,o.until-g.s.day+2);assert(order(g,id).item,'kept in the shop');assert.equal(g.run('orderState(s,s.customOrders[0])'),'waiting');assert(valid(g));
  // Room again: up for sale at the next day change.
  market().splice(market().findIndex(i=>i.type==='sword'&&i.id!==id),1);
  days(g,1);assert(market().some(i=>i.id===id));
  // The player cannot buy their own; they take it back free.
  g.s.player.loc=0;giveGold(g,100);
  assert.equal(g.run('Equipment.buy')(g.s,g.s.player,id),false);
  g.run('noticeOrders()');assert.equal(order(g,id).told,'listed');assert.equal(g.s.log[0].m,'journal.order-listed-own');
  const gold=g.s.player.gold;assert.equal(g.run('collectOrder('+id+')'),true);
  assert.equal(g.s.player.gold,gold);assert(market().every(i=>i.id!==id));assert(g.s.player.gear.items.some(i=>i.id===id));assert(valid(g));
  // Told about waiting when in town.
  const h=start();h.s.player.iron=2;h.run("placeOrder('sword')");const id2=h.s.equipment.nextId-1,o2=copy(order(h,id2));
  const m2=h.s.equipment.markets[0];while(m2.filter(i=>i.type==='sword').length<2)m2.push(h.run('Equipment.make')(h.s,'sword'));
  // Keep restocks and shoppers from taking the swords meanwhile: nobody buys from a town with no money to them.
  days(h,o2.until-h.s.day+1);
  // Shoppers may buy one of the two swords on the last day; then it is up for sale instead.
  const state=h.run('orderState')(h.s,order(h,id2));assert(['waiting','listed'].includes(state));
  assert.equal(order(h,id2).told,state);assert(lastOrderNews(h).includes('journal.order-'+state+'-own'));
  console.log('PASS: kept in the shop when the market is full, then put up for sale; free to take back');
}

function saved(){
  const g=start();g.s.player.iron=4;giveGold(g,200);g.run("placeOrder('sword')");g.run("placeOrder('herbKnife')");
  g.run('save()');const text=g.memory.get(KEY);
  const page=load({[KEY]:text});assert(page.s);assert.deepEqual(page.s.customOrders,g.s.customOrders);
  days(page,15);assert(valid(page));
  // Without orders, the field is left out.
  const h=start();h.run('save()');assert(!JSON.parse(h.memory.get(KEY)).hasOwnProperty('customOrders'));
  // Every kind of damage refuses the whole save, which stays where it is.
  const base=JSON.parse(text),first=base.customOrders[0];
  const damaged=[
    ['empty list',x=>{x.customOrders=[]}],['not a list',x=>{x.customOrders={}}],
    ['same number twice',x=>{x.customOrders[1].id=first.id;x.customOrders[1].item.id=first.id}],
    ['number in a market too',x=>{x.equipment.markets[1].push(copy(x.customOrders[0].item))}],
    ['number not yet given',x=>{const o=x.customOrders[0];o.id=o.item.id=x.equipment.nextId}],
    ['someone else',x=>{x.customOrders[0].by={id:x.npcs[0].id}}],['by with a name',x=>{x.customOrders[0].by.name='person-01'}],
    ['unknown gear',x=>{x.customOrders[0].type='axe'}],['type differs from the piece',x=>{x.customOrders[0].type='armor'}],
    ['no town',x=>{x.customOrders[0].town=9}],['keeping time changed',x=>{x.customOrders[0].until++}],
    ['ready too late',x=>{const o=x.customOrders[0];o.ready+=9;o.until+=9}],
    ['no piece before expiry',x=>{delete x.customOrders[0].item}],
    ['sold before expiry',x=>{const o=x.customOrders[0];delete o.item;o.sold=x.day}],
    ['told ahead',x=>{x.customOrders[0].told='listed'}],['told nonsense',x=>{x.customOrders[0].told='gone'}],
    ['extra field',x=>{x.customOrders[0].fee=13}],['broken piece',x=>{x.customOrders[0].item.durability=101}],
    ['four orders',x=>{for(let k=0;k<2;k++){const id=x.equipment.nextId++;x.customOrders.push({...copy(first),id,item:{...first.item,id}})}}],
    ['old format',x=>{x.v=5}],
  ];
  for(const [name,change] of damaged){
    const bad=copy(base);change(bad);const raw=JSON.stringify(bad);
    assert.equal(g.run('validRelease')(bad),false,name);
    const refused=load({[KEY]:raw});assert.equal(refused.s,null,name);assert.equal(refused.memory.get(KEY),raw,name);
  }
  console.log('PASS: orders are saved, optional, and damaged ones refuse the save:',damaged.length);
}

function busyTowns(){
  // A player who keeps ordering: the world stays valid and every piece of iron is accounted for.
  const count={placed:0,collected:0};
  for(const seed of ['1','42','12345']){
    const g=start(seed);giveGold(g,2000);
    for(let d=0;d<120;d++){
      if(d%10===0&&g.run("placeOrder('sword')"))count.placed++;
      for(const o of copy(g.s.customOrders??[]))if(['ready','waiting','listed'].includes(g.run('orderState')(g.s,o))&&d%20===5&&g.run('collectOrder('+o.id+')'))count.collected++;
      g.run('advanceWorldDay()');assert(valid(g),seed+' day '+d);
    }
  }
  assert(count.placed>=24&&count.collected>=15,JSON.stringify(count));
  console.log('PASS: steady ordering keeps every save valid',JSON.stringify(count));
}

function arrival(){
  // Walk away on the real road, wait there, walk back: the news comes with the arrival.
  const g=start();g.run('CONFIG.world.travelEncounterPerDanger=0');g.s.player.iron=2;g.run("placeOrder('sword')");const id=g.s.equipment.nextId-1;
  const go=to=>{g.run('travel('+to+')');for(let k=0;k<20&&g.s.player.loc!==to;k++){if(g.s.playerRoad)g.run('continueRoadTrip()');else if(g.s.playerActivity)g.run('skipLifePlayback()');}assert.equal(g.s.player.loc,to);assert(!g.run('playerOutsideTown()'));};
  go(1);days(g,order(g,id).ready-g.s.day+1);
  assert.equal(order(g,id).told,'making');assert.equal(g.run('orderSeen(s,s.customOrders[0])'),'ready');
  go(0);assert.equal(order(g,id).told,'ready');
  const news=g.s.log.findIndex(e=>e.m==='journal.order-ready-own'),arrived=g.s.log.findIndex(e=>e.m==='journal.arrived');
  assert(news>=0&&news<arrived,'told right after arriving');assert(valid(g));
  console.log('PASS: news of an order arrives with the player');
}

const parts={arrival,placing,collecting,awayAndSold,waitingAndListed,saved,busyTowns};
for(const name of process.argv.slice(2).length?process.argv.slice(2):Object.keys(parts))parts[name]();
