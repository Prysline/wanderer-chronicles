// Visitors arrive from outside the simulated region with their own purse, empty cargo.
// Departure carries remaining assets outward; completed world effects are not rolled back.
function isVisitor(n){return Object.hasOwn(n,'visitorUntil')}
function dormantVisitors(world=s){return world.dormantVisitors||[]}
function retainedCount(world=s){return dormantVisitors(world).length+world.npcs.filter(n=>isVisitor(n)&&n.followed===true).length}
function removeDormant(id){s.dormantVisitors=dormantVisitors().filter(n=>n.id!==id);if(!s.dormantVisitors.length)delete s.dormantVisitors}
function toggleFollow(id){
  if(!s||s.dead||s.playerActivity)return;
  const n=s.npcs.find(n=>n.id===id);
  if(n){
    if(n.followed===true)delete n.followed;
    else{
      if(isVisitor(n)&&!sameTownPosition(s,n,s.player))return;
      if(isVisitor(n)&&retainedCount()>=CONFIG.visitor.maxRetained){alert('保留訪客名額已滿，請先管理人物名冊。');return}
      n.followed=true;
    }
  }else{
    const d=dormantVisitors().find(n=>n.id===id);
    if(!d||!confirm('解除關注後，此已離開人物的保留資料將永久移除，無法恢復。確定？'))return;
    recordEconomyBoundary(s,'visitorOut',d.gold);
    removeDormant(id);
  }
  commit();
}
// 僅用現有道路距離判定資格，不模擬離開期間的行動或資源。
function roadDistance(from,to){
  let seen=new Set([from]),front=[from],distance=0;
  while(front.length){
    if(front.includes(to))return distance;
    const next=[];
    for(const i of front)for(const j of adj(i))if(!seen.has(j)){seen.add(j);next.push(j)}
    front=next;distance++;
  }
  return Infinity;
}
function eligibleForReunion(n,loc){return s.day-n.visitorUntil>=CONFIG.visitor.reunionDays+roadDistance(n.loc,loc)}
function expireVisitors(){
  s.npcs=s.npcs.filter(n=>{
    if(!isVisitor(n)||s.day<n.visitorUntil||contractActorHeld(n.id))return true;
    if(s.v===6&&workReservationFor(s,n))closeWorkActivity(n);
    if(securityEnabled())finishSecurity(n);
    if(garrisonEnabled()&&garrisonContract(s,n))closeGarrison(n);
    withdrawIssuerContracts(n);
    logPeople([n,'（訪客 #'+n.id+'）帶著 '+n.gold+' G、糧食 '+n.cargo[0]+'、藥草 '+n.cargo[1]+(CONFIG.life.enabled?'、自用糧食 '+personalFood(n):'')+' 離開地區。']);
    // 在休眠池中，visitorUntil 記錄原活動結束日（即離開日）。
    if(n.followed===true){const frozen={...n,visitorUntil:s.day};if(frozen.npcActivity?.roadStop){frozen.npcProgress={...frozen.npcProgress};resetNpcLocationProduction(frozen);}delete frozen.npcActivity;delete frozen.banditRoadRisk;(s.dormantVisitors??=[]).push(frozen);logPeople([n,'（訪客 #'+n.id+'）的資料已保留於人物名冊。'])}
    if(n.followed!==true)recordEconomyBoundary(s,'visitorOut',n.gold);
    return false;
  });
}
// S5-B: new visitors select a town and role from finite public opportunity
// signals. These are attraction weights, not guaranteed income or a remote
// knowledge grant. Reunions retain the old identity and player-town eligibility.
function visitorOpportunityEnabled(w=s){return w?.v===6&&w.banditState?.model==='bandit-v13';}
function visitorRoleWeights(i){
  const local=s.npcs.filter(n=>n.loc===i&&workTownPosition(s,n)),budget=townOperatingBudget(i);
  const buy=[0,1].map(g=>publicPurchaseQuote(i,g)?.qty??0);
  const exportable=[0,1].reduce((sum,g)=>sum+publicDeliverySource(i,g),0);
  const herbs=resourceDefinitions.filter(d=>d.type==='ordinary'&&d.scope==='town-'+i&&d.kind==='herb').reduce((sum,d)=>sum+resourceStock(s,d.id),0);
  const openDuty=(type,road=null)=>{
    const key=securityKey(type,i,road);
    return budget.available>=SECURITY_DUTIES[type].wage&&securityUsed(s,key)+s.securityState.jobs.filter(q=>q.key===key).length<securityCap(key);
  };
  const shortDuty=openDuty('guard')||adj(i).some(j=>openDuty('patrol',roadBetween(i,j).id));
  const hunt=s.quests.some(q=>q.type==='hunt'&&q.from===i&&q.status==='open'&&q.until>=s.day&&!huntObjectiveGone(q)&&canReserveTownQuest(q));
  const signal={'商人':Math.min(3,exportable+buy[0]+buy[1]),'獵人':Math.min(3,herbs,buy[1]),'傭兵':Number(shortDuty)+2*Number(hunt)};
  return roles.map(role=>(role==='傭兵'?1:2)+Math.ceil(signal[role]/(1+local.filter(n=>n.role===role).length)));
}
function visitorArrivalOptions(){
  const result=[];
  for(let i=0;i<towns.length;i++){
    if(s.npcs.some(n=>isVisitor(n)&&n.loc===i))continue;
    const weights=visitorRoleWeights(i);
    for(let k=0;k<roles.length;k++)result.push({loc:i,role:roles[k],weight:weights[k]});
  }
  return result;
}
function chooseVisitorArrival(options){
  if(!options.length)return null;
  let ticket=rand(1,options.reduce((sum,x)=>sum+x.weight,0));
  for(const x of options){ticket-=x.weight;if(ticket<=0)return x;}
  throw Error('invalid visitor arrival weights');
}
function spawnVisitor(){
  const worldArrival=visitorOpportunityEnabled(),c=CONFIG.visitor;let loc=s.player.loc,arrivalRole=null;
  if(!worldArrival&&playerOutsideTown()||s.npcs.filter(isVisitor).length>=c.maxActive||s.nextCharacterId>=Number.MAX_SAFE_INTEGER||!Number.isSafeInteger(s.day+c.stayDays))return;
  const localFree=!s.npcs.some(n=>isVisitor(n)&&n.loc===loc);
  if(!worldArrival&&!localFree)return;
  const eligible=localFree&&!playerOutsideTown()?dormantVisitors().filter(n=>eligibleForReunion(n,loc)):[];
  if(eligible.length&&rng()<c.reunionChance){
    const n=eligible[rand(0,eligible.length-1)];
    removeDormant(n.id);
    const returning={...n,loc,visitorUntil:s.day+c.stayDays,action:'再次抵達城鎮'};
    // A past local commercial plan is not a binding obligation; re-evaluate after reunion.
    delete returning.personTradeRoute;delete returning.npcActivity;delete returning.npcLocal;delete returning.banditRoadRisk;if(returning.npcProgress)resetNpcLocationProduction(returning);
    observePlace(s,returning,'town-'+loc);s.npcs.push(returning);
    logPeople([n,'（訪客 #'+n.id+'）再次抵達'+towns[loc].n+'。']);
    return;
  }
  if(worldArrival){const arrival=chooseVisitorArrival(visitorArrivalOptions());if(!arrival)return;loc=arrival.loc;arrivalRole=arrival.role;}
  const n=createCharacter(s,DATA.visitorNames[rand(0,DATA.visitorNames.length-1)],loc,rand(...CONFIG.npc.initialGold),{role:arrivalRole??roles[rand(0,roles.length-1)],bold:rand(...CONFIG.npc.initialBold),cargo:[0,0],wins:0,action:'初抵城鎮',visitorUntil:s.day+c.stayDays});s.npcs.push(n);recordEconomyBoundary(s,'visitorIn',n.gold);if(CONFIG.equipment.enabled&&s.equipment)Equipment.initializeActor(s,n);logPeople([n,'（訪客 #'+n.id+'）從外地抵達'+towns[loc].n+'。'])}

