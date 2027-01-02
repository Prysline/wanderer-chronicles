// v0.4-A player needs and resumable life activities. NPC scheduling is separate.
const lifeConfig=CONFIG.minuteLife;
const LIFE_PRODUCTION=['food','herb','work',...MATERIAL_WORK];
function noMaterialWork(){return Object.fromEntries(MATERIAL_WORK.map(k=>[k,0]));}
// Unfinished gathering and work stay behind when somebody leaves a place.
function clearProduction(q){for(const k of LIFE_PRODUCTION){q[k]=0;if(isGatherKind(k))delete q[k+'Target'];}}
function initialPlayerLife(loc){
  return {satiety:lifeConfig.scale,stamina:lifeConfig.scale,starvationMinutes:0,recoveryRemainder:0,foodShortage:false,
    lifeProgress:{loc,food:0,herb:0,work:0,...noMaterialWork(),gatherPractice:0,workPractice:0}};
}
function validPlayerLife(p,w){
  const int=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
  const q=p.lifeProgress;
  return int(p.satiety,lifeConfig.scale)&&int(p.stamina,lifeConfig.scale)&&int(p.starvationMinutes,lifeConfig.starvationInterval-1)&&
    (p.satiety===0||p.starvationMinutes===0)&&int(p.recoveryRemainder,719)&&typeof p.foodShortage==='boolean'&&
    q&&typeof q==='object'&&!Array.isArray(q)&&Number.isInteger(q.loc)&&q.loc>=0&&q.loc<towns.length&&
    (q.loc===p.loc||LIFE_PRODUCTION.every(k=>q[k]===0))&&
    LIFE_PRODUCTION.every(k=>int(q[k],lifeConfig.duration[k]*100-1))&&
    int(q.gatherPractice,lifeConfig.practiceUnits-1)&&int(q.workPractice,lifeConfig.practiceUnits-1)&&validGatherProgress(w,p,q)&&validCraft(p,w.playerActivity)&&
    (!Object.hasOwn(q,'herbAbilityDay')||Number.isSafeInteger(q.herbAbilityDay)&&q.herbAbilityDay>=1&&q.herbAbilityDay<=w.day);
}
function reconcileLifeProgress(){
  const q=s.player.lifeProgress;
  if(q.loc!==s.player.loc){q.loc=s.player.loc;clearLocationProduction();}
  if(CONFIG.minuteLife.enabled&&!playerWorkAvailable(s.player.loc))q.work=0;
  if(minuteNpcEnabled())for(const n of s.npcs){const v=n.npcProgress;if(v&&v.loc!==n.loc){v.loc=n.loc;for(const k of LIFE_PRODUCTION)v[k]=0;}if(v&&!playerWorkAvailable(n.loc,n))v.work=0;}
}
function productionWorkSlots(i){return Math.max(0,Math.min(s.v===6?marketTarget(i,0):lifeConfig.workDemand,marketCap(0,i)-garrisonFoodHeld(s,i)-postedSourceHeld(s,i,0))-s.towns[i].stock[0]-reservedWorkCount(s,i,'production')-reservedTownDelivery(s,i,0));}
function serviceWorkSlots(i){
  if(!minuteNpcEnabled())return 0;
  const q=s.towns[i].serviceWork;
  return Math.max(0,regionalServiceJobs(i)-(q?.day===s.day?q.used:0)-reservedWorkCount(s,i,'service'));
}
function townWorkSlots(i){return CONFIG.life.enabled?productionWorkSlots(i)+serviceWorkSlots(i):0;}
function payableWorkSlots(i,actor=s.player){
  if(s.v!==6)return townWorkSlots(i);
  if(!CONFIG.life.enabled||!s.economy)return 0;
  const wage=workWage(i,actor)+workActivityBonus(actor),account=s.economy.accounts[i];
  if(!account||!wage||!Number.isSafeInteger(actor.gold+wage))return 0;
  return Math.min(townWorkSlots(i),Math.floor(account.gold/wage));
}
function playerWorkAvailable(i,actor=s.player){
  if(s.v===6&&actor===s.player&&s.workDeniedAt===s.worldMinute)return false;
  return s.v===6&&workReservationFor(s,actor)?.loc===i||payableWorkSlots(i,actor)>0;
}
// At admission, reserve a premium only if its existing wear threshold can
// be reached within this batch. All subsequent work uses the locked quote.
function workActivityBonus(actor){
  const tool=actor===s.player?activityTool('work'):npcTool(actor,'work');
  return tool&&(tool.lifeWearUnits??0)+lifeConfig.duration.work*100>=lifeConfig.practiceUnits?
    Equipment.types[tool.type].bonus:0;
}
function workActivityStep(actor,units){
  const pc=actor===s.player,p=pc?actor.lifeProgress:actor.npcProgress,
    q=workReservationFor(s,actor),limit=lifeConfig.duration.work*100,tool=pc?activityTool('work'):npcTool(actor,'work');
  if(!q)throw Error('work without funded admission');
  units=Math.min(units,limit-p.work);p.work+=units;p.workPractice+=units;
  let wage=0,toolBroken=false,completed=p.work===limit,type=null;
  if(p.workPractice>=lifeConfig.practiceUnits){p.workPractice-=lifeConfig.practiceUnits;trainAbility(actor,'work');}
  if(tool){
    tool.lifeWearUnits=(tool.lifeWearUnits??0)+units;
    if(tool.lifeWearUnits>=lifeConfig.practiceUnits){
      tool.lifeWearUnits-=lifeConfig.practiceUnits;
      // A tool that arrived after admission still wears, but only a premium reserved then is paid, once.
      if(q.bonus&&!q.bonusPaid){
        if(!settleReservedWorkBonus(s,actor))throw Error('reserved tool premium missing');
        wage+=q.bonus;log('journal.work-bonus',{who:actor,wage:q.bonus});
      }
      gearWear(actor,'work');toolBroken=tool.durability===0;
    }
  }
  if(completed){
    type=finishReservedTownWork(s,actor);if(!type)throw Error('reserved work settlement failed');
    p.work=0;wage+=q.wage;if(pc)countChronicle('works');
    log(type==='service'?'journal.service-done':'journal.work-done',{who:actor,wage:q.wage,stock:1});
  }
  return {wage,completed,toolBroken,type};
}
function closeWorkActivity(actor){
  const p=actor===s.player?actor.lifeProgress:actor.npcProgress,q=workReservationFor(s,actor);
  if(!q)return 0;
  const result=cancelReservedTownWork(s,actor,p.work);
  if(!result)throw Error('work cancellation settlement failed');
  p.work=0;
  log('journal.work-ended',{who:actor,paid:result.paid,refund:result.refund});
  return result.paid;
}
function closeNpcWorkOnDeath(){
  if(s.v!==6||!s.dead)return;
  for(const n of s.npcs){if(workReservationFor(s,n)){closeWorkActivity(n);delete n.npcActivity;}if(securityEnabled()&&securityJob(s,n)){finishSecurity(n);if(n.npcActivity?.kind==='guard')delete n.npcActivity;}}
}
// Production demand is filled first. Service work pays the same wage but creates no goods.
function consumeTownWorkSlot(i){
  if(!playerWorkAvailable(i))return null;
  const t=s.towns[i];
  if(productionWorkSlots(i)>0){t.stock[0]++;return 'production';}
  t.serviceWork={day:s.day,used:lifeConfig.serviceJobs-serviceWorkSlots(i)+1};return 'service';
}
function lifeEfficiency(stamina){return stamina>=3000?100:stamina>=1500?80:stamina>0?60:50;}
function lifePercent(value){return (Math.floor(value/60*10)/10).toFixed(1).replace(/\.0$/,'')+'%';}
function settlePlayerMeal(){
  const p=s.player,c=lifeConfig;
  if(garrisonEnabled())garrisonMeal(p);
  while(p.satiety<=c.mealAt&&p.food>0){p.food--;p.satiety=Math.min(c.scale,p.satiety+c.mealGain);p.starvationMinutes=0;p.foodShortage=false;log('journal.meal');}
  if(p.satiety<=c.mealAt&&!p.foodShortage){p.foodShortage=true;log('journal.no-meal',{},'player',true);}
  else if(p.satiety>c.mealAt)p.foodShortage=false;
}
function nextNeedNode(kind){
  const p=s.player,c=lifeConfig,rate=c.hungerPerMinute,staminaRate=c.staminaRate[kind]??0;
  let next=p.satiety<=c.mealAt&&p.food>0?1:p.satiety>c.mealAt?Math.ceil((p.satiety-c.mealAt)/rate):
    p.satiety>0?Math.ceil(p.satiety/rate):c.starvationInterval-p.starvationMinutes;
  if(staminaRate<0&&isProduction(kind)){
    const loss=-staminaRate,st=p.stamina;
    if(st>=3000)next=Math.min(next,Math.floor((st-3000)/loss)+1);
    else if(st>=1500)next=Math.min(next,Math.floor((st-1500)/loss)+1);
    else if(st>0)next=Math.min(next,Math.ceil(st/loss));
  }
  return next;
}
function settlePlayerNeeds(minutes,kind){
  const p=s.player,c=lifeConfig,wasFed=p.satiety>0,beforeHp=p.hp;
  p.satiety=Math.max(0,p.satiety-minutes*c.hungerPerMinute);
  const stationary=s.playerRoad;
  if(s.playerLocal?.path){
    const pth=s.playerLocal.path,total=clamp(p.stamina*ROAD_STAMINA_UNIT+pth.staminaRemainder+(c.staminaRate[kind]??0)*ROAD_STAMINA_UNIT*minutes,0,c.scale*ROAD_STAMINA_UNIT);
    p.stamina=Math.floor(total/ROAD_STAMINA_UNIT);pth.staminaRemainder=total%ROAD_STAMINA_UNIT;
  }else if(stationary){
    const rate=(c.staminaRate[kind]??0)*(kind==='rest'?roadById(stationary.road.roadId).restRate:ROAD_STAMINA_UNIT);
    const total=clamp(p.stamina*ROAD_STAMINA_UNIT+stationary.road.staminaRemainder+rate*minutes,0,c.scale*ROAD_STAMINA_UNIT);
    p.stamina=Math.floor(total/ROAD_STAMINA_UNIT);stationary.road.staminaRemainder=total%ROAD_STAMINA_UNIT;
  }else p.stamina=clamp(p.stamina+(c.staminaRate[kind]??0)*minutes,0,c.scale);
  if(!wasFed){
    p.starvationMinutes+=minutes;
    if(p.starvationMinutes>=c.starvationInterval){p.starvationMinutes-=c.starvationInterval;p.hp=Math.max(0,p.hp-c.starvationDamage);log('journal.starving',{hp:c.starvationDamage},'player',true);}
  }
  if(p.hp===0){p.recoveryRemainder=0;s.dead=true;log('journal.died',{},'player',true);return 0;}
  if(wasFed&&(kind==='rest'||kind==='inn'||kind==='barracks')&&p.hp<p.maxhp){
    // Denominator 720 preserves exact fractions for both free rest (1/h) and inn (max HP/12h).
    const amount=BigInt(p.recoveryRemainder)+BigInt(kind==='rest'?12:kind==='barracks'?24:p.maxhp)*BigInt(minutes);
    const heal=Number(amount/720n);
    p.hp=Math.min(p.maxhp,p.hp+Math.min(heal,p.maxhp-p.hp));
    p.recoveryRemainder=p.hp===p.maxhp?0:Number(amount%720n);
  }else if(p.hp===p.maxhp)p.recoveryRemainder=0;
  settlePlayerMeal();
  return Math.max(0,p.hp-beforeHp);
}
// All player elapsed time uses these nodes; no real-time or per-minute loop.
function advancePlayerTime(minutes,kind,{nextExtra=()=>Infinity,before=()=>{},after=()=>{},checkpoint=()=>true,playerNeeds=true,renewWork=()=>false}={}){
  if(!Number.isSafeInteger(minutes)||minutes<0||!Number.isSafeInteger(s.worldMinute+minutes))throw RangeError('無效活動時長');
  const end=s.worldMinute+minutes;
  if(minutes&&!s.dead&&playerNeeds){const food=s.player.food;settlePlayerMeal();before(food-s.player.food);}
  if(minutes&&!s.dead)settlePostedOffers();
  if(minutes&&!s.dead&&minuteNpcEnabled())prepareNpcActivities();
  while(!s.dead&&s.worldMinute<end){
    const roadBefore=minuteNpcEnabled()?roadActors():[];
    const step=Math.min(end-s.worldMinute,nextWorldMidnight(s.worldMinute)-s.worldMinute,nextGarrisonNode(),nextOfferNode(),nextRentalNode(),playerNeeds?nextNeedNode(kind):Infinity,nextExtra(),minuteNpcEnabled()?Math.min(nextNpcLifeNode(),roadMeetingNode(roadBefore)):Infinity);
    if(!Number.isSafeInteger(step)||step<1)throw Error('無效活動結算節點');
    const efficiency=lifeEfficiency(s.player.stamina),food=s.player.food,stamina=s.player.stamina;
    const playerGather=playerNeeds&&isGatherKind(kind)?gatherRate(s,s.player,kind,roadLifeEfficiency(efficiency),s.playerActivity):null;
    s.worldMinute+=step;
    if(s.v===6)delete s.workDeniedAt;
    const healed=playerNeeds?settlePlayerNeeds(step,kind):0;
    const npcSteps=minuteNpcEnabled()?advanceNpcNeeds(step):[];
    const work=minuteNpcEnabled()?sharedWorkResults(npcSteps,step,playerNeeds?efficiency:0):null;
    const gather=sharedGatherResults(npcSteps,step,playerGather);
    after(step,efficiency,healed,food-s.player.food,s.player.stamina-stamina,work,gather);
    if(playerNeeds&&!s.dead){const stock=s.player.food;settlePlayerMeal();before(stock-s.player.food);}
    if(minuteNpcEnabled()){settleNpcActivities(npcSteps,work,gather);refreshHuntObjectives();}
    expireGarrisons();expireRentals();
    if(s.dead){closeNpcWorkOnDeath();if(garrisonEnabled()){for(const n of [s.player,...s.npcs])if(garrisonContract(s,n)){closeGarrison(n);if(n!==s.player&&['garrison','barracks'].includes(n.npcActivity?.kind))delete n.npcActivity;}}}
    if(!s.dead)settlePostedOffers();
    if(!s.dead&&s.worldMinute%MINUTES_PER_DAY===0){updateWorld();recordPublicNews();reconcileLifeProgress();settlePostedOffers();}
    if(!s.dead&&minuteNpcEnabled()){settleRoadMeetings(roadBefore);prepareNpcActivities(s.v===6&&renewWork());}
    // Demand and location progress must be reconciled at every settlement, not
    // only at UI commits or the world-only adapter's daily endpoint.
    reconcileLifeProgress();
    if(playerNeeds){observeSurroundings();refreshRumors();}
    if(checkpoint()===false)break;
  }
  return s.worldMinute;
}
function activityTool(kind){
  if(!CONFIG.equipment.enabled||!LIFE_PRODUCTION.includes(kind))return null;
  const p=s.player,tool=p.gear?.items.find(i=>i.id===p.gear.slots.tool);
  return tool&&tool.durability>0&&DATA.equipmentTypes[tool.type].action===toolAction(kind)?tool:null;
}
function productionNode(kind){
  if(isCraft(kind))return craftNode(s.player,roadLifeEfficiency(lifeEfficiency(s.player.stamina)));
  if(!LIFE_PRODUCTION.includes(kind))return Infinity;
  const p=s.player,q=p.lifeProgress,e=gatherRate(s,p,kind,roadLifeEfficiency(lifeEfficiency(p.stamina)),s.playerActivity),tool=activityTool(kind),production=s.playerRoad?.production??q;
  const practice=kind==='work'?'workPractice':'gatherPractice';
  if(!e)return Infinity;
  return Math.min(Math.ceil((lifeConfig.duration[kind]*100-production[kind])/e),Math.ceil((lifeConfig.practiceUnits-q[practice])/e),
    tool?Math.ceil((lifeConfig.practiceUnits-(tool.lifeWearUnits??0))/e):Infinity);
}
function productionStep(a,minutes,efficiency,work=null,gather=null){
  const p=s.player,q=p.lifeProgress,kind=a.kind,claim=gather?.get(p.id),units=claim?.units??minutes*roadLifeEfficiency(efficiency),limit=lifeConfig.duration[kind]*100,production=s.playerRoad?.production??q;
  if(s.v===6&&kind==='work'){
    const result=workActivityStep(p,units);a.wage+=result.wage;if(result.completed){a.produced++;a.workGoods=(a.workGoods??0)+Number(result.type==='production');}
    return result.toolBroken?'tool-broken':null;
  }
  if(kind==='work'&&!playerWorkAvailable(p.loc)){q.work=0;return 'work-full';}
  production[kind]+=units;
  const practice=kind==='work'?'workPractice':'gatherPractice';
  q[practice]+=units;
  let denied=null,workType=null;
  // Production and practice are settled only at their respective effective-time thresholds.
  if(production[kind]>=limit){
    production[kind]-=limit;
    if(kind==='work'){
      if(work?.has(p.id)&&work.get(p.id)===null){q.work=0;denied='work-taken';}
      else{
        const wage=work?.get(p.id)??workWage(p.loc,p);
        if(!Number.isSafeInteger(p.gold+wage)){q.work=0;denied='gold-cap';}
        else{const type=settleFundedTownWork(p.loc,p,wage);workType=type;
          if(!type){q.work=0;denied=s.v===6?'work-unfunded':'work-full';}
          else{a.wage+=wage;a.produced++;
            log(type==='service'?'journal.service-done-own':'journal.work-done-own',{wage,stock:1});}}
      }
    }else{
      // Keep the existing skill effect, but grant it only with a settled base unit.
      // The old herb bonus was at most once on its identity-phased day.
      const extra=gatherAbilityExtra(p,kind,q);
      const qty=claim?claim.baseGranted:1+extra;
      if(claim&&!qty){production[kind]=0;denied=claim.tied?'gather-tie':'gather-failed';}
      else if(!Number.isSafeInteger(p[kind]+qty)){production[kind]=0;denied='goods-cap';}
      else{if(kind==='herb'&&extra&&qty>1&&resourceById(claim?.id)?.type!=='cache')q.herbAbilityDay=s.day;
        p[kind]+=qty;a[kind]+=qty;a.produced+=qty;logGathered(p,kind,qty);gatherMaterials(p,claim);}
    }
  }
  if(q[practice]>=lifeConfig.practiceUnits){q[practice]-=lifeConfig.practiceUnits;trainAbility(p,kind);}
  const tool=activityTool(kind);
  if(tool){
    tool.lifeWearUnits=(tool.lifeWearUnits??0)+units;
    if(tool.lifeWearUnits>=lifeConfig.practiceUnits){
      tool.lifeWearUnits-=lifeConfig.practiceUnits;
      const bonus=claim?claim.toolGranted:DATA.equipmentTypes[tool.type].bonus;
      if(!denied&&kind==='work'&&settleWorkToolBonus(p.loc,p,bonus,workType)){a.wage+=bonus;log('journal.work-bonus-own',{wage:bonus});}
      else if(!denied&&kind==='work'&&s.v===6){denied='bonus-unfunded';}
      else if((!denied||claim)&&kind!=='work'&&bonus>0&&Number.isSafeInteger(p[kind]+bonus)){p[kind]+=bonus;a[kind]+=bonus;a.produced+=bonus;log('journal.gather-bonus',{qty:bonus});}
      gearWear(p,kind);
      if(tool.durability===0)return denied||'tool-broken';
    }
  }
  if(claim&&resourceStock(s,claim.id)===0){production[kind]=0;return resourceById(claim.id)?.type==='cache'?'cache-empty':'resource-empty';}
  return denied;
}
// Mining is told as ore dug up. The mine is a single far place, so an NPC's haul there is only
// written down in sight, like other finds that would tell where somebody is.
function logGathered(n,good,qty){
  const own=n===s.player?'-own':'';
  if(isMaterialWork(good)){if(own||good==='wood'||playerSees(n))log('journal.'+(good==='wood'?'wood-cut':'iron-mined')+own,{who:n,qty});}
  else log('journal.gathered'+own,{who:n,good,qty});
}
function validLifeStop(kind,stop){
  if(!stop||typeof stop!=='object'||Array.isArray(stop))return false;
  if(stop.mode==='time')return Object.keys(stop).length===1;
  if(stop.mode==='amount'||stop.mode==='income')return (stop.mode==='income'?kind==='work':isProduction(kind))&&Object.keys(stop).length===2&&Number.isSafeInteger(stop.target)&&stop.target>0;
  if(stop.mode==='condition'&&kind==='explore')return Object.keys(stop).length===2&&stop.condition==='points';
  if(stop.mode==='condition'&&isGatherKind(kind))return gatherRulesEnabled()&&Object.keys(stop).length===2&&stop.condition==='scarce';
  return stop.mode==='condition'&&kind==='rest'&&Object.keys(stop).length===2&&['hp','stamina','both'].includes(stop.condition);
}
function lifeGoalMet(a,p=s.player){
  if(a.stop.mode==='income')return a.wage>=a.stop.target;
  if(a.stop.mode==='amount')return (a.kind==='work'||isCraft(a.kind)?a.produced:a[a.kind])>=a.stop.target;
  if(a.stop.condition==='points')return !uncheckedPoints(a,p).length;
  if(a.stop.condition==='scarce')return resourceCondition(s,a.resourceId)!=='available';
  if(a.stop.mode==='condition'){
    const hp=p.hp===p.maxhp,stamina=p.stamina===lifeConfig.scale;
    return a.stop.condition==='hp'?hp:a.stop.condition==='stamina'?stamina:hp&&stamina;
  }
  return false;
}
// Whether there is no point in starting: for a place's stock, as far as the player knows.
function lifeStopMet(kind,stop,resourceId=null){
  if(stop.mode!=='condition')return false;
  if(stop.condition!=='scarce')return lifeGoalMet({stop});
  const d=gatherSelection(s,s.player,kind,resourceId);
  return !!d&&believedCondition(d)!=='available';
}
function conditionNode(a){
  // A point that turns out scarce is noticed after one minute there.
  if(a.stop.condition==='scarce')return lifeGoalMet(a)?1:Infinity;
  if(a.stop.mode!=='condition'||a.stop.condition==='points')return Infinity;
  const p=s.player,heal=a.stop.condition!=='stamina',stamina=a.stop.condition!=='hp';
  const hpTime=heal&&p.hp<p.maxhp&&p.satiety>0?
    Math.max(1,Math.ceil(((p.maxhp-p.hp)*720-p.recoveryRemainder)/12)):Infinity;
  const stTime=stamina&&p.stamina<lifeConfig.scale?Math.ceil((lifeConfig.scale-p.stamina)/lifeConfig.staminaRate.rest):Infinity;
  return Math.min(hpTime,stTime);
}
function defaultActivityLimit(kind,stop,resourceId=null){
  if(stop.mode==='time')return lifeConfig.duration[kind];
  if(stop.condition==='points')return Math.max(1,knownSpecialPoints().length);
  if(stop.mode==='amount')return lifeConfig.duration[kind]*stop.target*(s.playerRoad?4:2);
  // From a full stock to a scarce one, so the limit never tells how much is left.
  if(stop.condition==='scarce')return lifeConfig.duration[kind]*(Math.floor((gatherSelection(s,s.player,kind,resourceId)?.capacity??1)/2)+1)*(s.playerRoad?4:2);
  if(stop.mode==='income')return lifeConfig.duration.work*Math.ceil(stop.target/Math.max(1,workWage(s.player.loc)))*2;
  const p=s.player,hp=stop.condition==='stamina'?0:(p.maxhp-p.hp)*60,
    stamina=stop.condition==='hp'?0:Math.ceil((lifeConfig.scale-p.stamina)/lifeConfig.staminaRate.rest);
  return Math.max(hp,stamina);
}
function validPlayerActivity(w){
  const a=w.playerActivity,r=w.activityResult,whole=n=>Number.isSafeInteger(n)&&n>=0;
  if(!validPlayerRoad(w)||!validPlayerLocal(w))return false;
  const base=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.hasOwn(lifeConfig.duration,x.kind)&&
    whole(x.startMinute)&&whole(x.duration)&&x.duration>0&&Number.isSafeInteger(x.startMinute+x.duration)&&
    (!['inn','hunt'].includes(x.kind)||x.duration===lifeConfig.duration[x.kind])&&Number.isSafeInteger(x.loc)&&x.loc>=0&&x.loc<towns.length&&
    (x.kind==='travel'?whole(x.cost):x.cost===(x.kind==='inn'?CONFIG.survival.innCost:0))&&validLifeStop(x.kind,x.stop)&&['food','herb',...MATERIAL_WORK,'wage','healed','produced','foodUsed'].every(k=>whole(x[k]))&&
    Number.isSafeInteger(x.staminaChange)&&Math.abs(x.staminaChange)<=lifeConfig.scale&&
    (x.kind==='travel'?validPlayerTripFields(x):!Object.hasOwn(x,'to')&&!Object.hasOwn(x,'road')&&!Object.hasOwn(x,'carriage')&&!Object.hasOwn(x,'entryTarget'))&&
    (x.kind==='localTravel'?!!localLinkById(x.localLinkId):!Object.hasOwn(x,'localLinkId'))&&
    (w.v===6&&x.kind==='work'?whole(x.workGoods)&&x.workGoods<=x.produced:!Object.hasOwn(x,'workGoods'))&&
    (!Object.hasOwn(x,'checked')||x.kind==='explore'&&Array.isArray(x.checked)&&x.checked.length>0&&new Set(x.checked).size===x.checked.length&&x.checked.every(id=>resourceById(id)&&resourceById(id).type!=='ordinary'&&!!w.player.placeKnowledge?.resources[id]))&&
    (!Object.hasOwn(x,'discoveries')||whole(x.discoveries)&&x.discoveries<=localLinks.length+resourceDefinitions.length);
  if(Object.hasOwn(w,'playerActivity')){
    if(!base(a)||!validGatherTarget(w,w.player,a)||gatherRulesEnabled()&&isGatherKind(a.kind)&&w.player.lifeProgress[a.kind+'Target']!==a.resourceId||w.dead||w.battle||a.loc!==w.player.loc||!['running','paused'].includes(a.state)||
      a.startMinute>w.worldMinute||w.worldMinute-a.startMinute>=a.duration||Object.hasOwn(w,'activityResult'))return false;
    if(a.stop.mode==='income'&&lifeGoalMet(a,w.player))return false;
    if(a.kind==='explore'&&(!explorationEnabled()||!explorationScopeAllowed(actorPlacePosition(w,w.player))))return false;
    if(a.kind==='travel'&&(!validRoadEntranceTarget(w,a)||roadRemaining(a.road)===0||w.player.stamina===6000&&a.road.staminaRemainder!==0||w.worldMinute-a.startMinute+roadEstimate(a.road,w.player.stamina,...actorRoadStatsForSave(w,w.player)).minutes!==a.duration))return false;
  }
  if(Object.hasOwn(w,'activityResult')){
    if(!base(r)||!validGatherTarget(w,w.player,r,false)||!whole(r.endMinute)||r.endMinute<r.startMinute||r.endMinute>w.worldMinute||
      r.endMinute-r.startMinute>r.duration||!['completed','interrupted','failed','stopped'].includes(r.outcome)||!validResultReason(r))return false;
    if(r.outcome==='completed'&&r.stop.mode==='time'&&r.endMinute-r.startMinute!==r.duration)return false;
    if(r.kind==='travel'&&r.outcome==='completed'&&roadRemaining(r.road)!==0)return false;
    if(r.outcome==='completed'&&['amount','income'].includes(r.stop.mode)&&!lifeGoalMet(r,w.player))return false;
    if(r.outcome==='interrupted'&&r.endMinute-r.startMinute>=r.duration)return false;
    if(r.outcome==='failed'&&!w.dead)return false;
  }
  return true;
}
function hydrateJourney(w){
  attachWorldClock(w);
  if(w.playerActivity)w.playerActivity.state='paused';
  return ensureRumors(ensureChronicle(w));
}
function startLifeActivity(kind,duration=null,stop={mode:'time'},to=null,travelMode='steady',contactMode='passive',targetResource=null,securityType=null,entryTarget=null){
  if(!s||blocked()||kind==='localTravel'||!localTravelAllowed(kind)||!Object.hasOwn(lifeConfig.duration,kind)||!validLifeStop(kind,stop))return false;
  if(duration===null)duration=defaultActivityLimit(kind,stop,targetResource);
  if(kind==='garrison'&&(!garrisonEnabled()||duration!==GARRISON.shift||stop.mode!=='time'||!garrisonShiftAvailable(s.player))||kind==='barracks'&&(!garrisonEnabled()||stop.mode!=='time'||!garrisonBarracksAvailable(s.player,duration)))return false;
  if(kind==='guard'&&securityType!=='guard'||securityType&&(!securityEnabled()||!SECURITY_DUTIES[securityType]||kind!==({guard:'guard',search:'explore',patrol:'travel'}[securityType])||stop.mode!=='time'||securityType!=='patrol'&&duration!==SECURITY_DUTIES[securityType].minutes||securityType==='patrol'&&travelMode!=='steady'))return false;
  if(!Number.isSafeInteger(duration)||duration<1||!Number.isSafeInteger(s.worldMinute+duration))return false;
  if(lifeStopMet(kind,stop,targetResource))return false;
  if(kind==='inn'&&(duration!==lifeConfig.duration.inn||s.player.gold<CONFIG.survival.innCost))return false;
  let road=null;
  if(entryTarget&&(kind!=='travel'||securityType))return false;
  if(s.playerRoad&&!roadLifeAllowed(s.playerRoad,kind))return false;
  if(kind==='travel'){
    if(duration!==lifeConfig.roadMinutes||!adj(s.player.loc).includes(to)||!ROAD_MODES.includes(travelMode)||!ROAD_CONTACT_MODES.includes(contactMode)||stop.mode!=='time')return false;
    road=roadDeparture(s.player.loc,to,travelMode);
    if(entryTarget&&!validRoadEntranceTarget(s,{road,entryTarget}))return false;
    if(travelMode==='carriage'&&s.player.gold<roadFare(roadBetween(s.player.loc,to).length))return false;
    duration=roadEstimate(road,s.player.stamina,...actorRoadStats(s.player)).minutes;
  }
  const banditId=kind==='hunt'&&banditHuntEnabled()?banditKnownHere(s,s.player):null;
  if(kind==='hunt'&&(duration!==lifeConfig.huntMinutes||(banditHuntEnabled()?!banditId:s.towns[s.player.loc].danger===0)))return false;
  if(LIFE_PRODUCTION.includes(kind)&&!CONFIG.life.enabled)return false;
  if(kind==='work'&&!playerWorkAvailable(s.player.loc))return false;
  if(kind==='explore'&&!playerExplorationAvailable()||isCraft(kind)&&!craftReady(s.player,kind))return false;
  const resourceId=gatherRulesEnabled()&&isGatherKind(kind)?gatherSelection(s,s.player,kind,targetResource)?.id??null:null;
  if(gatherRulesEnabled()&&isGatherKind(kind)&&(!resourceId||believedCondition(resourceById(resourceId))==='depleted'))return false;
  const cost=kind==='inn'?CONFIG.survival.innCost:road?.mode==='carriage'?roadFare(roadById(road.roadId).length):0;
  if(cost&&!townCashAvailable(s,s.player.loc,s.player,'background',true,cost))return false;
  if(s.playerRoad?.carriage&&duration>ROAD_SHORT_STOP-s.playerRoad.carriage.shortStopMinutes){
    if(!askConfirm(textOf('ui.confirm.carriage-stay')))return false;
    disembarkRoadTrip(s.playerRoad);
  }
  if(s.playerRoad)releaseRoadContacts();
  reconcileLifeProgress();
  if(road)clearLocationProduction();
  if(LIFE_PRODUCTION.includes(kind))ensureEquipment();
  if(s.v===6&&kind==='work'){
    s.player.lifeProgress.work=0;
    prepareNpcActivities(true);
    if(!workReservationFor(s,s.player)){s.workDeniedAt=s.worldMinute;log('journal.not-hired');commit();return false;}
  }
  if(resourceId){
    const q=s.playerRoad?.production??s.player.lifeProgress,previous=s.player.lifeProgress[kind+'Target'];
    if(previous!==resourceId&&(previous||resourceById(resourceId).type!=='ordinary'))q[kind]=0;
    s.player.lifeProgress[kind+'Target']=resourceId;
    if(resourceById(resourceId).type==='ordinary'||!playerObservationEnabled())observeKnownResource(s,s.player,resourceId);
  }
  if(securityType&&!reserveSecurity(s.player,securityType,road?.roadId??null))return false;
  if(kind==='travel'&&garrisonEnabled()&&!leaveGarrisonForTravel())return false;
  if(!settleTownCash(s,s.player.loc,s.player,'background',true,cost))throw Error('service payment changed after validation');
  if(isCraft(kind))craftBegin(s.player,kind);
  delete s.activityResult;
  s.playerActivity={kind,state:'running',startMinute:s.worldMinute,duration,stop:{...stop},loc:s.player.loc,...(banditId?{banditId}:{}),...(resourceId?{resourceId}:{}),...(kind==='travel'?{to,road,contactMode,risk:newRoadRisk(),...(road.mode==='carriage'?{carriage:{shortStopMinutes:0}}:{}),...(entryTarget?{entryTarget}:{})}:{}),cost,food:0,herb:0,...noMaterialWork(),wage:0,produced:0,...(s.v===6&&kind==='work'?{workGoods:0}:{}),foodUsed:0,healed:0,staminaChange:0};
  commit();return true;
}
function startWaitActivity(duration=lifeConfig.duration.wait){return startLifeActivity('wait',duration);}
// Says only that this search turned up nothing, never whether anything is left to find.
function staminaChangeText(a){return textOf('ui.activity.stamina',{change:a.staminaChange});}
// The message for looking around without finding anything new, or '' when it does not apply.
function quietExploration(a){
  if(a?.kind!=='explore'||a.stop?.condition==='points'||a.discoveries||!['completed','stopped'].includes(a.outcome))return '';
  if(banditHuntEnabled()&&banditKnownHere(s,s.player))return 'journal.quiet-bandits';
  return 'journal.quiet-'+(s.playerLocal?.placeId??'road');
}
function finishLifeActivity(outcome,reason=''){
  if(s.v===6&&s.playerActivity.kind==='work')s.playerActivity.wage+=closeWorkActivity(s.player);
  if(securityEnabled())s.playerActivity.wage+=finishSecurity(s.player,outcome==='completed');
  if(garrisonEnabled())s.playerActivity.wage+=finishGarrisonShift(s.player,s.playerActivity,outcome==='completed');
  const {state,...a}=s.playerActivity;
  s.activityResult={...a,endMinute:s.worldMinute,outcome,reason};
  delete s.playerActivity;delete s.gatherDecision;
  recordSurvey(s.activityResult);
  const quiet=quietExploration(s.activityResult);if(quiet)log(quiet,{stamina:s.activityResult.staminaChange});
  else if(s.activityResult.stop?.condition==='points'&&s.activityResult.checked)log('journal.points-checked',{points:s.activityResult.checked.map(checkedPoint)});
}
function disembarkRoadTrip(t){
  t.road=roadSetMode(t.road,'steady');delete t.carriage;
}
function updateActiveRoadEstimate(t){
  if(t===s.playerActivity)t.duration=s.worldMinute-t.startMinute+roadEstimate(t.road,s.player.stamina,...actorRoadStats(s.player)).minutes;
}
function changeRoadMode(mode){
  const t=playerTrip();if(!t||s.dead||s.battle||s.playerActivity&&s.playerActivity.kind!=='travel'||!ROAD_MODES.includes(mode))return false;
  if(mode===t.road.mode)return true;
  if(mode==='carriage')return false; // Cannot hire a new carriage out on the road.
  if(t.carriage){if(!askConfirm(textOf('ui.confirm.walk')))return false;disembarkRoadTrip(t);}
  t.road=roadSetMode(t.road,mode);updateActiveRoadEstimate(t);commit();return true;
}
function setRoadContactMode(mode){
  const t=playerTrip();if(!t||s.dead||s.battle||!ROAD_CONTACT_MODES.includes(mode))return false;
  t.contactMode=mode;if(mode==='avoid')releaseRoadContacts();commit();return true;
}
function parkPlayerRoad(reason='stopped-on-road'){
  const a=s.playerActivity;if(a?.kind!=='travel')return false;
  clearLifePlayback();
  s.playerRoad={...roadTripSnapshot(a),production:{food:0,herb:0}};
  finishLifeActivity(roadRemaining(a.road)===0?'stopped':'interrupted',reason);return true;
}
function stopRoadTravel(){
  if(s.dead||s.battle||!parkPlayerRoad())return false;
  commit();return true;
}
function turnRoadTrip(){
  const t=s.playerRoad;if(!t||blocked())return false;
  const road=roadTurn(t.road);
  if(t.carriage){
    const fee=roadFare(roadRemaining(road),false);
    if(s.player.gold<fee||!Number.isSafeInteger(t.cost+fee)||!askConfirm(textOf('ui.confirm.carriage-turn',{fee})))return false;
    if(!settleTownCash(s,t.loc,s.player,'background',true,fee))return false;
    t.cost+=fee;
  }
  t.road=road;t.to=roadDestination(road);commit();return true;
}
function startRoadContinuation(entryTarget=null){
  const t=s.playerRoad;if(!t||blocked())return false;
  if(entryTarget&&!validRoadEntranceTarget(s,{...t,entryTarget}))return false;
  releaseRoadContacts();delete s.activityResult;
  if(roadRemaining(t.road)===0){
    s.player.loc=t.to;observePlace(s,s.player,'town-'+t.to);delete s.playerRoad;reconcileLifeProgress();log('journal.arrived',{place:townId(t.to)});noticeOrders();commit();return true;
  }
  const duration=roadEstimate(t.road,s.player.stamina,...actorRoadStats(s.player)).minutes;
  s.playerActivity={kind:'travel',state:'running',startMinute:s.worldMinute,duration,stop:{mode:'time'},...roadTripSnapshot(t),...(entryTarget?{entryTarget}:{}),food:0,herb:0,...noMaterialWork(),wage:0,produced:0,foodUsed:0,healed:0,staminaChange:0};
  delete s.playerRoad;commit();return true;
}
function continueRoadTrip(){if(startRoadContinuation()&&s.playerActivity)playLifeActivity();}
function settleAdventureActivity(a){
  if(a.kind==='travel'){
    s.player.loc=a.to;observePlace(s,s.player,'town-'+a.to);reconcileLifeProgress();log('journal.arrived',{place:townId(a.to)});noticeOrders();
    // Distance-based risk was already settled on the road; no arrival reroll.
  }else if(a.kind==='hunt'){
    if(banditHuntEnabled()){startBattle(true,null,null,a.banditId);if(!s.battle){observeBanditSite(s,s.player);s.activityResult.outcome='stopped';s.activityResult.reason='target-gone';}}
    else if(s.towns[a.loc].danger>0)startBattle(true);
    else log('journal.bandits-gone');
  }
}
function advanceLifeActivity(minutes,liveFrame=false){
  const a=s?.playerActivity;
  if(!a||a.state!=='running'||s.gatherDecision||!Number.isSafeInteger(minutes)||minutes<1)return false;
  const end=a.startMinute+a.duration,target=Math.min(minutes,end-s.worldMinute);
  if(!CONFIG.minuteLife.enabled){advanceWorldTime(target,settleLegacyDay);if(s.dead)finishLifeActivity('failed');else if(s.worldMinute===end)finishLifeActivity('completed');commit();return true;}
  if(a.kind==='work'&&(s.v===6?!workReservationFor(s,s.player):!playerWorkAvailable(a.loc))){s.player.lifeProgress.work=0;finishLifeActivity('stopped',s.v===6?'not-hired':'work-full');commit();return true;}
  if(gatherRulesEnabled()&&isGatherKind(a.kind)&&!resourceStock(s,a.resourceId)&&(s.worldMinute>a.startMinute||resourceById(a.resourceId).type==='ordinary'||!playerObservationEnabled())){observeKnownResource(s,s.player,a.resourceId);finishLifeActivity('stopped','resource-empty');commit();return true;}
  let reason=null,riskEncounter=false,reachedEntrance=false,localArrived=false,gatherTie=false;
  advancePlayerTime(target,a.kind==='travel'?'roadTravel':a.kind,{
    nextExtra:()=>a.kind==='travel'?Math.min(roadNextSegment(a.road,s.player.stamina,...actorRoadStats(s.player)).minutes,roadPracticeNode(s.player,a.road),roadRiskNode(a),roadEntranceNode(a),explorationTravelNode(s.player,a.road)):a.kind==='localTravel'?Math.min(localTravelStep(s.playerLocal.path,s.player.stamina,...actorRoadStats(s.player)).minutes,roadPracticeNode(s.player,s.playerLocal.path),explorationTravelNode(s.player,s.playerLocal.path,localLinkById(s.playerLocal.path.roadId))):Math.min(productionNode(a.kind),conditionNode(a),explorationTimeNode(s.player,a.kind),playerObservationEnabled()&&(a.kind==='explore'&&uncheckedPoints(a).length||emptyPointVisit(a))?1:Infinity),
    before:foodUsed=>{a.foodUsed+=foodUsed;},
    after:(step,efficiency,healed,foodUsed,staminaChange,work,gather)=>{
      a.healed+=healed;a.staminaChange+=staminaChange;a.foodUsed+=foodUsed;
      if(a.kind==='travel'){
        const before=s.player.stamina,x=roadNextSegment(a.road,before,...actorRoadStats(s.player),step);
        if(a.entryTarget){const t=knownRoadEntrances(a).find(e=>e.id===a.entryTarget);if(t&&(x.position.distance-t.distance)*a.road.direction>=0){x.distance=Math.abs(t.distance-a.road.distance);x.position.distance=t.distance;reachedEntrance=true;}}
        if(!s.dead)countActivityDiscoveries(a,settleExplorationTravel(s.player,a.road,x.position,x.distance));
        a.road=x.position;s.player.stamina=x.stamina;a.staminaChange+=x.stamina-before;
        riskEncounter=settleRoadRisk(a,x.distance);
        if(settleRoadPractice(s.player,x.walkingMinutes))a.duration=s.worldMinute-a.startMinute+roadEstimate(a.road,s.player.stamina,...actorRoadStats(s.player)).minutes;
      }
      if(a.kind==='localTravel'){
        const before=s.player.stamina,x=localTravelStep(s.playerLocal.path,before,...actorRoadStats(s.player),step);
        if(!s.dead)countActivityDiscoveries(a,settleExplorationTravel(s.player,s.playerLocal.path,x.position,x.distance));
        s.playerLocal.path=x.position;s.player.stamina=x.stamina;a.staminaChange+=x.stamina-before;localArrived=x.arrived;
        if(settleRoadPractice(s.player,x.walkingMinutes))a.duration=s.worldMinute-a.startMinute+localEstimate(x.position,s.player.stamina,actorRoadStats(s.player)).minutes;
      }
      if(s.playerRoad?.carriage)s.playerRoad.carriage.shortStopMinutes+=step;
      if((!s.dead||s.v===6&&a.kind==='work')&&LIFE_PRODUCTION.includes(a.kind)){
        reason=productionStep(a,step,efficiency,work,gather);
        gatherTie=!!gather?.get(s.player.id)?.tied&&(!reason||reason==='gather-tie');
        if(gatherTie&&!reason)reason='gather-tie';
      }
      if(!s.dead&&isCraft(a.kind)){
        const made=craftStep(s.player,step*roadLifeEfficiency(efficiency));a.produced+=made;
        // The next batch starts at once; with nothing left to make it from, the work is over.
        // A rental that ends stops the work there; the piece and its progress stay with the maker.
        if(!lifeGoalMet(a)&&s.worldMinute<end){
          if(isComplex(a.kind)&&!rentalHere(s.player,a.kind))reason='rental-over';
          else if(made&&!craftBegin(s.player,a.kind))reason='no-material';
        }
      }
      if(!s.dead&&playerObservationEnabled()){
        if(a.kind==='explore')checkSpecialPoint(a);
        else if(isGatherKind(a.kind))observeKnownResource(s,s.player,a.resourceId);
      }
      if(!s.dead&&a.kind!=='travel'&&a.kind!=='localTravel')countActivityDiscoveries(a,settleExplorationTime(s.player,a.kind,step));
    },
    renewWork:()=>a.kind==='work'&&!reason&&!workReservationFor(s,s.player)&&s.worldMinute<end&&!lifeGoalMet(a),
    checkpoint:()=>{
      if(s.dead)finishLifeActivity('failed','dead');
      else if(riskEncounter){parkPlayerRoad('bandit-ambush');startBattle(false,a.risk.district,a.risk.danger);}
      else if(playerRoadContacts().length){if(a.kind==='travel')parkPlayerRoad('road-meeting');else finishLifeActivity(s.worldMinute>=a.startMinute+a.duration?'stopped':'interrupted','road-meeting');}
      else if(reachedEntrance){parkPlayerRoad('entrance-reached');}
      else if(localArrived){finishLifeActivity('completed');settleLocalArrival();}
      else if((a.stop.mode==='income'||gatherRulesEnabled()&&isGatherKind(a.kind)&&a.stop.mode==='amount')&&lifeGoalMet(a))finishLifeActivity('completed',reason||'');
      else if(a.stop.condition==='scarce'&&resourceStock(s,a.resourceId)>0&&lifeGoalMet(a))finishLifeActivity('completed',reason&&reason!=='gather-tie'?reason:'resource-scarce');
      else if(gatherTie&&s.worldMinute<end&&resourceStock(s,a.resourceId)>0){
        s.gatherDecision={kind:'gatherTie',resourceId:a.resourceId,at:s.worldMinute};
        a.state='paused';clearLifePlayback();
      }
      else if(reason)finishLifeActivity('stopped',reason);
      else if(a.kind==='hunt'&&!banditHuntEnabled()&&s.towns[a.loc].danger===0)finishLifeActivity('stopped','bandits-cleared');
      else if(lifeGoalMet(a))finishLifeActivity('completed');
      else if(a.kind==='work'&&(s.v===6?!workReservationFor(s,s.player):!playerWorkAvailable(a.loc))){if(s.v===6&&s.worldMinute<end)s.workDeniedAt=s.worldMinute;s.player.lifeProgress.work=0;finishLifeActivity(s.worldMinute===end&&a.stop.mode==='time'?'completed':'stopped',s.worldMinute===end&&a.stop.mode==='time'?'':s.v===6?'not-rehired':'work-full');}
      else if(a.stop.mode==='condition'&&!['stamina','scarce'].includes(a.stop.condition)&&s.player.hp<s.player.maxhp&&s.player.satiety===0&&s.player.food===0)finishLifeActivity('stopped','starving');
      else if(a.kind==='travel'?roadRemaining(a.road)===0:s.worldMinute===end){
        const adventure=['travel','hunt'].includes(a.kind);
        finishLifeActivity(a.stop.mode==='time'?'completed':'stopped',a.stop.mode==='time'?'':'time-limit');
        if(adventure)settleAdventureActivity(a);
      }
      reconcileLifeProgress();pruneRoadContacts();save();
      return !!s.playerActivity&&!s.gatherDecision;
    }
  });
  if(liveFrame&&s.playerActivity&&!s.gatherDecision)renderLifeFrame();else render();return true;
}
function advanceWaitActivity(minutes){return advanceLifeActivity(minutes);}
function pauseWaitActivity(){
  if(s?.playerActivity?.state!=='running')return false;
  s.playerActivity.state='paused';commit();return true;
}
function resumeWaitActivity(){
  const a=s?.playerActivity;
  if(!a||a.state!=='paused'||s.gatherDecision)return false;
  a.state='running';commit();playLifeActivity();return true;
}
function endWaitActivity(){
  if(!s?.playerActivity||s.gatherDecision||s.playerActivity.kind==='travel'||!askConfirm(textOf(isCraft(s.playerActivity.kind)?'ui.confirm.end-craft':'ui.confirm.end-activity')))return false;
  finishLifeActivity('interrupted');commit();return true;
}
function dismissActivityResult(){
  if(!s?.activityResult)return false;
  delete s.activityResult;commit();return true;
}
function runLifeActivity(kind,duration=null,stop={mode:'time'}){if(startLifeActivity(kind,duration,stop))playLifeActivity();}
function waitHour(){runLifeActivity('wait');}
function freeRest(){runLifeActivity('rest');}

