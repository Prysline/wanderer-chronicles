// v0.4-B: shared deterministic road topology and movement kernel.
// Distance: integer micro-units (1 displayed unit = 1,000,000).
// Stamina remainder: thousandths of the existing 0..6000 stamina scale.
// No clock, random, money or rendering side effects in the kernel.
const ROAD_UNIT=1000000, ROAD_STAMINA_UNIT=1000;
const ROAD_MODES=Object.freeze(['rush','steady','stopgo','carriage']);
const ROAD_MODE_SPEED=Object.freeze({rush:1500,steady:1000,stopgo:1000,carriage:1800});
const ROAD_MODE_COST=Object.freeze({rush:8,steady:4,stopgo:4,carriage:2});
const ROAD_LENGTH=480*ROAD_UNIT;
const roadProfiles=Object.freeze(roads.map(([a,b])=>Object.freeze({
  id:'road-'+Math.min(a,b)+'-'+Math.max(a,b),a:Math.min(a,b),b:Math.max(a,b),
  length:ROAD_LENGTH,footSpeed:1000,carriageSpeed:1000,staminaCost:1000,restRate:1000,
  carriage:true,food:DATA.roadGather['road-'+Math.min(a,b)+'-'+Math.max(a,b)]?.includes('food')??false,herb:DATA.roadGather['road-'+Math.min(a,b)+'-'+Math.max(a,b)]?.includes('herb')??false
})));
function roadById(id){return roadProfiles.find(r=>r.id===id)||null;}
function roadBetween(a,b){return roadProfiles.find(r=>r.a===a&&r.b===b||r.a===b&&r.b===a)||null;}
function roadNeighbors(town){return roadProfiles.filter(r=>r.a===town||r.b===town).map(r=>r.a===town?r.b:r.a);}
function roadBoundedInt(n,min,max){return Number.isSafeInteger(n)&&n>=min&&n<=max;}
function roadRemaining(p,r=roadById(p.roadId)){if(!r)throw RangeError('未知道路');return p.direction===1?r.length-p.distance:p.distance;}
function roadDestination(p){const r=roadById(p.roadId);if(!r)throw RangeError('未知道路');return p.direction===1?r.b:r.a;}
function roadDeparture(from,to,mode='steady'){
  const r=roadBetween(from,to);if(!r||!ROAD_MODES.includes(mode)||mode==='carriage'&&!r.carriage)throw RangeError('無效道路或移動方式');
  return {roadId:r.id,distance:from===r.a?0:r.length,direction:from===r.a?1:-1,mode,resting:false,staminaRemainder:0};
}
function validRoadPosition(p){return validTravelPosition(p,p&&roadById(p.roadId));}
function validTravelPosition(p,r){
  if(!p||typeof p!=='object'||Array.isArray(p))return false;
  return !!r&&p.roadId===r.id&&roadBoundedInt(p.distance,0,r.length)&&[1,-1].includes(p.direction)&&ROAD_MODES.includes(p.mode)&&
    (p.mode!=='carriage'||r.carriage)&&typeof p.resting==='boolean'&&(!p.resting||p.mode==='stopgo')&&
    roadBoundedInt(p.staminaRemainder,0,ROAD_STAMINA_UNIT-1);
}
function roadTurn(p){if(!validRoadPosition(p))throw RangeError('無效道路位置');return {...p,direction:-p.direction};}
function roadSetMode(p,mode){
  if(!validRoadPosition(p)||!ROAD_MODES.includes(mode)||mode==='carriage'&&!roadById(p.roadId).carriage)throw RangeError('無效移動方式');
  return {...p,mode,resting:mode==='stopgo'&&p.resting};
}
// Attributes are stored in tenths of a displayed point; multiplier denominator 2000.
function roadAttributeMultiplier(value,sign=1){
  if(!roadBoundedInt(value,0,CONFIG.ability.cap))throw RangeError('無效人物屬性');
  return Math.max(1200,Math.min(2800,2000+sign*(value-CONFIG.ability.start)));
}
function roadFatigueSpeed(staminaMilli){return staminaMilli>=3600*ROAD_STAMINA_UNIT?1000:staminaMilli>=1800*ROAD_STAMINA_UNIT?850:staminaMilli>0?650:0;}
function roadFare(distance,initial=true){
  if(!roadBoundedInt(distance,0,Number.MAX_SAFE_INTEGER))throw RangeError('無效車程');
  return (initial?2:0)+Math.floor(distance/ROAD_LENGTH)*6+Math.ceil((distance%ROAD_LENGTH)*6/ROAD_LENGTH);
}
function roadResolveRest(p,staminaMilli){
  if(p.mode==='carriage')return {...p,resting:false};
  if(staminaMilli===0&&p.mode!=='stopgo')p={...p,mode:'stopgo',resting:true};
  if(p.mode==='stopgo')return {...p,resting:p.resting?staminaMilli<1800*ROAD_STAMINA_UNIT:staminaMilli<=600*ROAD_STAMINA_UNIT};
  return {...p,resting:false};
}
function roadRates(p,staminaMilli,agility=CONFIG.ability.start,endurance=CONFIG.ability.start,r=roadById(p.roadId)){
  const q=roadResolveRest(p,staminaMilli);
  if(q.resting)return {position:q,speed:0,stamina:8*r.restRate};
  const carriage=q.mode==='carriage',ability=carriage?2000:roadAttributeMultiplier(agility);
  const fatigue=carriage?1000:roadFatigueSpeed(staminaMilli),terrain=carriage?r.carriageSpeed:r.footSpeed;
  const speed=Math.round(ROAD_MODE_SPEED[q.mode]*ability*fatigue*terrain/2000000);
  const stamina=-Math.round(ROAD_MODE_COST[q.mode]*roadAttributeMultiplier(endurance,-1)*r.staminaCost/2000);
  return {position:q,speed,stamina};
}
// Stop at the next arrival/fatigue/recovery node; callers can impose an earlier world node.
function roadNextSegment(p,stamina,agility=CONFIG.ability.start,endurance=CONFIG.ability.start,maxMinutes=Number.MAX_SAFE_INTEGER,r=roadById(p?.roadId)){
  if(!validTravelPosition(p,r)||!roadBoundedInt(stamina,0,6000)||!roadBoundedInt(maxMinutes,1,Number.MAX_SAFE_INTEGER))throw RangeError('無效道路結算');
  const total=stamina*ROAD_STAMINA_UNIT+p.staminaRemainder;
  if(total>6000*ROAD_STAMINA_UNIT)throw RangeError('體力超出上限');
  const rates=roadRates(p,total,agility,endurance,r),q=rates.position;
  if(roadRemaining(q,r)===0)return {position:q,stamina,minutes:0,distance:0,walkingMinutes:0,arrived:true};
  let minutes=maxMinutes;
  if(rates.speed>0)minutes=Math.min(minutes,Math.ceil(roadRemaining(q,r)/rates.speed));
  if(q.resting)minutes=Math.min(minutes,Math.ceil((1800*ROAD_STAMINA_UNIT-total)/rates.stamina));
  else if(q.mode!=='carriage'&&rates.stamina<0){
    const loss=-rates.stamina;
    if(total>=3600*ROAD_STAMINA_UNIT)minutes=Math.min(minutes,Math.floor((total-3600*ROAD_STAMINA_UNIT)/loss)+1);
    else if(total>=1800*ROAD_STAMINA_UNIT)minutes=Math.min(minutes,Math.floor((total-1800*ROAD_STAMINA_UNIT)/loss)+1);
    if(q.mode==='stopgo'&&total>600*ROAD_STAMINA_UNIT)minutes=Math.min(minutes,Math.ceil((total-600*ROAD_STAMINA_UNIT)/loss));
    else if(total>0)minutes=Math.min(minutes,Math.ceil(total/loss));
  }
  if(!roadBoundedInt(minutes,1,Number.MAX_SAFE_INTEGER))throw Error('無效道路節點');
  const distance=Math.min(roadRemaining(q,r),rates.speed*minutes);
  const nextStamina=Math.max(0,Math.min(6000*ROAD_STAMINA_UNIT,total+rates.stamina*minutes));
  const pos=roadResolveRest({...q,distance:q.distance+q.direction*distance,staminaRemainder:nextStamina%ROAD_STAMINA_UNIT},nextStamina);
  return {position:pos,stamina:Math.floor(nextStamina/ROAD_STAMINA_UNIT),minutes,distance,
    walkingMinutes:distance>0&&q.mode!=='carriage'?minutes:0,arrived:roadRemaining(pos,r)===0};
}
function roadEstimate(p,stamina,agility=CONFIG.ability.start,endurance=CONFIG.ability.start,r=roadById(p?.roadId)){
  let position={...p},minutes=0,walkingMinutes=0,restMinutes=0;
  for(let i=0;i<100000;i++){
    const x=roadNextSegment(position,stamina,agility,endurance,Number.MAX_SAFE_INTEGER,r);
    position=x.position;stamina=x.stamina;minutes+=x.minutes;walkingMinutes+=x.walkingMinutes;
    if(x.distance===0)restMinutes+=x.minutes;
    if(x.arrived)return {minutes,stamina,walkingMinutes,restMinutes};
  }
  throw Error('道路估算未收斂');
}
// Save actual road state with each active trip (PC and NPC share the same kernel).
function validTripRoad(p,from,to,stamina,complete=false){
  if(!validRoadPosition(p)||!roadBoundedInt(stamina,0,6000)||stamina===6000&&p.staminaRemainder!==0)return false;
  const r=roadBetween(from,to);
  return !!r&&p.roadId===r.id&&roadDestination(p)===to&&(complete?roadRemaining(p)===0:roadRemaining(p)>0);
}
function actorRoadStatsForSave(world,actor){
  const attrs=CONFIG.ability.enabled?(actor.ability??abilityInitial(actor,world)).attrs:null;
  return [attrs?.[1]??CONFIG.ability.start,attrs?.[2]??CONFIG.ability.start];
}
function actorRoadStats(actor){
  const attrs=CONFIG.ability.enabled?abilitiesFor(actor).attrs:null;
  return [attrs?.[1]??CONFIG.ability.start,attrs?.[2]??CONFIG.ability.start];
}
// Travel practice counts only minutes of actual pedestrian movement. Keep the
// partial four-hour threshold across days/roads; discard completed excess uses.
const ROAD_PRACTICE_MINUTES=240, ROAD_DAILY_USES=2;
function validRoadPractice(actor){return !Object.hasOwn(actor,'roadPractice')||roadBoundedInt(actor.roadPractice,0,ROAD_PRACTICE_MINUTES-1);}
function roadPracticeNode(actor,p){
  if(!CONFIG.ability.enabled||p.mode==='carriage'||roadResolveRest(p,actor.stamina*ROAD_STAMINA_UNIT+p.staminaRemainder).resting)return Infinity;
  return ROAD_PRACTICE_MINUTES-(actor.roadPractice??0);
}
function settleRoadPractice(actor,minutes){
  if(!CONFIG.ability.enabled||!minutes)return false;
  const total=(actor.roadPractice??0)+minutes;
  actor.roadPractice=total%ROAD_PRACTICE_MINUTES;
  if(total<ROAD_PRACTICE_MINUTES)return false;
  const c=CONFIG.ability,v=abilitiesFor(actor);
  if(v.day!==s.day){v.day=s.day;v.uses.fill(0);v.gains.fill(0);delete v.roadUses;}
  if((v.roadUses??0)>=ROAD_DAILY_USES)return false;
  actor.ability=v;v.roadUses=(v.roadUses??0)+1;
  for(const [i,rate] of [[2,c.primaryGain],[1,c.secondaryGain]]){
    const gain=abilityIncrement(v.attrs[i],rate);v.attrs[i]+=gain;v.gains[i]+=gain;
  }
  return true;
}
const ROAD_CONTACT_MODES=['passive','active','avoid'];
const ROAD_SHORT_STOP=30;
// Fixed-point cumulative hazard: each moving micro-unit contributes an integer
// rate, so caller slices, pauses and reloads cannot change the risk threshold.
const ROAD_RISK_SCALE=1000000000000;
const ROAD_RISK_MAX=Math.ceil(-Math.log(1/4294967296)*ROAD_RISK_SCALE);
function newRoadRisk(){return {threshold:Math.max(1,Math.ceil(-Math.log1p(-rng())*ROAD_RISK_SCALE)),units:0,triggered:false};}
function validRoadRisk(risk,road){
  if(!risk||!roadBoundedInt(risk.threshold,1,ROAD_RISK_MAX)||!roadBoundedInt(risk.units,0,risk.threshold)||typeof risk.triggered!=='boolean')return false;
  if(!risk.triggered)return risk.units<risk.threshold&&!Object.hasOwn(risk,'district')&&!Object.hasOwn(risk,'danger');
  const r=roadById(road.roadId);
  return risk.units===risk.threshold&&[r.a,r.b].includes(risk.district)&&roadBoundedInt(risk.danger,1,CONFIG.world.dangerMax);
}
function roadRiskRate(t){
  const danger=banditEnabled()?banditRoadDanger(s,t.road.roadId):s.towns[t.to].danger;
  const p=clamp(danger*CONFIG.world.travelEncounterPerDanger*securityRiskFactor(s,t.road.roadId),0,1);
  return p===1?t.risk.threshold:Math.round(-Math.log1p(-p)*ROAD_RISK_SCALE/ROAD_LENGTH);
}
function roadRiskNode(t,actor=s.player){
  if(t.risk.triggered)return Infinity;
  const rate=roadRiskRate(t);
  const speed=roadRates(t.road,actor.stamina*ROAD_STAMINA_UNIT+t.road.staminaRemainder,...actorRoadStats(actor)).speed;
  if(!rate||!speed)return Infinity;
  const distance=banditEnabled()?banditRiskDistance(t,rate):Math.ceil((t.risk.threshold-t.risk.units)/rate);
  return distance>roadRemaining(t.road)?Infinity:Math.max(1,Math.ceil(distance/speed));
}
function settleRoadRisk(t,distance,npc=false){
  if(banditEnabled())distance=banditExposure(t.road,distance);
  if(!distance||t.risk.triggered)return false;
  const rate=roadRiskRate(t);if(!rate)return false;
  const risk=t.risk;
  if(distance>=Math.ceil((risk.threshold-risk.units)/rate)){
    const g=banditEnabled()?(npc?banditRoadGroups(s,t.road.roadId)[0]:banditTarget(s,banditRoadGroups(s,t.road.roadId))):null;
    if(banditEnabled()&&!g)return false;
    risk.units=risk.threshold;risk.triggered=true;risk.district=t.to;risk.danger=g?.strength??s.towns[t.to].danger;if(g)risk.banditId=g.id;return true;
  }
  risk.units+=rate*distance;return false;
}
function playerTrip(world=s){
  return world.playerActivity?.kind==='travel'?world.playerActivity:world.playerRoad??(world.dead&&world.activityResult?.kind==='travel'&&world.activityResult.outcome==='failed'?world.activityResult:null);
}
function playerOnRoad(){return !!(s&&playerTrip(s));}
function playerOutsideTown(){return !!(s&&(s.playerLocal||playerOnRoad()));}
function townBlocked(){return blocked()||playerOutsideTown();}
function validPlayerTripFields(t){
  if(!t||!validRoadPosition(t.road)||!validRoadRisk(t.risk,t.road)||!roadBoundedInt(t.loc,0,towns.length-1)||!roadBoundedInt(t.cost,0,Number.MAX_SAFE_INTEGER)||!ROAD_CONTACT_MODES.includes(t.contactMode))return false;
  const r=roadById(t.road.roadId);
  if(![r.a,r.b].includes(t.loc)||t.to!==roadDestination(t.road))return false;
  if(t.road.mode==='carriage')return !!t.carriage&&Object.keys(t.carriage).length===1&&roadBoundedInt(t.carriage.shortStopMinutes,0,ROAD_SHORT_STOP)&&t.cost>=roadFare(r.length);
  return !Object.hasOwn(t,'carriage');
}
function validPlayerRoad(w){
  if(!Object.hasOwn(w,'playerRoad'))return true;
  const t=w.playerRoad;
  if(!validPlayerTripFields(t)||t.loc!==w.player.loc||w.playerActivity?.kind==='travel'||w.player.stamina===6000&&t.road.staminaRemainder!==0)return false;
  const p=t.production;
  if(!p||Object.keys(p).length!==2||!['food','herb'].every(k=>roadBoundedInt(p[k],0,lifeConfig.duration[k]*100-1)))return false;
  if(w.playerActivity){
    const a=w.playerActivity;if(!roadLifeAllowed(t,a.kind))return false;
    if(t.carriage&&a.duration-(w.worldMinute-a.startMinute)>ROAD_SHORT_STOP-t.carriage.shortStopMinutes)return false;
  }
  return true;
}
function roadLifeAllowed(t,kind){
  return ['wait','rest','explore'].includes(kind)||isCraft(kind)||['food','herb'].includes(kind)&&roadById(t.road.roadId)[kind];
}
function roadLifeEfficiency(e){return s.playerRoad?Math.floor(e/2):e;}
function roadTripSnapshot(a){
  return {loc:a.loc,to:a.to,road:{...a.road},cost:a.cost,contactMode:a.contactMode,risk:{...a.risk},...(a.carriage?{carriage:{...a.carriage}}:{})};
}
function actorPosition(world,actor){
  const local=actor===world.player?world.playerLocal:actor.npcLocal;
  if(local){
    const l=local;
    return l.path?{kind:'path',roadId:l.path.roadId,distance:l.path.distance,direction:l.path.direction}:{kind:'place',placeId:l.placeId};
  }
  const activity=actor.npcActivity,a=actor===world.player?playerTrip(world):activity?.roadStop??(activity?.kind==='travel'?activity:null);
  if(!a)return {kind:'town',town:actor.loc};
  const p=a.road;
  if(!validRoadPosition(p))throw RangeError('旅行缺少有效道路位置');
  return {kind:'road',roadId:p.roadId,distance:p.distance,direction:p.direction};
}
function sameTownPosition(world,a,b){
  const x=actorPlacePosition(world,a),y=actorPlacePosition(world,b);
  return x.kind==='place'&&y.kind==='place'&&placeById(x.placeId)?.kind==='town'&&samePlacePosition(x,y);
}
function sameSitePosition(world,a,b){
  const x=actorPlacePosition(world,a),y=actorPlacePosition(world,b);
  return x.kind==='place'&&y.kind==='place'&&placeById(x.placeId)?.kind!=='town'&&samePlacePosition(x,y);
}
// Intersection fraction within a shared linear time slice; null means no crossing.
function roadCrossing(a0,a1,b0,b1){
  if(![a0,a1,b0,b1].every(p=>p&&p.kind==='road'&&roadById(p.roadId)&&roadBoundedInt(p.distance,0,roadById(p.roadId).length)))return null;
  if(![a1,b0,b1].every(p=>p.roadId===a0.roadId))return null;
  const start=a0.distance-b0.distance,end=a1.distance-b1.distance;
  if(start===0)return 0;if(end===0)return 1;
  if(Math.sign(start)===Math.sign(end))return null;
  return start/(start-end);
}