// Activity-based ability progression. Optional v:2 state; absent means a stable identity-derived initial profile.
// Reading a profile (including old saves, arrivals and dormant records) never mutates state or world RNG.
function abilityInitial(n,world=s){
  const c=CONFIG.ability,attrs=DATA.attributeNames.map(()=>c.start),skills=DATA.skillNames.map(()=>c.start);
  if(n!==world.player&&roles.includes(n.role)){
    let h=(world.seed^Math.imul(n.id>>>0,2654435761)^Math.imul(Math.floor(n.id/4294967296),2246822519))>>>0;
    const jitter=()=>{h=(Math.imul(h,1664525)+1013904223)>>>0;return h%(2*c.npcJitter+1)-c.npcJitter};
    for(let i=0;i<attrs.length;i++)attrs[i]+=jitter();
    for(let i=0;i<skills.length;i++)skills[i]+=jitter();
    const [k,a,b]=DATA.abilityRoles[n.role];skills[k]+=c.skillBias;attrs[a]+=c.primaryBias;attrs[b]+=c.secondaryBias;
  }
  return {attrs:attrs.map(v=>clamp(v,0,c.cap)),skills:skills.map(v=>clamp(v,0,c.cap)),day:0,uses:skills.map(()=>0),gains:[...attrs,...skills].map(()=>0),attackBase:n===world.player?n.level:1};
}
function abilitiesFor(n){return n.ability??abilityInitial(n)}
function abilityScore(n,action){
  const c=CONFIG.ability;if(!c.enabled)return c.start;
  const [k,a,b]=DATA.abilityActions[action],v=abilitiesFor(n),w=c.weights;
  return Math.floor((v.skills[k]*w[0]+v.attrs[a]*w[1]+v.attrs[b]*w[2])/(w[0]+w[1]+w[2]));
}
function abilityBonus(n,action,step,max){
  return CONFIG.ability.enabled?clamp(Math.floor((abilityScore(n,action)-CONFIG.ability.start)/step),0,max):0;
}
function abilityIncrement(v,rate){return v>=CONFIG.ability.cap?0:Math.min(CONFIG.ability.cap-v,Math.max(1,Math.ceil(rate*(CONFIG.ability.cap-v)/CONFIG.ability.cap)))}
function trainAbility(n,action){
  const c=CONFIG.ability;if(!c.enabled)return;
  const [k,a,b]=DATA.abilityActions[action],v=abilitiesFor(n);
  if(v.day!==s.day){v.day=s.day;v.uses.fill(0);v.gains.fill(0);delete v.roadUses;}
  if(v.uses[k]>=c.dailyUses)return;
  n.ability=v;v.uses[k]++;
  const d=abilityIncrement(v.skills[k],c.skillGain),da=abilityIncrement(v.attrs[a],c.primaryGain),db=abilityIncrement(v.attrs[b],c.secondaryGain);
  v.skills[k]+=d;v.attrs[a]+=da;v.attrs[b]+=db;v.gains[a]+=da;v.gains[b]+=db;v.gains[DATA.attributeNames.length+k]+=d;
}
function attackBonus(n){
  if(!CONFIG.ability.enabled)return n.level;
  const c=CONFIG.ability;
  return Math.min(Number.MAX_SAFE_INTEGER- Math.max(...CONFIG.combat.playerDamage),abilitiesFor(n).attackBase+abilityBonus(n,'attack',c.attackStep,c.attackMax));
}
function defenseBonus(n){const c=CONFIG.ability;return abilityBonus(n,'defend',c.defenseStep,c.defenseMax)}
function mercChance(n){
  const c=CONFIG.ability,base=n.bold/CONFIG.npc.mercBoldDivisor;
  if(!c.enabled)return base;
  const score=(abilityScore(n,'attack')+abilityScore(n,'defend'))/2;
  return clamp(base*clamp(1+(score-c.start)/c.mercScale,c.mercMin,c.mercMax)+(gearBonus(n,'attack')+gearBonus(n,'defend'))*CONFIG.equipment.mercChancePerPoint,0,1);
}
// Only a bounded sale premium; always retain at least one G loss for an immediate local buy/sell,
// even at a stock-price threshold or after the purchase grants skill growth.
function salePriceFor(n,i,g){
  const c=CONFIG.ability,p=sellPrice(i,g);
  if(!c.enabled)return p;
  return Math.min(p+abilityBonus(n,'trade',c.tradeStep,c.tradeMax),Math.max(1,price(i,g,s.towns[i].stock[g]+1)-1));
}
function validAbility(n,world){
  if(!Object.hasOwn(n,'ability'))return true;
  const v=n.ability,c=CONFIG.ability,integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
  if(!v||typeof v!=='object'||Array.isArray(v)||!integer(v.day,1,world.day)||v.attackBase!==(n===world.player?n.level:1))return false;
  const arr=(a,len,max)=>Array.isArray(a)&&a.length===len&&a.every(x=>integer(x,0,max));
  if(!arr(v.attrs,DATA.attributeNames.length,c.cap)||!arr(v.skills,DATA.skillNames.length,c.cap)||!arr(v.uses,DATA.skillNames.length,c.dailyUses)||!arr(v.gains,DATA.attributeNames.length+DATA.skillNames.length,c.cap))return false;
  if(Object.hasOwn(v,'roadUses')&&!integer(v.roadUses,1,2))return false;
  if(!v.uses.some(Boolean)&&!v.roadUses)return false;
  const maxima=DATA.attributeNames.map(()=>0);
  for(const [k,a,b] of Object.values(DATA.abilityActions)){
    // Shared gathering skill can use either mapping; this bounds each stat conservatively.
    maxima[a]+=v.uses[k]*c.primaryGain;maxima[b]+=v.uses[k]*c.secondaryGain;
  }
  maxima[1]+=(v.roadUses??0)*c.secondaryGain;maxima[2]+=(v.roadUses??0)*c.primaryGain;
  return v.attrs.every((x,i)=>v.gains[i]<=x&&v.gains[i]<=maxima[i])&&v.skills.every((x,i)=>v.gains[DATA.attributeNames.length+i]<=x&&v.gains[DATA.attributeNames.length+i]<=v.uses[i]*c.skillGain);
}
