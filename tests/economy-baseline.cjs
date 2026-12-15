'use strict';
// Historical v0.4-C economy observer. No production code or balance changes.
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),path=require('node:path'),assert=require('node:assert/strict');
const fixedBlob='27f7bffa13274e7a1b6c2a548ba04913434f5c10';
const file=process.argv[2]||path.join(__dirname,'../index.html');
const days=Number(process.argv[3]||30);
const output=process.argv[4];
const checkpoint=process.argv[6]?JSON.parse(fs.readFileSync(process.argv[6],'utf8')):null;
const segmentEnd=Number(process.argv[7]||days);
assert(Number.isInteger(segmentEnd)&&segmentEnd>=1&&segmentEnd<=days,'segment end');
const seeds=process.argv[5]?process.argv[5].split(',').map(Number):[1,42,12345,20261208,4294967295,7,2026];
assert(Number.isSafeInteger(days)&&days>=1&&days<=1825,'days: 1..1825');
assert(seeds.length&&seeds.every(x=>Number.isInteger(x)&&x>=1&&x<=4294967295),'positive uint32 seeds');
const html=fs.readFileSync(file);
const blob=crypto.createHash('sha1').update('blob '+html.length).update(Buffer.from([0])).update(html).digest('hex');
assert.equal(blob,fixedBlob,'Use git show 09d34bd:index.html to obtain the frozen reference HTML; do not overwrite original baseline.');
if(checkpoint){assert.equal(checkpoint.checkpointVersion,1,'checkpoint version');assert.equal(checkpoint.htmlBlob,blob,'checkpoint historical core');assert.equal(checkpoint.stateSHA256,crypto.createHash('sha256').update(checkpoint.state).digest('hex'),'checkpoint state integrity');}
const markup=html.toString('utf8'),start=markup.indexOf('<script>')+8,end=markup.indexOf('</script>',start);
assert(start>=8&&end>start,'game script present');
const source=markup.slice(start,end);
const needle="t.stock[g]=clamp(t.stock[g]+production-rand(...(food?lifeConfig.foodConsumption:CONFIG.market.consumption)),0,marketCap(g))",replacement="const baselineOld=t.stock[g],baselineConsumption=rand(...(food?lifeConfig.foodConsumption:CONFIG.market.consumption));t.stock[g]=clamp(baselineOld+production-baselineConsumption,0,marketCap(g));__baselineBackground(i,g,baselineOld,production,baselineConsumption,t.stock[g])";
assert.equal(source.split(needle).length,2,'exactly one historical background hook');
const instrumented=source.replace(needle,replacement);
function observeEconomy(seed,days,instrument=true,resume=null,segmentEnd=days){
  commit=()=>{};
  if(resume){s=attachWorldClock(JSON.parse(resume.state));if(!valid(s)||resume.report.seed!==seed||resume.report.days!==days||resume.report.validDays>=segmentEnd)throw Error('invalid checkpoint');}else newGame('經濟基準',String(seed));
  const A=(x,m)=>{if(!x)throw Error(m+' @ '+seed+'/'+s.worldMinute)};
  const keys=['gold','escrow','rations','cargoFood','cargoHerb','marketFood','marketHerb','naturalFood','naturalHerb'];
  const zero=()=>Object.fromEntries(keys.map(k=>[k,0]));
  const add=(a,b,sign=1)=>{for(const k of keys)a[k]+=sign*b[k];return a};
  const bump=(a,k,n=1)=>{a[k]=(a[k]||0)+n};
  const people=()=>[s.player,...s.npcs,...(s.dormantVisitors??[])];
  const snap=()=>{
    const v=zero(),wallets={};
    for(const n of people()){
      wallets[n.id]=n.gold;v.gold+=n.gold;v.rations+=n.food??0;v.cargoFood+=n.cargo?.[0]??0;v.cargoHerb+=(n.cargo?.[1]??0)+(n===s.player?n.herb:0);
    }
    for(const q of personalQuests())v.escrow+=q.escrow??0;
    for(const t of s.towns){v.marketFood+=t.stock[0];v.marketHerb+=t.stock[1]}
    for(const [id,q] of Object.entries(s.placeState.stocks))v[resourceById(id).kind==='food'?'naturalFood':'naturalHerb']+=q;
    return {v,wallets};
  };
  const diff=(b,a)=>add({...a},b,-1);
  const report=resume?resume.report:{seed,days,initial:snap().v,events:{},residentActivity:{},residentGoal:{},residentRoleActivity:{},residentDaily:{},market:s.towns.map(()=>({foodEmpty:0,foodFull:0,herbEmpty:0,herbFull:0,foodStockSum:0,herbStockSum:0,dangerSum:0})),background:s.towns.map(()=>[0,1].map(()=>({production:0,requestedConsumption:0,net:0,upperClamp:0,lowerClamp:0}))),gather:{requested:0,granted:0,unallocated:0,food:0,herb:0},meals:0,work:{},contracts:{published:0,accepted:0,completed:0,closed:0},visitors:{arrivals:{},reunions:{},departures:{}},checkpoints:{},merchantCalls:{purchases:0,sales:0,spent:0,received:0,netCallCash:0},unclassified:zero()};
  const stack=[],totals=resume?{...report.accountedDelta}:zero();
  const walletDelta=(b,a)=>Object.fromEntries([...new Set([...Object.keys(b),...Object.keys(a)])].map(id=>[id,(a[id]??0)-(b[id]??0)]).filter(([,v])=>v));
  function record(name,d,wd={},called=true){
    const row=report.events[name]??(report.events[name]={calls:0,net:zero(),positive:zero(),negative:zero(),walletIn:0,walletOut:0});
    if(called)row.calls++;
    for(const k of keys){row.net[k]+=d[k];if(d[k]>0)row.positive[k]+=d[k];else row.negative[k]-=d[k]}
    for(const [id,v] of Object.entries(wd)){
      if(v>0)row.walletIn+=v;else row.walletOut-=v;
      if(+id>1&&+id<=11){
        const p=report.residentDaily[id]??(report.residentDaily[id]={role:s.npcs.find(n=>n.id===+id)?.role,lowGold:0,lowFood:0,zeroSatiety:0,activity:{},cashIn:0,cashOut:0});
        if(v>0)p.cashIn+=v;else p.cashOut-=v;
      }
    }
    A(Object.values(wd).reduce((a,b)=>a+b,0)===d.gold,'wallet delta does not match pool');
    add(totals,d);
  }
  function child(d,wd={}){if(stack.length){const parent=stack.at(-1);add(parent.v,d);for(const [id,v] of Object.entries(wd))bump(parent.wallets,id,v)}}
  function wrap(name,fn,post){
    return function(...args){
      const b=snap(),frame={v:zero(),wallets:{}};stack.push(frame);
      const result=fn.apply(this,args),a=snap();
      const d=diff(b.v,a.v),wd=walletDelta(b.wallets,a.wallets);stack.pop();
      const own=diff(frame.v,d),ownWallet=walletDelta(frame.wallets,wd);record(name,own,ownWallet);child(d,wd);
      if(post)post(result,args,b.v,d,own);
      return result;
    };
  }
  const resident=()=>s.npcs.filter(n=>!isVisitor(n));
  const residentRow=n=>report.residentDaily[n.id]??(report.residentDaily[n.id]={role:n.role,lowGold:0,lowFood:0,zeroSatiety:0,activity:{},cashIn:0,cashOut:0});
  if(instrument){
    const originalNeeds=advanceNpcNeeds;
    advanceNpcNeeds=function(step){
      for(const n of resident()){
        const a=n.npcActivity;if(!a)continue;
        bump(report.residentActivity,a.kind,step);bump(report.residentGoal,a.goal,step);bump(report.residentRoleActivity,n.role+'|'+a.kind,step);
        bump(residentRow(n).activity,a.kind,step);
      }return originalNeeds(step);
    };
    const meal=npcMeal;
    npcMeal=function(n){
      const b=personalFood(n),out=meal(n),used=b-personalFood(n);
      if(used){report.meals+=used;const d=zero();d.rations=-used;record('npcMeal',d);child(d)}
      return out;
    };
    const gather=settleGatherClaims;
    settleGatherClaims=wrap('settleGatherClaims',gather,(out,args,b,d)=>{
      let food=0,herb=0;
      for(const c of out.values()){
        if(!c.id)continue;
        const qty=c.baseGranted+c.toolGranted;
        report.gather.requested+=c.requested;report.gather.granted+=qty;report.gather.unallocated+=c.requested-qty;
        if(resourceById(c.id).kind==='food')food+=qty;else herb+=qty;
      }
      A(d.naturalFood===-food&&d.naturalHerb===-herb,'natural withdrawal differs from grants');
      report.gather.food+=food;report.gather.herb+=herb;
    });
    const work=consumeTownWorkSlot;
    consumeTownWorkSlot=wrap('consumeTownWorkSlot',work,out=>{if(out)bump(report.work,out)});
    const spawn=spawnVisitor;
    spawnVisitor=wrap('spawnVisitor',function(){
      const old=new Set(s.npcs.map(n=>n.id)),sleep=new Set((s.dormantVisitors??[]).map(n=>n.id));
      const out=spawn();
      for(const n of s.npcs)if(!old.has(n.id))bump(sleep.has(n.id)?report.visitors.reunions:report.visitors.arrivals,n.role+'|'+n.loc);
      return out;
    });
    const expire=expireVisitors;
    expireVisitors=wrap('expireVisitors',function(){
      const old=s.npcs.filter(isVisitor);const out=expire(),remaining=new Set(s.npcs.map(n=>n.id)),sleep=new Set((s.dormantVisitors??[]).map(n=>n.id));
      for(const n of old)if(!remaining.has(n.id))bump(report.visitors.departures,n.role+'|'+(sleep.has(n.id)?'dormant':'external'));
      return out;
    });
    const publish=publishPersonContracts;
    publishPersonContracts=wrap('publishPersonContracts',function(){const id=s.personalQuestId??0,out=publish();report.contracts.published+=(s.personalQuestId??0)-id;return out});
    const conserved=(out,args,b,d)=>{A(d.gold+d.escrow===0,'internal payment/escrow not conserved')};
    const accept=acceptContract,finish=finishContract,close=closeContract;
    acceptContract=wrap('acceptContract',accept,(...a)=>{conserved(...a);if(a[0])report.contracts.accepted++});
    finishContract=wrap('finishContract',finish,(...a)=>{conserved(...a);if(a[0])report.contracts.completed++});
    closeContract=wrap('closeContract',close,(...a)=>{conserved(...a);if(a[0])report.contracts.closed++});
    settlePersonGood=wrap('settlePersonGood',settlePersonGood,conserved);
    settlePersonGear=wrap('settlePersonGear',settlePersonGear,conserved);
    const merchant=npcPersonalMerchant;
    npcPersonalMerchant=wrap('npcPersonalMerchant',function(n){
      const gold=n.gold,cargo=n.cargo[0]+n.cargo[1],out=merchant(n);
      const change=n.cargo[0]+n.cargo[1]-cargo,cash=n.gold-gold;
      if(change>0){report.merchantCalls.purchases++;report.merchantCalls.spent+=Math.max(0,-cash)}
      if(change<0){report.merchantCalls.sales++;report.merchantCalls.received+=Math.max(0,cash)}
      report.merchantCalls.netCallCash+=cash;
      return out;
    });
    for(const name of ['updateWorld','prepareNpcActivities','settleNpcActivities','npcProduce','buyNpcFood','npcSellHerbs','npcUseHerb','npcEquipmentDecision','startNpcTravel','npcEmergencyProvision','contractBuyGood','contractBuyGear','recoverResourceStocks','generateResourcePoint']){
      const wrapped=wrap(name,eval(name));eval(name+'=wrapped');
    }
    __baselineBackground=(i,g,old,produced,requested,after)=>{
      const x=report.background[i][g];x.production+=produced;x.requestedConsumption+=requested;
      x.net+=after-old;x.upperClamp+=Math.max(0,old+produced-requested-after);
      x.lowerClamp+=Math.max(0,after-(old+produced-requested));
    };
  }
  const initialWallets=resume?resume.initialWallets:snap().wallets;
  for(let day=(resume?resume.report.validDays:0)+1;day<=segmentEnd;day++){
    const before=snap().v,prior={...totals};advanceWorldDay();A(valid(s),'invalid save');
    if(instrument){
      const residual=diff(diff(prior,totals),diff(before,snap().v));
      add(report.unclassified,residual);
      A(keys.every(k=>residual[k]===0),'unclassified asset change '+JSON.stringify(residual));
    }
    const residents=resident();
    for(const n of residents){
      const p=residentRow(n);
      p.lowGold+=Number(n.gold<5);p.lowFood+=Number(personalFood(n)<3);p.zeroSatiety+=Number(n.satiety===0);
      p.lastGold=n.gold;p.lastFood=personalFood(n);
    }
    s.towns.forEach((t,i)=>{const x=report.market[i];x.foodEmpty+=Number(t.stock[0]===0);x.foodFull+=Number(t.stock[0]===marketCap(0));x.herbEmpty+=Number(t.stock[1]===0);x.herbFull+=Number(t.stock[1]===marketCap(1));x.foodStockSum+=t.stock[0];x.herbStockSum+=t.stock[1];x.dangerSum+=t.danger});
    if([1,7,30,90,365,1825,days].includes(day))report.checkpoints[day]={gold:residents.reduce((v,n)=>v+n.gold,0),lowGold:residents.filter(n=>n.gold<5).length,lowFood:residents.filter(n=>personalFood(n)<3).length};
  }
  report.final=snap().v;report.accountedDelta=totals;report.validDays=segmentEnd;
  if(instrument){
    A(keys.every(k=>report.final[k]-report.initial[k]===totals[k]),'report reconciliation');
    for(const [id,row] of Object.entries(report.residentDaily)){
      row.initialGold=initialWallets[id];A(row.lastGold-row.initialGold===row.cashIn-row.cashOut,'resident wallet reconciliation '+id);
    }
  }
  return {report,state:JSON.stringify(s),initialWallets};
}
function reproduceWoodland(){
  commit=()=>{};newGame('零成果合成壓力觀測','12345');CONFIG.visitor.maxActive=0;CONFIG.personQuest.enabled=false;CONFIG.personTrade.enabled=false;
  const A=(x,m)=>{if(!x)throw Error(m)};
  for(const n of s.npcs){delete n.npcActivity;n.food=6;startNpcActivity(n,'wait','測試隔離',3000)}
  const p=s.player;p.loc=2;p.lifeProgress.loc=2;
  for(const actor of [p,...s.npcs.slice(0,5)]){actor.loc=2;observePlace(s,actor,'town-2');observePlace(s,actor,'stream');observePlace(s,actor,'woodland')}
  s.playerLocal={placeId:'woodland'};p.stamina=6000;p.food=6;s.placeState.stocks['woodland:food']=12;observeKnownResource(s,p,'woodland:food');
  A(resourceCondition(s,'woodland:food')==='available','initial condition');
  for(let i=0;i<5;i++){
    const n=s.npcs[i];delete n.npcActivity;resetNpcLocationProduction(n);
    n.npcLocal={home:2,purpose:'food',returning:false,visited:['stream','woodland'],surveyed:[],placeId:'woodland'};
    n.food=0;n.satiety=6000;n.stamina=6000;n.gold=0;n.cargo=[0,0];trainAbility(n,'food');n.ability.attrs.fill(400);n.ability.skills.fill(400);
    if(i<2){const item=Equipment.grant(s,n,'huntingKnife');Equipment.equip(s,n,item.id);item.lifeWearUnits=18000}
    A(startNpcActivity(n,'food','補給'),'npc start');n.npcProgress.food=11900;
  }
  A(startLifeActivity('food',720)&&valid(s),'fixture valid');
  const initial=JSON.stringify(s),at=s.worldMinute,events=[],original=settleGatherClaims;
  settleGatherClaims=function(claims){
    const old=resourceStock(s,'woodland:food'),out=original(claims),remaining=resourceStock(s,'woodland:food');
    const grants=[...out.values()].filter(c=>c.id==='woodland:food'&&c.requested).map(c=>({id:c.actor.id,requested:c.requested,base:c.baseGranted,tool:c.toolGranted}));
    if(grants.length)events.push({minute:s.worldMinute-at,old,remaining,grants});
    return out;
  };
  advanceLifeActivity(720);settleGatherClaims=original;
  const final=JSON.stringify(s),result={elapsed:s.worldMinute-at,stamina:p.stamina,food:s.activityResult.food,reason:s.activityResult.reason,remaining:resourceStock(s,'woodland:food'),events};
  A(valid(s)&&result.elapsed===370&&result.stamina===4520&&result.food===0&&result.remaining===0&&result.reason==='資源已耗盡','fixed historical reproduction');
  A(events.reduce((v,e)=>v+e.grants.reduce((a,g)=>a+g.base+g.tool,0),0)===12,'12 shares allocated');
  installJourney(JSON.parse(initial));s.playerActivity.state='running';advanceLifeActivity(720);A(JSON.stringify(s)===final,'observer equivalence');
  installJourney(JSON.parse(initial));s.playerActivity.state='running';advanceLifeActivity(100);const mid=JSON.stringify(s);A(valid(s),'mid valid');
  installJourney(JSON.parse(mid));s.playerActivity.state='running';advanceLifeActivity(620);A(JSON.stringify(s)===final,'split reload equivalence');
  return result;
}
function reproduceDeliveryOverflow(){
  commit=()=>{};newGame('城鎮交付溢出','42');
  const q=s.quests.find(q=>q.type==='delivery');
  if(!q)throw Error('no generated delivery quest');
  q.status='active';const p=s.player;p.loc=q.to;p.lifeProgress.loc=q.to;observePlace(s,p,'town-'+q.to);
  const k=inventory(q.g),t=s.towns[q.to],cap=marketCap(q.g);
  p[k]=Math.max(p[k],q.qty);t.stock[q.g]=cap-1;
  if(!valid(s))throw Error('invalid overflow fixture');
  const before=p[k],stock=t.stock[q.g],gold=p.gold,minute=s.worldMinute;
  complete(q.id);
  const result={good:goods[q.g],delivered:before-p[k],received:t.stock[q.g]-stock,lost:before-p[k]-(t.stock[q.g]-stock),reward:p.gold-gold,elapsed:s.worldMinute-minute,valid:valid(s),status:q.status};
  if(!result.valid||result.status!=='done'||result.delivered!==q.qty||result.lost!==q.qty-1||result.elapsed!==0)throw Error('historical overflow mismatch');
  return result;
}
function run(src,expr){const ctx=vm.createContext({document:{getElementById:()=>({innerHTML:''})},localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},confirm:()=>true,__baselineBackground:()=>{}});vm.runInContext(src,ctx);return JSON.parse(vm.runInContext('JSON.stringify('+expr+')',ctx));}
const probe=run(source,'('+reproduceWoodland.toString()+')()');
const overflow=run(source,'('+reproduceDeliveryOverflow.toString()+')()');
const repeat=Math.min(days,30);
const call=(seed,horizon,on)=>'('+observeEconomy.toString()+')('+seed+','+horizon+','+on+')';
assert.equal(run(source,call(42,repeat,false)).state,run(instrumented,call(42,repeat,true)).state,'historical observer full-state equivalence');
if(checkpoint||segmentEnd!==days){assert.equal(seeds.length,1,'checkpoint requires one seed');assert(output,'checkpoint output path required');const expr='('+observeEconomy.toString()+')('+seeds[0]+','+days+',true,'+JSON.stringify(checkpoint)+','+segmentEnd+')';const payload=run(instrumented,expr);payload.checkpointVersion=1;payload.htmlBlob=blob;payload.stateSHA256=crypto.createHash('sha256').update(payload.state).digest('hex');fs.writeFileSync(output,JSON.stringify(payload,null,2)+'\n');console.log('PASS: segment through day '+segmentEnd);process.exit(0);}
if(repeat>1){const half=Math.floor(repeat/2),fn='('+observeEconomy.toString()+')';const first=run(instrumented,fn+'(42,'+repeat+',true,null,'+half+')');const split=run(instrumented,fn+'(42,'+repeat+',true,'+JSON.stringify(first)+','+repeat+')');const whole=run(instrumented,call(42,repeat,true));assert.deepEqual(split,whole,'historical observer segmented full-state and report equivalence');}
const runs=seeds.map(seed=>{const {report,state}=run(instrumented,call(seed,days,true));return {...report,finalStateSHA256:crypto.createHash('sha256').update(state).digest('hex')};});
const report={referenceCommit:'09d34bd5884bbbd3e6fc9f04320f3e37ffa86d27',htmlBlob:fixedBlob,sourceSHA256:crypto.createHash('sha256').update(html).digest('hex'),days,seeds,notes:'Fixed reference only. World-only advanceWorldDay; PC needs inactive. Rations and cargo/market/natural pools include active and dormant characters and PC; player herbs included in cargoHerb for aggregate accounting. Event net is exclusive of nested classified events. WalletIn/Out are per-actor net changes within exclusive function calls, not individual transaction gross. Background requested consumption and clamp corrections are actual captured draw and net clipping, not uniquely ordered gross consumption. Merchant call cash is not whole-trip profit. No final balance assertions. Historical zero-result and delivery overflow probes use synthetic legal fixtures, not private saves.',probe,overflow,runs};
const serialized=JSON.stringify(report,null,2)+String.fromCharCode(10);if(output)fs.writeFileSync(output,serialized);else process.stdout.write(serialized);
console.log('PASS: historical pressure/overflow fixtures, full-state observer equivalence, resource grants, internal money/escrow and daily reconciliation');