// Browser playback advances actual simulation slices. Node tests and isolated historical
// regression can execute the identical settlement synchronously.
let playbackTimer=null,playbackWorld=null;
function clearLifePlayback(){if(playbackTimer!==null&&typeof clearTimeout==='function')clearTimeout(playbackTimer);playbackTimer=null;playbackWorld=null;}
function playLifeActivity(){
  const a=s?.playerActivity;if(!a||a.state!=='running')return false;
  if(typeof window==='undefined'||!minuteNpcEnabled())return advanceLifeActivity(a.startMinute+a.duration-s.worldMinute);
  clearLifePlayback();playbackWorld=s;
  const journey=s,activity=a,slice=Math.max(1,Math.ceil(a.duration/24));
  const frame=()=>{
    playbackTimer=null;
    if(s!==journey||s.playerActivity!==activity||activity.state!=='running'){clearLifePlayback();return;}
    // Open dialogs and confirmation block state progression, not merely display.
    if(!document.getElementById('person-dialog')?.open&&!pageDialogOpen())advanceLifeActivity(slice,true);
    if(s===journey&&s.playerActivity===activity&&activity.state==='running')playbackTimer=setTimeout(frame,70);
    else clearLifePlayback();
  };
  playbackTimer=setTimeout(frame,70);return true;
}
function skipLifePlayback(){
  const a=s?.playerActivity;
  if(!a||a.state!=='running'||document.getElementById('person-dialog')?.open)return false;
  clearLifePlayback();return advanceLifeActivity(a.startMinute+a.duration-s.worldMinute);
}
