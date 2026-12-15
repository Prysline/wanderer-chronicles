'use strict';
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const file=process.argv[2],days=Number(process.argv[3]||30),output=process.argv[4],seeds=process.argv[5]?process.argv[5].split(',').map(Number):[1,42,12345,20261208,4294967295];
assert(file&&Number.isSafeInteger(days)&&days>=1&&days<=1825&&seeds.every(s=>Number.isInteger(s)&&s>=1&&s<=4294967295),'usage: node tests/economy-merchant-reference.cjs reference.html days output.json seeds');
const html=fs.readFileSync(file),blob=crypto.createHash('sha1').update('blob '+html.length).update(Buffer.from([0])).update(html).digest('hex');
assert.equal(blob,'27f7bffa13274e7a1b6c2a548ba04913434f5c10','historical reference required');
const markup=html.toString('utf8'),start=markup.indexOf('<script>')+8,end=markup.indexOf('</script>',start),src=markup.slice(start,end);
const substitutions=[["n.gold+=value;t.stock[g]++;n.cargo[g]--;sold++;trainAbility(n,'trade');","n.gold+=value;t.stock[g]++;n.cargo[g]--;sold++;__merchantTrade(n,'sale',g,1,value,'market');trainAbility(n,'trade');"],["n.gold-=cost;t.stock[o.g]-=CONFIG.npc.tradeQty;n.cargo[o.g]=CONFIG.npc.tradeQty;trainAbility(n,'trade');","n.gold-=cost;t.stock[o.g]-=CONFIG.npc.tradeQty;n.cargo[o.g]=CONFIG.npc.tradeQty;__merchantTrade(n,'buy',o.g,CONFIG.npc.tradeQty,cost,'market');trainAbility(n,'trade');"],["t.stock[1]++;n.cargo[1]--;n.gold+=value;sold++;trainAbility(n,'trade');","t.stock[1]++;n.cargo[1]--;n.gold+=value;sold++;__merchantTrade(n,'sale',1,1,value,'market');trainAbility(n,'trade');"],["n.gold-=p;t.stock[0]--;n.food=personalFood(n)+1;bought++;marketBought++;","n.gold-=p;t.stock[0]--;n.food=personalFood(n)+1;bought++;marketBought++;__merchantProvision(n,1,p,'market');"]];
let instrumented=src;for(const [before,after] of substitutions){assert.equal(instrumented.split(before).length,2,'exact hook: '+before);instrumented=instrumented.replace(before,after)}
function merchantObservation(seed,days,enabled){
 commit=()=>{};newGame('商貨持有期觀測',String(seed));
 const open=new Map(),closed=[],censored=[],anomalies=[];let orphanSales=0;
 const actor=n=>n?.role==='商人',cargo=n=>[...n.cargo],sum=a=>a[0]+a[1];
 const add=(a,k,v)=>a[k]=(a[k]??0)+v;
 function finish(n,reason){
  const e=open.get(n.id);if(!e)return;
  e.endMinute=s.worldMinute;e.duration=s.worldMinute-e.startMinute;e.finalCargo=cargo(n);e.finalGold=n.gold;e.endLoc=n.loc;e.reason=reason;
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
  __merchantTrade=trade;__merchantProvision=provision;
  const sg=settlePersonGood;
  settlePersonGood=function(seller,buyer,g,source,purpose,side){
   const oldSeller=seller.gold,oldBuyer=buyer.gold,ok=sg(seller,buyer,g,source,purpose,side);
   if(ok){
    if(source==='cargo')trade(seller,'sale',g,1,seller.gold-oldSeller,'person');
    if(purpose==='cargo')trade(buyer,'buy',g,1,oldBuyer-buyer.gold,'person');
    if(purpose==='food')provision(buyer,1,oldBuyer-buyer.gold,'person');
   }
   return ok;
  };
  const tr=startNpcTravel;
  startNpcTravel=function(n,...a){const b=n.gold,ok=tr(n,...a),e=open.get(n.id);if(e&&ok&&n.npcActivity?.kind==='travel'){const paid=b-n.gold;if(paid<0)throw Error('negative fare');e.fare+=paid}return ok};
  const meal=npcMeal;
  npcMeal=function(n){const before=personalFood(n),out=meal(n),used=before-personalFood(n),e=open.get(n.id);if(e&&used){e.foodConsumed+=used;e.consumedFoodReplacementValue+=used*price(n.loc,0)}return out};
  const equip=npcEquipmentDecision;
  npcEquipmentDecision=function(n){const old=n.gold,out=equip(n),e=open.get(n.id);if(e)e.equipmentNet+=n.gold-old;return out};
  const need=advanceNpcNeeds;
  advanceNpcNeeds=function(step){
   for(const n of s.npcs){review(n);const e=open.get(n.id),a=n.npcActivity;if(!e||!a)continue;add(e.activityMinutes,a.kind,step);if(a.kind==='travel')add(e.travelModes,a.road.mode,step)}
   return need(step);
  };
  const expire=expireVisitors;
  expireVisitors=function(){const old=s.npcs.filter(n=>open.has(n.id)),out=expire();for(const n of old)if(!s.npcs.includes(n))finish(n,'visitor departure');return out};
  const prep=prepareNpcActivities;
  prepareNpcActivities=function(){const out=prep();for(const n of s.npcs)review(n);return out};
 }
 for(let i=0;i<days;i++){advanceWorldDay();if(!valid(s))throw Error('invalid '+seed+' day '+(i+1));if(enabled)for(const n of s.npcs)review(n)}
 if(enabled)for(const n of s.npcs)if(open.has(n.id))finish(n,'horizon');
 if(open.size)throw Error('unclosed observation episode');
 return {seed,days,closed,censored,orphanSales,state:JSON.stringify(s)};
}
function summarize(r){
 const clean=r.closed.filter(e=>e.clean),sumBy=(key)=>clean.reduce((a,e)=>a+e[key],0);
 return {seed:r.seed,days:r.days,closed:r.closed.length,clean:clean.length,censored:r.censored.length,mixed:r.closed.length-clean.length,orphanSales:r.orphanSales,buyGold:sumBy('buyGold'),saleGold:sumBy('saleGold'),fare:sumBy('fare'),foodCash:sumBy('foodCash'),foodConsumed:sumBy('foodConsumed'),tradeMargin:sumBy('tradeMargin'),afterFare:sumBy('afterFare'),commerceCashAfterProvisions:sumBy('commerceCashAfterProvisions'),estimatedOperatingMargin:sumBy('estimatedOperatingMargin'),cashDelta:sumBy('cashDelta'),elapsed:sumBy('duration'),equipmentNet:sumBy('equipmentNet'),positiveAfterFare:clean.filter(e=>e.afterFare>0).length,positiveEstimated:clean.filter(e=>e.estimatedOperatingMargin>0).length,example:clean[0]??null};
}
function run(src,seed,days,enabled){const ctx=vm.createContext({document:{getElementById:()=>({innerHTML:''})},localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},confirm:()=>true,__merchantTrade:()=>{},__merchantProvision:()=>{}});vm.runInContext(src,ctx);return JSON.parse(vm.runInContext('JSON.stringify(('+merchantObservation.toString()+')('+seed+','+days+','+enabled+'))',ctx));}
const check=Math.min(days,30);assert.equal(run(src,42,check,false).state,run(instrumented,42,check,true).state,'observer state equality');
const runs=seeds.map(seed=>{const {state,...r}=run(instrumented,seed,days,true);return {...r,summary:summarize(r),finalStateSHA256:crypto.createHash('sha256').update(state).digest('hex')};});
const report={referenceCommit:'09d34bd5884bbbd3e6fc9f04320f3e37ffa86d27',htmlBlob:blob,sourceSHA256:crypto.createHash('sha256').update(html).digest('hex'),notes:'Commercial cargo episode starts with actual purchase for resale, ends with all matched units sold. Unmatched inventory changes are mixed; visitor exits and horizon are censored, not realized losses. Sale margin, fare and provisioning cash are separate. Consumed ration replacement value is a post-hoc estimate at actor loc (origin town while traveling), not actual acquisition cost; no effect on decisions. Cash delta includes all other income/expense. Time and equipment net reported separately. Do not infer commercial profit from cash delta or treat all episodes as clean.',runs};const data=JSON.stringify(report,null,2)+String.fromCharCode(10);if(output)fs.writeFileSync(output,data);else process.stdout.write(data);