// Resolve crossings at shared integer minutes, without relocating either traveller.
const ROAD_CONTACT_MAX=5*ROAD_UNIT;
let roadOfferProbe=false;
function roadActors(w=s){return [w.player,...w.npcs].map(n=>({n,p:actorPosition(w,n)})).filter(x=>x.p.kind==='road').sort((a,b)=>a.n.id-b.n.id);}
function contactActors(c,w=s){const all=[w.player,...w.npcs];return [all.find(n=>n.id===c.a),all.find(n=>n.id===c.b)];}
function contactNear(c,w=s){
  const [a,b]=contactActors(c,w);if(!a||!b)return false;
  const x=actorPosition(w,a),y=actorPosition(w,b);
  return x.kind==='road'&&y.kind==='road'&&x.roadId===c.roadId&&y.roadId===c.roadId&&Math.abs(x.distance-y.distance)<=c.range;
}
function roadPairContact(a,b,w=s){return (w.roadContacts??[]).find(c=>c.a===Math.min(a.id,b.id)&&c.b===Math.max(a.id,b.id)&&contactNear(c,w));}
function openRoadPair(a,b){return roadPairContact(a,b)?.status==='open';}
function playerRoadContacts(w=s){return (w.roadContacts??[]).filter(c=>c.status==='open'&&(c.a===w.player.id||c.b===w.player.id)&&contactNear(c,w));}
function pruneRoadContacts(w=s){
  if(!w.roadContacts)return;
  w.roadContacts=w.roadContacts.filter(c=>contactNear(c,w));
  if(w.dead)for(const c of w.roadContacts)c.status='passed';
  if(!w.roadContacts.length)delete w.roadContacts;
}
function releaseDepartedContacts(w=s){
  w.roadContacts=w.roadContacts.filter(c=>contactActors(c,w).every(Boolean));
  if(!w.roadContacts.length)delete w.roadContacts;
}
function releaseRoadContacts(){for(const c of playerRoadContacts())c.status='passed';}
function declineRoadContact(id){
  if(!s||blocked())return false;
  const c=playerRoadContacts().find(c=>c.a===id||c.b===id);if(!c)return false;
  c.status='passed';commit();return true;
}
function validRoadContacts(w){
  if(!Object.hasOwn(w,'roadContacts'))return true;
  const cs=w.roadContacts;
  if(!Array.isArray(cs)||!cs.length||cs.length>(w.npcs.length+1)*w.npcs.length/2)return false;
  const pairs=new Set();
  for(const c of cs){
    if(!c||Object.keys(c).length!==6||!roadBoundedInt(c.a,1,w.nextCharacterId-1)||!roadBoundedInt(c.b,c.a+1,w.nextCharacterId-1)||!roadById(c.roadId)||!roadBoundedInt(c.range,ROAD_UNIT,ROAD_CONTACT_MAX)||!roadBoundedInt(c.at,0,w.worldMinute)||!['open','passed'].includes(c.status)||pairs.has(c.a+':'+c.b)||!contactNear(c,w))return false;
    if(c.status==='open'&&(!w.playerRoad||w.playerActivity||w.dead||c.a!==w.player.id&&c.b!==w.player.id))return false;
    pairs.add(c.a+':'+c.b);
  }
  return true;
}
function roadVelocity(n){
  const a=n===s.player?s.playerActivity:n.npcActivity;
  if(a?.kind!=='travel'||n===s.player&&a.state!=='running')return 0;
  return a.road.direction*roadRates(a.road,n.stamina*ROAD_STAMINA_UNIT+a.road.staminaRemainder,...actorRoadStats(n)).speed;
}
function roadMeetingNode(list){
  let next=Infinity;
  for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
    const a=list[i],b=list[j];if(a.p.roadId!==b.p.roadId)continue;
    const d=b.p.distance-a.p.distance,v=roadVelocity(a.n)-roadVelocity(b.n),old=roadPairContact(a.n,b.n);
    if(old){if(v!==0)next=Math.min(next,Math.max(1,Math.floor((old.range+Math.sign(v)*d)/Math.abs(v))+1));continue;}
    if(d===0)next=Math.min(next,1);
    else if(d*v>0)next=Math.min(next,Math.ceil(d/v));
  }
  return next;
}
function roadQuoteTown(n){const p=actorPosition(s,n);if(p.kind==='town')return p.town;if(p.kind!=='road')return n.loc;const r=roadById(p.roadId);return p.distance*2<=r.length?r.a:r.b;}
function roadProvisionOffer(seller,buyer,side='ask'){
  for(const [g,purpose] of [[0,'food'],[1,'herb']])for(const source of personGoodSources(seller,g)){
    if(personGoodQuote(seller,buyer,g,source,purpose,side))return {g,purpose,source,side};
  }
  for(const i of gearActorView(seller).gear?.items||[]){
    if(personGearQuote(seller,buyer,i.id,side))return {gear:i.id,side};
  }
  return null;
}
function roadContactContract(a,b){
  if(!CONFIG.personQuest.enabled)return null;
  return personalQuests().find(q=>q.kind!=='cargo'&&((q.issuer===a.id&&q.carrier===b.id)||(q.issuer===b.id&&q.carrier===a.id))&&contractReady(q,contractActor(q.carrier)))??null;
}
function roadContactUrgent(n){
  if(!CONFIG.personQuest.enabled)return false;
  return personalQuests().some(q=>{
    if(q.carrier!==n.id)return false;
    const issuer=contractActor(q.issuer);if(!issuer)return false;
    const trip=issuer===s.player?playerTrip():issuer.npcActivity?.kind==='travel'?issuer.npcActivity:null;
    return s.worldMinute+roadActorEta(n,trip?.to??issuer.loc)>=q.until*MINUTES_PER_DAY-60;
  });
}
function refreshRoadEta(n){
  if(n===s.player){if(s.playerActivity?.kind==='travel')updateActiveRoadEstimate(s.playerActivity);return;}
  const a=n.npcActivity;if(a?.kind==='travel')a.endMinute=s.worldMinute+roadEstimate(a.road,n.stamina,...actorRoadStats(n)).minutes;
}
function settleRoadMeetings(before){
  const old=new Set((s.roadContacts??[]).map(c=>c.a+':'+c.b));pruneRoadContacts();
  const map=new Map(roadActors().map(x=>[x.n.id,x]));
  for(let i=0;i<before.length;i++)for(let j=i+1;j<before.length;j++){
    const a=before[i],b=before[j],x=map.get(a.n.id),y=map.get(b.n.id);
    if(!x||!y||roadCrossing(a.p,x.p,b.p,y.p)===null)continue;
    const lo=Math.min(a.n.id,b.n.id),hi=Math.max(a.n.id,b.n.id);
    if(old.has(lo+':'+hi)||roadPairContact(a.n,b.n))continue;
    const range=Math.max(ROAD_UNIT,Math.abs(x.p.distance-y.p.distance));
    if(range>ROAD_CONTACT_MAX)continue;
    const c={a:lo,b:hi,roadId:x.p.roadId,range,at:s.worldMinute,status:'open'};
    (s.roadContacts??=[]).push(c);
    if(a.n===s.player||b.n===s.player){
      const npc=a.n===s.player?b.n:a.n,mode=playerTrip()?.contactMode;
      let request=false;roadOfferProbe=true;
      try{request=!!(roadContactContract(s.player,npc)||roadProvisionOffer(s.player,npc,'bid'));}finally{roadOfferProbe=false;}
      if(s.dead||s.battle||mode==='avoid'||!request&&(mode!=='active'||roadContactUrgent(npc)))c.status='passed';
      else log(request?'journal.contact-request':'journal.contact-met',{who:npc});
    }else{
      const pairs=[[a.n,b.n],[b.n,a.n]].sort((x,y)=>x[1].id-y[1].id);
      const q=roadContactContract(a.n,b.n);
      if(q&&finishContract(q,contractActor(q.carrier))){refreshRoadEta(a.n);refreshRoadEta(b.n);}
      else for(const [seller,buyer] of pairs){
        if(roadContactUrgent(seller)||roadContactUrgent(buyer))continue;
        const offer=roadProvisionOffer(seller,buyer);
        if(offer&&(offer.gear!==undefined?settlePersonGear(seller,buyer,offer.gear,offer.side):settlePersonGood(seller,buyer,offer.g,offer.source,offer.purpose,offer.side))){refreshRoadEta(seller);refreshRoadEta(buyer);break;}
      }
      c.status='passed';
    }
  }
}
