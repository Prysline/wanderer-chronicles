'use strict';
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const file=process.argv[2],days=Number(process.argv[3]||30),output=process.argv[4],seeds=process.argv[5]?process.argv[5].split(',').map(Number):[1,42,12345,20261208,4294967295];
assert(file&&Number.isSafeInteger(days)&&days>=1&&days<=1825&&seeds.every(s=>Number.isInteger(s)&&s>=1&&s<=4294967295),'usage: node tests/economy-merchant-reference.cjs reference.html days output.json seeds');
const html=fs.readFileSync(file),blob=crypto.createHash('sha1').update('blob '+html.length).update(Buffer.from([0])).update(html).digest('hex');
assert.equal(blob,'27f7bffa13274e7a1b6c2a548ba04913434f5c10','historical reference required');
const markup=html.toString('utf8'),start=markup.indexOf('<script>')+8,end=markup.indexOf('</script>',start),src=markup.slice(start,end);
const substitutions=[["n.gold+=value;t.stock[g]++;n.cargo[g]--;sold++;trainAbility(n,'trade');","n.gold+=value;t.stock[g]++;n.cargo[g]--;sold++;__merchantTrade(n,'sale',g,1,value,'market');trainAbility(n,'trade');"],["n.gold-=cost;t.stock[o.g]-=CONFIG.npc.tradeQty;n.cargo[o.g]=CONFIG.npc.tradeQty;trainAbility(n,'trade');","n.gold-=cost;t.stock[o.g]-=CONFIG.npc.tradeQty;n.cargo[o.g]=CONFIG.npc.tradeQty;__merchantTrade(n,'buy',o.g,CONFIG.npc.tradeQty,cost,'market');trainAbility(n,'trade');"],["t.stock[1]++;n.cargo[1]--;n.gold+=value;sold++;trainAbility(n,'trade');","t.stock[1]++;n.cargo[1]--;n.gold+=value;sold++;__merchantTrade(n,'sale',1,1,value,'market');trainAbility(n,'trade');"],["n.gold-=p;t.stock[0]--;n.food=personalFood(n)+1;bought++;marketBought++;","n.gold-=p;t.stock[0]--;n.food=personalFood(n)+1;bought++;marketBought++;__merchantProvision(n,1,p,'market');"],["n.cargo[0]-=qty;n.food=personalFood(n)+qty;","n.cargo[0]-=qty;n.food=personalFood(n)+qty;__basisConvert(n,qty);"],["if(!movePersonGood(n,issuer,q.g,source,need.purpose,need.route))return false;\n    n.gold+=q.escrow;","if(!movePersonGood(n,issuer,q.g,source,need.purpose,need.route))return false;\n    n.gold+=q.escrow;__basisTransfer(n,issuer,q.g,source,need.purpose,q.escrow,'contract');"],["if(o.p){if(!movePersonGood(o.p,n,g,o.source,'cargo'))return false;o.p.gold+=o.cost;trainAbility(o.p,'trade')}\n  else{t.stock[g]--;n.cargo[g]++}","if(o.p){if(!movePersonGood(o.p,n,g,o.source,'cargo'))return false;o.p.gold+=o.cost;__basisTransfer(o.p,n,g,o.source,'cargo',o.cost);trainAbility(o.p,'trade')}\n  else{t.stock[g]--;n.cargo[g]++;__basisMarket(n,'buy',g,1,o.cost)}"]];
let instrumented=src;for(const [before,after] of substitutions){assert.equal(instrumented.split(before).length,2,'exact hook: '+before);instrumented=instrumented.replace(before,after)}
function merchantObservation(seed,days,enabled){
 commit=()=>{};newGame('商貨持有期觀測',String(seed));
 const open=new Map(),closed=[],censored=[],anomalies=[];let orphanSales=0;
 const basis=new Map(),basisStats={generated:0,acquired:0,acquiredCash:0,consumed:0,consumedCash:0,sold:0,soldCostBasis:0,transferred:0,departed:0,departedCash:0};
 const tracked=n=>n!==s.player&&!!n.role;
 const bins=n=>{const x=basis.get(n.id);if(!x)throw Error('missing cost ledger '+n.id);return x};
 const qty=(n,k)=>k==='food'?personalFood(n):n.cargo[Number(k)];
 const check=(n)=>{if(!tracked(n))return;const x=bins(n);for(const k of ['food','0','1'])if(x[k].length!==qty(n,k))throw Error('FIFO inventory mismatch '+n.id+'/'+k+'/'+s.worldMinute+' expected '+qty(n,k)+' got '+x[k].length)};
 function init(n){if(!tracked(n)||basis.has(n.id))return;const x={food:[],'0':[],'1':[]};for(const k of Object.keys(x))for(let i=0;i<qty(n,k);i++){x[k].push({cash:0,origin:'generated'});basisStats.generated++}basis.set(n.id,x);check(n)}
 function put(n,k,units,cash,origin){if(!tracked(n))return;if(!Number.isSafeInteger(units)||units<0||!Number.isSafeInteger(cash)||cash<0||units&&cash%units!==0)throw Error('invalid unit cost');const x=bins(n)[k];for(let i=0;i<units;i++)x.push({cash:cash/units,origin});if(origin==='purchase'||origin==='contract'){basisStats.acquired+=units;basisStats.acquiredCash+=cash;}else if(origin==='gather')basisStats.generated+=units;}
 function take(n,k,units){if(!tracked(n))throw Error('unexpected PC transfer in world-only run');const x=bins(n)[k];if(!Number.isSafeInteger(units)||units<0||x.length<units)throw Error('basis underflow '+n.id+'/'+k);return x.splice(0,units)}
 const cashOf=lots=>lots.reduce((a,l)=>a+l.cash,0);
 function transfer(seller,buyer,g,source,purpose,cost,origin='purchase'){
  const sk=source==='food'?'food':String(g);
  basisStats.soldCostBasis+=cashOf(take(seller,sk,1));basisStats.sold++;
  if(purpose==='food'||purpose==='cargo')put(buyer,purpose==='food'?'food':String(g),1,cost,origin);
  check(seller);check(buyer);
 }
 function basisMarket(n,side,g,units,cash){if(side==='buy')put(n,String(g),units,cash,'purchase');else{basisStats.soldCostBasis+=cashOf(take(n,String(g),units));basisStats.sold+=units}check(n)}
 function basisProvision(n,units,cash){put(n,'food',units,cash,'purchase');check(n)}
 function basisConvert(n,units){bins(n).food.push(...take(n,'0',units));basisStats.transferred+=units;check(n)}
 const inventoryCost=n=>[cashOf(bins(n)['0']),cashOf(bins(n)['1'])];
 const actor=n=>n?.role==='商人',cargo=n=>[...n.cargo],sum=a=>a[0]+a[1];
 const add=(a,k,v)=>a[k]=(a[k]??0)+v;
 function finish(n,reason){
  const e=open.get(n.id);if(!e)return;
  e.endMinute=s.worldMinute;e.duration=s.worldMinute-e.startMinute;e.finalCargo=cargo(n);e.finalGold=n.gold;e.endLoc=n.loc;e.reason=reason;
  e.remainingCargoAcquisitionCash=inventoryCost(n);e.mealAcquisitionCash??=0;e.cashBasisMargin=e.saleGold-e.buyGold-e.fare-e.mealAcquisitionCash;
  e.cashDelta=e.finalGold-e.initialGold;
  e.tradeMargin=e.saleGold-e.buyGold;
  e.afterFare=e.tradeMargin-e.fare;
  e.commerceCashAfterProvisions=e.afterFare-e.foodCash;
  e.estimatedOperatingMargin=e.afterFare-e.consumedFoodReplacementValue;
  e.clean=reason==='sold'&&!e.otherCargoChanges.length&&sum(e.finalCargo)===0&&e.bought[0]===e.sold[0]&&e.bought[1]===e.sold[1];
  if(reason==='sold'||reason==='cargo depleted without matched sale')closed.push(e);else censored.push(e);
  open.delete(n.id);
 }
 function review(n){
  const e=open.get(n.id);if(!e)return;
  if(e.held.some((q,g)=>q!==n.cargo[g])){
   e.otherCargoChanges.push({minute:s.worldMinute,expected:[...e.held],actual:cargo(n)});
   e.held=cargo(n);
   if(!sum(e.held))finish(n,'cargo depleted without matched sale');
  }
 }
 function trade(n,side,g,qty,cost,channel){
  if(!actor(n))return;
  let e=open.get(n.id);
  const previous=cargo(n);previous[g]+=side==='buy'?-qty:qty;
  if(e&&e.held.some((q,i)=>q!==previous[i])){
    e.otherCargoChanges.push({minute:s.worldMinute,expected:[...e.held],actual:previous});
    e.held=[...previous];
  }
  if(side==='buy'&&!e){
   e={id:n.id,role:n.role,visitor:isVisitor(n),startMinute:s.worldMinute,startLoc:n.loc,initialGold:n.gold+cost,openingCargo:previous,held:previous,bought:[0,0],sold:[0,0],buyGold:0,saleGold:0,fare:0,foodCash:0,foodPurchased:0,foodConsumed:0,consumedFoodReplacementValue:0,activityMinutes:{},travelModes:{},transactions:[],otherCargoChanges:[],equipmentNet:0};
   if(sum(previous))e.otherCargoChanges.push({minute:s.worldMinute,reason:'opening noncommercial or untracked cargo',actual:previous});
   open.set(n.id,e);
  }
  if(!e){if(side==='sale')orphanSales+=qty;return}
  if(side==='buy'){e.bought[g]+=qty;e.buyGold+=cost}else{e.sold[g]+=qty;e.saleGold+=cost}
  e.held=cargo(n);e.transactions.push({minute:s.worldMinute,side,g,qty,cost,channel,loc:n.loc});
  if(side==='sale'&&!sum(e.held))finish(n,'sold');
 }
 function provision(n,qty,cost,channel){
  const e=open.get(n.id);if(!e)return;
  e.foodPurchased+=qty;e.foodCash+=cost;
 }
 if(enabled){
  for(const n of [...s.npcs,...(s.dormantVisitors??[])])init(n);
  __merchantTrade=(n,side,g,units,cash,channel)=>{basisMarket(n,side,g,units,cash);trade(n,side,g,units,cash,channel)};
  __merchantProvision=(n,units,cash,channel)=>{basisProvision(n,units,cash);provision(n,units,cash,channel)};
  __basisConvert=basisConvert;__basisTransfer=transfer;__basisMarket=basisMarket;
  const spawn=spawnVisitor;spawnVisitor=function(){const out=spawn();for(const n of s.npcs)init(n);return out};
  const produce=npcProduce;npcProduce=function(n,...args){const before=[personalFood(n),...cargo(n)],out=produce(n,...args),after=[personalFood(n),...cargo(n)];for(let i=0;i<3;i++){const d=after[i]-before[i];if(d<0)throw Error('unexpected production debit');if(d)put(n,['food','0','1'][i],d,0,'gather')}check(n);return out};
  const sg=settlePersonGood;
  settlePersonGood=function(seller,buyer,g,source,purpose,side){
   const oldSeller=seller.gold,oldBuyer=buyer.gold,ok=sg(seller,buyer,g,source,purpose,side);
   if(ok){
    transfer(seller,buyer,g,source,purpose,oldBuyer-buyer.gold);
    if(source==='cargo')trade(seller,'sale',g,1,seller.gold-oldSeller,'person');
    if(purpose==='cargo')trade(buyer,'buy',g,1,oldBuyer-buyer.gold,'person');
    if(purpose==='food')provision(buyer,1,oldBuyer-buyer.gold,'person');
   }
   return ok;
  };
  const tr=startNpcTravel;
  startNpcTravel=function(n,...a){const b=n.gold,ok=tr(n,...a),e=open.get(n.id);if(e&&ok&&n.npcActivity?.kind==='travel'){const paid=b-n.gold;if(paid<0)throw Error('negative fare');e.fare+=paid}return ok};
  const meal=npcMeal;
  npcMeal=function(n){const before=personalFood(n),out=meal(n),used=before-personalFood(n),e=open.get(n.id);if(used){const lots=take(n,'food',used),cost=cashOf(lots);basisStats.consumed+=used;basisStats.consumedCash+=cost;if(e){e.foodConsumed+=used;e.consumedFoodReplacementValue+=used*price(n.loc,0);e.mealAcquisitionCash=(e.mealAcquisitionCash??0)+cost;e.mealOrigins??={};for(const l of lots)add(e.mealOrigins,l.origin,1)}}check(n);return out};
  const equip=npcEquipmentDecision;
  npcEquipmentDecision=function(n){const old=n.gold,out=equip(n),e=open.get(n.id);if(e)e.equipmentNet+=n.gold-old;return out};
  const need=advanceNpcNeeds;
  advanceNpcNeeds=function(step){
   for(const n of s.npcs){check(n);review(n);const e=open.get(n.id),a=n.npcActivity;if(!e||!a)continue;add(e.activityMinutes,a.kind,step);if(a.kind==='travel')add(e.travelModes,a.road.mode,step)}
   return need(step);
  };
  const expire=expireVisitors;
  expireVisitors=function(){const old=s.npcs.filter(isVisitor),out=expire(),remaining=new Set([...s.npcs,...(s.dormantVisitors??[])].map(n=>n.id));for(const n of old)if(!s.npcs.includes(n)){finish(n,'visitor departure');if(!remaining.has(n.id)){const x=bins(n),lots=[...x.food,...x['0'],...x['1']];basisStats.departed+=lots.length;basisStats.departedCash+=cashOf(lots);basis.delete(n.id)}}return out};
  const prep=prepareNpcActivities;
  prepareNpcActivities=function(){const out=prep();for(const n of s.npcs)review(n);return out};
 }
 for(let i=0;i<days;i++){advanceWorldDay();if(!valid(s))throw Error('invalid '+seed+' day '+(i+1));if(enabled)for(const n of s.npcs){check(n);review(n)}}
 if(enabled)for(const n of s.npcs)if(open.has(n.id))finish(n,'horizon');
 if(open.size)throw Error('unclosed observation episode');
 if(enabled){const remaining=[...basis.values()].flatMap(x=>[...x.food,...x['0'],...x['1']]);basisStats.remaining=remaining.length;basisStats.remainingCash=cashOf(remaining);if(basisStats.generated+basisStats.acquired-basisStats.sold-basisStats.consumed-basisStats.departed!==basisStats.remaining)throw Error('unit cost ledger does not reconcile');if(basisStats.acquiredCash-basisStats.soldCostBasis-basisStats.consumedCash-basisStats.departedCash!==basisStats.remainingCash)throw Error('cash cost ledger does not reconcile')}
 return {seed,days,closed,censored,orphanSales,basisStats,state:JSON.stringify(s)};
}
function summarize(r){
 const clean=r.closed.filter(e=>e.clean),sumBy=(key)=>clean.reduce((a,e)=>a+e[key],0);
 return {seed:r.seed,days:r.days,closed:r.closed.length,clean:clean.length,censored:r.censored.length,mixed:r.closed.length-clean.length,orphanSales:r.orphanSales,buyGold:sumBy('buyGold'),saleGold:sumBy('saleGold'),fare:sumBy('fare'),foodCash:sumBy('foodCash'),foodConsumed:sumBy('foodConsumed'),tradeMargin:sumBy('tradeMargin'),afterFare:sumBy('afterFare'),commerceCashAfterProvisions:sumBy('commerceCashAfterProvisions'),estimatedOperatingMargin:sumBy('estimatedOperatingMargin'),cashDelta:sumBy('cashDelta'),elapsed:sumBy('duration'),equipmentNet:sumBy('equipmentNet'),positiveAfterFare:clean.filter(e=>e.afterFare>0).length,positiveEstimated:clean.filter(e=>e.estimatedOperatingMargin>0).length,mealAcquisitionCash:sumBy('mealAcquisitionCash'),cashBasisMargin:sumBy('cashBasisMargin'),positiveCashBasis:clean.filter(e=>e.cashBasisMargin>0).length,unsoldCargoAcquisitionCash:r.censored.reduce((a,e)=>a+e.remainingCargoAcquisitionCash.reduce((v,c)=>v+c,0),0),unsoldCargoQty:r.censored.reduce((a,e)=>a+e.finalCargo[0]+e.finalCargo[1],0),example:clean[0]??null};
}
function run(src,seed,days,enabled){const ctx=vm.createContext({document:{getElementById:()=>({innerHTML:''})},localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},confirm:()=>true,__merchantTrade:()=>{},__merchantProvision:()=>{},__basisConvert:()=>{},__basisTransfer:()=>{},__basisMarket:()=>{}});vm.runInContext(src,ctx);return JSON.parse(vm.runInContext('JSON.stringify(('+merchantObservation.toString()+')('+seed+','+days+','+enabled+'))',ctx));}
const check=Math.min(days,30);assert.equal(run(src,42,check,false).state,run(instrumented,42,check,true).state,'observer state equality');
const runs=seeds.map(seed=>{const {state,...r}=run(instrumented,seed,days,true);return {...r,summary:summarize(r),finalStateSHA256:crypto.createHash('sha256').update(state).digest('hex')};});
const report={referenceCommit:'09d34bd5884bbbd3e6fc9f04320f3e37ffa86d27',htmlBlob:blob,sourceSHA256:crypto.createHash('sha256').update(html).digest('hex'),notes:'Commercial cargo episode starts with actual purchase for resale, ends with all matched units sold. Unmatched inventory changes are mixed; visitor exits and horizon are censored, not realized losses. Sale margin, fare and provisioning cash are separate. Consumed ration replacement value is a post-hoc estimate at actor loc (origin town while traveling), not actual acquisition cost; no effect on decisions. Cash delta includes all other income/expense. FIFO is an accounting convention for fungible rations/cargo: actual paid acquisition cash, generated/gathered lots zero cash (not zero labor or opportunity cost). Contract delivered goods use actual reward as acquisition cash. Censored episodes retain historical remaining cargo cost, not realized loss or sale value. Time and equipment net reported separately. Do not infer commercial profit from cash delta or treat all episodes as clean.',runs};const data=JSON.stringify(report,null,2)+String.fromCharCode(10);if(output)fs.writeFileSync(output,data);else process.stdout.write(data);
