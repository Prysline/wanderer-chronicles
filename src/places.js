// v0.4-C: stable place identity and physical local connections.
// Geographic containment never implies access. The existing road kernel owns
// fixed-point distance, time and fatigue for both roads and local paths.
const placeDefinitions=Object.freeze([
  ...towns.map((t,i)=>Object.freeze({id:'town-'+i,name:t.n,kind:'town',town:i,parent:null})),
  ...DATA.placeSites.map(p=>Object.freeze({...p,kind:p.parent?'region':'site'}))
]);
function placeById(id){return placeDefinitions.find(p=>p.id===id)||null;}
function placeEndpoint(e){
  if(Object.hasOwn(e,'place'))return Object.freeze({kind:'place',placeId:e.place});
  return Object.freeze({kind:'road',roadId:e.road,distance:e.at*ROAD_UNIT});
}
const localLinks=Object.freeze(DATA.placeLinks.map(l=>Object.freeze({
  id:l.id,a:placeEndpoint(l.a),b:placeEndpoint(l.b),length:l.length*ROAD_UNIT,
  footSpeed:1000,carriageSpeed:1000,staminaCost:1000,restRate:1000,carriage:false
})));
function localLinkById(id){return localLinks.find(l=>l.id===id)||null;}
function validPlacePosition(p){
  if(!p||typeof p!=='object'||Array.isArray(p))return false;
  if(p.kind==='place')return !!placeById(p.placeId)&&Object.keys(p).length===2;
  if(p.kind==='road'){
    const r=roadById(p.roadId);
    return !!r&&Object.keys(p).length===3&&roadBoundedInt(p.distance,0,r.length);
  }
  return false;
}
function samePlacePosition(a,b){
  return validPlacePosition(a)&&validPlacePosition(b)&&a.kind===b.kind&&
    (a.kind==='place'?a.placeId===b.placeId:a.roadId===b.roadId&&a.distance===b.distance);
}
function actorPlacePosition(world,actor){
  const p=actorPosition(world,actor);
  if(p.kind==='town')return {kind:'place',placeId:'town-'+p.town};
  if(p.kind==='place')return {kind:'place',placeId:p.placeId};
  if(p.kind==='path')return {kind:'path',roadId:p.roadId,distance:p.distance};
  return {kind:'road',roadId:p.roadId,distance:p.distance};
}
// Only already-known paths can become movement options. Exact road anchors
// are necessary: neither discovery nor a nearby position can move an actor.
function knownLocalConnections(position,knownIds){
  if(!validPlacePosition(position)||!Array.isArray(knownIds))return [];
  const known=new Set(knownIds);
  return localLinks.filter(l=>known.has(l.id)&&(samePlacePosition(position,l.a)||samePlacePosition(position,l.b)))
    .map(l=>({id:l.id,to:{...(samePlacePosition(position,l.a)?l.b:l.a)},length:l.length}));
}
function localDeparture(position,id,knownIds,mode='steady'){
  const l=localLinkById(id);
  if(!l||!knownLocalConnections(position,knownIds).some(c=>c.id===id)||!ROAD_MODES.includes(mode)||mode==='carriage')
    throw RangeError('未知、未抵達或不可搭乘馬車的通路');
  const forward=samePlacePosition(position,l.a);
  return {roadId:l.id,distance:forward?0:l.length,direction:forward?1:-1,mode,resting:false,staminaRemainder:0};
}
function validLocalTravel(p){return validTravelPosition(p,p&&localLinkById(p.roadId));}
function localTurn(p){
  if(!validLocalTravel(p))throw RangeError('無效通路位置');
  return {...p,direction:-p.direction};
}
function localTravelStep(p,stamina,agility=CONFIG.ability.start,endurance=CONFIG.ability.start,maxMinutes=Number.MAX_SAFE_INTEGER){
  if(!validLocalTravel(p))throw RangeError('無效通路位置');
  return roadNextSegment(p,stamina,agility,endurance,maxMinutes,localLinkById(p.roadId));
}
function localArrival(p){
  const l=p&&localLinkById(p.roadId);
  if(!validTravelPosition(p,l)||roadRemaining(p,l)!==0)return null;
  return {...(p.direction===1?l.b:l.a)};
}

function localEstimate(p,stamina,stats){return roadEstimate(p,stamina,...stats,localLinkById(p.roadId));}
function localRemaining(p){return roadRemaining(p,localLinkById(p.roadId));}
function endpointId(p){return p.kind==='place'?p.placeId:p.roadId;}
function endpointName(p){return TEXT_VARIABLES.entry.show(endpointId(p));}
function localRouteLabel(p){
  const l=localLinkById(p.roadId);return endpointName(p.direction===1?l.a:l.b)+' → '+endpointName(p.direction===1?l.b:l.a);
}
function playerLocalLabel(){
  const l=s.playerLocal;
  return l.path?textOf(s.playerActivity?.kind==='localTravel'?'place.moving':'place.stopped',{place:upperStart(localRouteLabel(l.path))}):placeName(l.placeId);
}
function localTravelAllowed(kind){
  return !s.playerLocal||banditHuntEnabled()&&kind==='hunt'&&!!banditKnownHere(s,s.player)||['wait','rest','heal','heal-salve'].includes(kind)||isCraft(kind)||kind==='explore'&&!s.playerLocal.path&&playerExplorationAvailable()||(!s.playerLocal.path&&isGatherKind(kind)&&knownGatherTargets(s,s.player,kind).length>0);
}
function validPlayerLocal(w){
  const l=w.playerLocal,a=w.playerActivity;
  if(!Object.hasOwn(w,'playerLocal'))return a?.kind!=='localTravel';
  if(!l||typeof l!=='object'||Array.isArray(l)||Object.keys(l).some(k=>!['placeId','path','returnRoad'].includes(k))||
    w.playerRoad||a?.kind==='travel'||w.battle&&!(banditHuntEnabled(w)&&w.battle.hunt&&l.placeId))return false;
  if(Object.hasOwn(l,'path')===Object.hasOwn(l,'placeId'))return false;
  if(l.path){
    if(!validLocalTravel(l.path)||!w.player.placeKnowledge.routes.includes(l.path.roadId)||
      w.player.stamina===6000&&l.path.staminaRemainder!==0||localRemaining(l.path)===0)return false;
  }else if(placeById(l.placeId)?.kind==='town'||!placeById(l.placeId)||!w.player.placeKnowledge.places[l.placeId]?.visited)return false;
  if(Object.hasOwn(l,'returnRoad')){
    const t=l.returnRoad,r=t?.road;
    if(!validPlayerTripFields(t)||t.loc!==w.player.loc||t.carriage||r.mode==='carriage'||
      !localLinks.some(x=>[x.a,x.b].some(p=>p.kind==='road'&&p.roadId===r.roadId&&p.distance===r.distance)))return false;
    if(!t.production||Object.keys(t.production).length!==2||!['food','herb'].every(k=>roadBoundedInt(t.production[k],0,lifeConfig.duration[k]*100-1)))return false;
  }
  if(a?.kind==='localTravel')return !!l.path&&a.localLinkId===l.path.roadId&&a.stop?.mode==='time'&&
    w.worldMinute-a.startMinute+localEstimate(l.path,w.player.stamina,actorRoadStatsForSave(w,w.player)).minutes===a.duration;
  return !a||['wait','rest'].includes(a.kind)||isCraft(a.kind)||!l.path&&(a.kind==='explore'||banditHuntEnabled(w)&&a.kind==='hunt'||isGatherKind(a.kind)&&validGatherTarget(w,w.player,a));
}
function clearLocationProduction(){clearProduction(s.player.lifeProgress);}
function beginLocalMovement(){
  const p=s.playerLocal?.path;
  if(!p||localRemaining(p)===0||blocked())return false;
  const duration=localEstimate(p,s.player.stamina,actorRoadStats(s.player)).minutes;
  if(!Number.isSafeInteger(s.worldMinute+duration)||duration<1)return false;
  delete s.activityResult;
  s.playerActivity={kind:'localTravel',state:'running',startMinute:s.worldMinute,duration,stop:{mode:'time'},loc:s.player.loc,
    localLinkId:p.roadId,cost:0,food:0,herb:0,...noMaterialWork(),wage:0,produced:0,foodUsed:0,healed:0,staminaChange:0};
  commit();return true;
}
function startLocalJourney(id){
  if(!s||blocked()||!CONFIG.minuteLife.enabled||s.playerLocal?.path)return false;
  const position=actorPlacePosition(s,s.player),known=s.player.placeKnowledge.routes;
  if(!knownLocalConnections(position,known).some(c=>c.id===id))return false;
  const previous=s.playerRoad,returnRoad=s.playerLocal?.returnRoad;
  if(previous?.carriage&&!askConfirm(textOf('ui.confirm.carriage-leave')))return false;
  const path=localDeparture(position,id,known);
  if(garrisonEnabled()&&!leaveGarrisonForTravel())return false;
  if(previous){
    if(previous.carriage)disembarkRoadTrip(previous);
    path.staminaRemainder=previous.road.staminaRemainder;
    releaseRoadContacts();
  }
  s.playerLocal={path,...(previous?{returnRoad:previous}:returnRoad?{returnRoad}:{})};
  delete s.playerRoad;clearLocationProduction();return beginLocalMovement();
}
function continueLocalJourney(){if(beginLocalMovement())playLifeActivity();}
function turnLocalJourney(){
  if(!s?.playerLocal?.path||blocked())return false;
  const p=s.playerLocal.path;if(localRemaining(localTurn(p))===0)return false;
  s.playerLocal.path=localTurn(p);commit();return true;
}
function enterLocalJourney(id){if(startLocalJourney(id))playLifeActivity();}
function settleLocalArrival(){
  const l=s.playerLocal,p=l.path,arrival=localArrival(p);
  if(!arrival)throw Error('尚未實際抵達通路端點');
  if(arrival.kind==='place'){
    const place=placeById(arrival.placeId);observePlace(s,s.player,place.id);
    if(place.kind==='town'){s.player.loc=place.town;delete s.playerLocal;clearLocationProduction();reconcileLifeProgress();noticeOrders();}
    else s.playerLocal={placeId:place.id,...(l.returnRoad?{returnRoad:l.returnRoad}:{})};
  }else{
    const previous=l.returnRoad,r=roadById(arrival.roadId);
    let t;
    if(previous&&previous.road.roadId===arrival.roadId&&previous.road.distance===arrival.distance){
      t=previous;t.road={...t.road,staminaRemainder:p.staminaRemainder};
    }else{
      const from=arrival.distance*2<=r.length?r.a:r.b,to=from===r.a?r.b:r.a;
      t={loc:from,to,road:{...roadDeparture(from,to),distance:arrival.distance,staminaRemainder:p.staminaRemainder},
        cost:0,contactMode:'passive',risk:newRoadRisk(),production:{food:0,herb:0}};
    }
    s.player.loc=t.loc;s.playerRoad=t;delete s.playerLocal;clearLocationProduction();reconcileLifeProgress();
  }
  log('journal.arrived',{place:endpointId(arrival)});
}
function knownRoadEntrances(t){
  return localLinks.flatMap(l=>{
    if(!s.player.placeKnowledge.routes.includes(l.id))return [];
    const p=[l.a,l.b].find(x=>x.kind==='road'&&x.roadId===t.road.roadId);
    return p?[{id:l.id,distance:p.distance,to:p===l.a?l.b:l.a}]:[];
  });
}
// From a town, every known entrance on an adjoining road can be chosen like the town at its far end.
function townRoadEntrances(){
  if(!minuteNpcEnabled()||!s.player.placeKnowledge)return [];
  return adj(s.player.loc).flatMap(i=>knownRoadEntrances({road:roadDeparture(s.player.loc,i)}).map(e=>({...e,town:i})));
}
// The part of a trip that is still ahead: up to the chosen entrance, or else the whole road.
function roadLeg(t){
  const r=roadById(t.road.roadId),l=t.entryTarget&&localLinkById(t.entryTarget);
  if(!l)return {road:t.road,route:r};
  const at=[l.a,l.b].find(x=>x.kind==='road').distance;
  return t.road.direction===1?{road:t.road,route:{...r,length:at}}:{road:{...t.road,distance:t.road.distance-at},route:{...r,length:r.length-at}};
}
function roadLegMinutes(t){const l=roadLeg(t);return roadEstimate(l.road,s.player.stamina,...actorRoadStats(s.player),l.route).minutes;}
function entranceName(id){const l=localLinkById(id);return textOf('place.entrance',{place:endpointId(l.a.kind==='road'?l.b:l.a)});}
function approachRoadEntrance(id){
  if(!s?.playerRoad||blocked())return false;
  const t=s.playerRoad,target=knownRoadEntrances(t).find(e=>e.id===id);
  if(!target||target.distance===t.road.distance)return false;
  if(Math.sign(target.distance-t.road.distance)!==t.road.direction&&!turnRoadTrip())return false;
  return startRoadContinuation(id);
}
function roadEntranceNode(a){
  if(!a.entryTarget)return Infinity;
  const t=knownRoadEntrances(a).find(e=>e.id===a.entryTarget);
  const speed=roadRates(a.road,s.player.stamina*ROAD_STAMINA_UNIT+a.road.staminaRemainder,...actorRoadStats(s.player)).speed;
  return t&&speed?Math.max(1,Math.ceil(Math.abs(t.distance-a.road.distance)/speed)):Infinity;
}
function validRoadEntranceTarget(w,a){
  if(!Object.hasOwn(a,'entryTarget'))return true;
  const l=localLinkById(a.entryTarget),p=l&&[l.a,l.b].find(x=>x.kind==='road'&&x.roadId===a.road.roadId);
  return !!p&&w.player.placeKnowledge.routes.includes(l.id)&&(p.distance-a.road.distance)*a.road.direction>0;
}

// NPC expeditions follow personal route knowledge. Roadside excursions
// preserve the original road position, direction and purpose.
function npcKnownPlaceRoute(n,from,to){
  const queue=[{id:from,links:[],length:0}],seen=new Set([from]);
  while(queue.length){
    queue.sort((a,b)=>a.length-b.length||a.id.localeCompare(b.id));
    const current=queue.shift();
    if(current.id===to)return current;
    for(const l of knownLocalConnections({kind:'place',placeId:current.id},n.placeKnowledge.routes)){
      if(l.to.kind!=='place'||seen.has(l.to.placeId))continue;
      if(placeById(l.to.placeId).kind==='town'&&l.to.placeId!==to)continue;
      seen.add(l.to.placeId);queue.push({id:l.to.placeId,links:[...current.links,l.id],length:current.length+l.length});
    }
  }
  return null;
}
function npcLocalRouteEstimate(n,from,links,stamina=n.stamina){
  let minutes=0,at=from;
  for(const id of links){
    const path=localDeparture({kind:'place',placeId:at},id,n.placeKnowledge.routes);
    const x=localEstimate(path,stamina,actorRoadStats(n));minutes+=x.minutes;stamina=x.stamina;
    const l=localLinkById(id);at=(path.direction===1?l.b:l.a).placeId;
  }
  return {minutes,stamina,at};
}
function npcLocalHome(n){const r=n.npcLocal?.returnRoad;return r?npcRoadDetourEndpoint(r.linkId).site.placeId:'town-'+n.loc;}
function npcRoadDetourEndpoint(id){
  const l=localLinkById(id),ends=l&&[l.a,l.b],anchor=ends?.find(p=>p.kind==='road'),site=ends?.find(p=>p.kind==='place');
  return anchor&&site?{anchor,site}:null;
}
function npcRoadDetourEligible(n,a){
  if(!explorationEnabled()||a?.kind!=='travel'||a.road.mode==='carriage'||n.npcLocal||n.personTradeRoute||contractActorHeld(n.id)||
    personalQuests().some(q=>q.issuer===n.id||q.carrier===n.id))return false;
  if(securityEnabled()&&securityJob(s,n)?.type==='patrol')return false;
  if(a.goal===NPC_SUPPLY_GOAL)return !a.supplyChecked&&personalFood(n)<lifeConfig.npcBuyBelow;
  if(banditSearchEnabled()&&a.goal===BANDIT_SEARCH_GOAL)return banditSearchReady(n);
  const c=CONFIG.placeExploration,perception=CONFIG.ability.enabled?abilitiesFor(n).attrs[4]:CONFIG.ability.start;
  return n.bold+(perception-CONFIG.ability.start)/10>=c.npcCuriosityScore&&personalFood(n)>=c.npcCuriosityFood&&n.stamina>=c.npcCuriosityStamina;
}
function npcRoadDetourLinks(n,a){
  const curious=npcRoadDetourEligible(n,a);
  return localLinks.flatMap(l=>{
    const e=npcRoadDetourEndpoint(l.id),material=e&&e.anchor.roadId===a.road.roadId?npcMaterialDetour(n,a,l,e):null;
    if(material)return [{id:l.id,...e,material}];
    if(!curious||!e||e.anchor.roadId!==a.road.roadId||
      !(n.placeKnowledge.routes.includes(l.id)||explorationVisible(l)))return [];
    const visited=n.placeKnowledge.places[e.site.placeId]?.visited;
    if(banditSearchEnabled()&&a.goal===BANDIT_SEARCH_GOAL){if(!searchDue(n,l.id))return [];return [{id:l.id,...e}];}
    if(visited&&!(banditHuntEnabled()&&n.role==='mercenary'&&n.banditSeen?.[e.site.placeId]?.id)&&(a.goal!==NPC_SUPPLY_GOAL||!npcObservedOpportunity(n,e.site.placeId,'food')))return [];
    return [{id:l.id,...e}];
  });
}
function npcRoadEntranceNode(n,a){
  const p=a.road,speed=roadRates(p,n.stamina*ROAD_STAMINA_UNIT+p.staminaRemainder,...actorRoadStats(n)).speed;
  if(!speed)return Infinity;
  return Math.min(Infinity,...npcRoadDetourLinks(n,a).map(e=>(e.anchor.distance-p.distance)*p.direction).filter(d=>d>0).map(d=>Math.max(1,Math.ceil(d/speed))));
}
function npcReachedRoadEntrance(n,a,next){
  const p=a.road;
  return npcRoadDetourLinks(n,a).filter(e=>(e.anchor.distance-p.distance)*p.direction>0&&
    (next.distance-e.anchor.distance)*p.direction>=0).sort((x,y)=>Math.abs(x.anchor.distance-p.distance)-Math.abs(y.anchor.distance-p.distance))[0]??null;
}
function npcDetourReturnEstimate(n,stamina){
  const r=n.npcLocal?.returnRoad;if(!r)return {minutes:0,stamina};
  const e=npcRoadDetourEndpoint(r.linkId),p=localDeparture(e.site,r.linkId,n.placeKnowledge.routes);
  const x=localEstimate(p,stamina,actorRoadStats(n)),road=roadEstimate({...r.road,staminaRemainder:0},x.stamina,...actorRoadStats(n));
  return {minutes:x.minutes+road.minutes,stamina:road.stamina};
}
function startNpcRoadDetour(n){
  const a=n.npcActivity;if(a?.kind!=='travel'||playerRoadContacts().some(c=>c.a===n.id||c.b===n.id))return false;
  const position=actorPlacePosition(s,n);
  const e=npcRoadDetourLinks(n,a).find(x=>n.placeKnowledge.routes.includes(x.id)&&samePlacePosition(position,x.anchor));
  if(!e)return false;
  const path=localDeparture(position,e.id,n.placeKnowledge.routes),out=localEstimate(path,n.stamina,actorRoadStats(n));
  const survival=a.goal===NPC_SUPPLY_GOAL,purpose=survival?'food':e.material??'explore';
  const work=e.material?materialTripMinutes(purpose):lifeConfig.duration[purpose],stamina=Math.max(0,out.stamina+lifeConfig.staminaRate[purpose]*work);
  const back=localEstimate(localDeparture(e.site,e.id,n.placeKnowledge.routes),stamina,actorRoadStats(n));
  const onward=roadEstimate({...a.road,staminaRemainder:0},back.stamina,...actorRoadStats(n));
  const minutes=out.minutes+work+back.minutes+onward.minutes;
  if(!survival&&roadMeals(n.satiety,minutes)>personalFood(n)-1||isVisitor(n)&&s.worldMinute+minutes>=n.visitorUntil*MINUTES_PER_DAY)return false;
  const returnRoad={loc:n.loc,to:a.to,road:{...a.road},goal:a.goal,linkId:e.id};
  const searching=banditSearchEnabled()&&a.goal===BANDIT_SEARCH_GOAL;
  const oldGoal=n.npcGoal;n.npcGoal=searching?BANDIT_SEARCH_GOAL:survival?'wild-provision':e.material?MATERIAL_ACTIONS[purpose]:'explore';
  if(startNpcLocalTravel(n,e.id,{home:n.loc,purpose,returning:false,visited:[],surveyed:[],returnRoad,...(searching?{banditSearch:true}:{})},a)){
    if(searching)markBanditSearch(n,e.id);
    log(survival?'journal.detour-food':e.material==='wood'?'journal.detour-wood':'journal.detour-explore',{who:n});return true;
  }
  n.npcGoal=oldGoal;return false;
}
function npcLocalBudget(n,from,route,home,purpose){
  const out=npcLocalRouteEstimate(n,from,route.links);
  const back=npcKnownPlaceRoute(n,out.at,home);
  if(!back)return false;
  const work=purpose==='explore'?lifeConfig.duration.explore:isMaterialWork(purpose)?materialTripMinutes(purpose):lifeConfig.duration[purpose]*2;
  const stamina=Math.max(0,out.stamina-(lifeConfig.staminaRate[purpose]===undefined?4:-lifeConfig.staminaRate[purpose])*work);
  const ret=npcLocalRouteEstimate(n,out.at,back.links,stamina);
  const minutes=out.minutes+work+ret.minutes+npcDetourReturnEstimate(n,ret.stamina).minutes;
  const survival=purpose==='food'&&personalFood(n)<lifeConfig.npcBuyBelow;
  return (survival||roadMeals(n.satiety,minutes)<=personalFood(n))&&(!isVisitor(n)||s.worldMinute+minutes<n.visitorUntil*MINUTES_PER_DAY);
}
function npcObservedOpportunity(n,id,kind){
  return Object.entries(n.placeKnowledge.resources).some(([rid,r])=>{
    const d=resourceById(rid);
    return d.scope===id&&d.kind===kind&&(r.condition!=='depleted'||d.recovery>0&&r.observedAt!==null&&worldDayAt(r.observedAt)<s.day);
  });
}
function npcLocalCandidates(n,from,purpose,visited=[]){
  const home=npcLocalHome(n);
  return Object.entries(n.placeKnowledge.places).filter(([id,p])=>id!==from&&placeById(id).kind!=='town'&&p.located&&!visited.includes(id)&&
    (purpose==='explore'?(!p.visited||banditSearchEnabled()&&n.npcLocal?.banditSearch):!p.visited||npcObservedOpportunity(n,id,purpose)))
    .map(([id,p])=>({id,known:purpose!=='explore'&&npcObservedOpportunity(n,id,purpose),route:npcKnownPlaceRoute(n,from,id)}))
    .filter(x=>x.route?.links.length&&npcLocalBudget(n,from,x.route,home,purpose))
    .sort((a,b)=>Number(b.known)-Number(a.known)||a.route.length-b.route.length||a.id.localeCompare(b.id));
}
function validNpcLocal(w,n){
  if(!Object.hasOwn(n,'npcLocal'))return n.npcActivity?.kind!=='localTravel';
  const l=n.npcLocal,a=n.npcActivity,active=w.npcs.includes(n);
  if(!l||typeof l!=='object'||Array.isArray(l)||Object.keys(l).length!==(Object.hasOwn(l,'returnRoad')?7:6)+(Object.hasOwn(l,'banditDestination')?1:0)+(Object.hasOwn(l,'banditSearch')?1:0)||
    Object.hasOwn(l,'banditDestination')&&(!banditHuntEnabled(w)||l.purpose!=='explore'||!BANDIT_SITES.some(x=>x.placeId===l.banditDestination)||!n.banditSeen?.[l.banditDestination])||
    l.home!==n.loc||!isGatherKind(l.purpose)&&l.purpose!=='explore'||typeof l.returning!=='boolean'||
    !Array.isArray(l.visited)||!Array.isArray(l.surveyed)||new Set(l.visited).size!==l.visited.length||new Set(l.surveyed).size!==l.surveyed.length||
    !l.visited.every(id=>placeById(id)?.kind!=='town'&&!!n.placeKnowledge.places[id]?.visited)||
    !l.surveyed.every(id=>l.visited.includes(id))||Object.hasOwn(l,'path')===Object.hasOwn(l,'placeId'))return false;
  const r=l.returnRoad,e=r&&npcRoadDetourEndpoint(r.linkId);
  if(Object.hasOwn(l,'returnRoad')&&(!r||Object.keys(r).length!==5||r.loc!==n.loc||!hasText('goal',r.goal)||
    !adj(r.loc).includes(r.to)||!validTripRoad(r.road,r.loc,r.to,0)||r.road.mode==='carriage'||!e||
    !samePlacePosition(e.anchor,{kind:'road',roadId:r.road.roadId,distance:r.road.distance})||!n.placeKnowledge.routes.includes(r.linkId)))return false;
  const home=r?e.site.placeId:'town-'+l.home;
  if(l.path){
    const p=l.path,link=localLinkById(p.roadId);
    if(!validLocalTravel(p)||localRemaining(p)===0||n.stamina===6000&&p.staminaRemainder!==0||
      !n.placeKnowledge.routes.includes(p.roadId))return false;
    const end=p.direction===1?link.b:link.a;
    if(link.a.kind==='road'||link.b.kind==='road'){
      if(!r||r.linkId!==p.roadId||l.returning!==(end.kind==='road'))return false;
    }else if(!npcKnownPlaceRoute(n,end.placeId,home))return false;
    return !active?!a:a?.kind==='localTravel'&&a.endMinute===w.worldMinute+localEstimate(p,n.stamina,actorRoadStatsForSave(w,n)).minutes;
  }
  if(!l.visited.includes(l.placeId)||!npcKnownPlaceRoute(n,l.placeId,home))return false;
  return !active?!a:!!a&&((isGatherKind(a.kind)||['explore','wait','rest'].includes(a.kind))||banditHuntEnabled(w)&&a.kind==='hunt');
}
function resetNpcLocationProduction(n){
  const q=n.npcProgress;q.loc=n.loc;clearProduction(q);
}
function startNpcLocalTravel(n,id,expedition=null,roadTrip=null){
  if(n.npcActivity&&n.npcActivity!==roadTrip||!explorationEnabled()||n.npcLocal?.path)return false;
  const position=actorPlacePosition(s,n),l=localLinkById(id),previous=n.npcLocal??expedition;
  if(!previous||!l||!knownLocalConnections(position,n.placeKnowledge.routes).some(x=>x.id===id))return false;
  if(l.a.kind==='road'||l.b.kind==='road'){
    if(previous.returnRoad?.linkId!==id||position.kind==='road'&&(!roadTrip||roadTrip.road.mode==='carriage')||
      position.kind==='place'&&!previous.returning)return false;
  }
  const path=localDeparture(position,id,n.placeKnowledge.routes);
  if(roadTrip)path.staminaRemainder=roadTrip.road.staminaRemainder;
  const duration=localEstimate(path,n.stamina,actorRoadStats(n)).minutes;
  if(!Number.isSafeInteger(s.worldMinute+duration)||duration<1)return false;
  const {placeId,...state}=previous;
  n.npcLocal={...state,path};resetNpcLocationProduction(n);
  n.npcActivity={kind:'localTravel',goal:n.npcGoal,loc:n.loc,startMinute:s.worldMinute,endMinute:s.worldMinute+duration};
  n.action={id:'local-travel'};
  return true;
}
function startNpcExpedition(n,purpose){
  if(!explorationEnabled()||n.npcActivity||n.npcLocal||n.personTradeRoute||contractActorHeld(n.id)||
    personalQuests().some(q=>q.issuer===n.id||q.carrier===n.id)||n.stamina<lifeConfig.npcRestBelow)return false;
  const c=CONFIG.placeExploration;
  if(purpose==='explore'){
    const perception=CONFIG.ability.enabled?abilitiesFor(n).attrs[4]:CONFIG.ability.start;
    if(n.bold+(perception-CONFIG.ability.start)/10<c.npcCuriosityScore||personalFood(n)<c.npcCuriosityFood||n.stamina<c.npcCuriosityStamina)return false;
  }
  const candidate=npcLocalCandidates(n,'town-'+n.loc,purpose)[0];
  if(!candidate)return false;
  const goal=purpose==='food'?'wild-provision':purpose==='herb'?'seek-herb':isMaterialWork(purpose)?MATERIAL_ACTIONS[purpose]:'explore';
  const oldGoal=n.npcGoal;n.npcGoal=goal;
  if(startNpcLocalTravel(n,candidate.route.links[0],{home:n.loc,purpose,returning:false,visited:[],surveyed:[]})){
    log('journal.went-wild',{who:n});return true;
  }
  n.npcGoal=oldGoal;return false;
}
function settleNpcLocalArrival(n){
  const l=n.npcLocal,p=l.path,arrival=localArrival(p);
  if(!arrival)throw Error('NPC 通路尚未抵達合法場所');
  if(arrival.kind==='road'){
    const r=l.returnRoad,e=r&&npcRoadDetourEndpoint(r.linkId);
    if(!r||!l.returning||!samePlacePosition(arrival,e.anchor))throw Error('NPC 道路返回位置不一致');
    const road={...r.road,staminaRemainder:p.staminaRemainder};
    delete n.npcLocal;resetNpcLocationProduction(n);n.npcGoal=r.goal;
    n.npcActivity={kind:'travel',goal:r.goal,loc:r.loc,to:r.to,road,startMinute:s.worldMinute,endMinute:s.worldMinute+roadEstimate(road,n.stamina,...actorRoadStats(n)).minutes,...(r.goal===NPC_SUPPLY_GOAL?{supplyChecked:true}:{})};
    n.action={id:'travel-resume'};log('journal.back-on-road',{who:n});return;
  }
  const place=placeById(arrival.placeId);observePlace(s,n,place.id);resetNpcLocationProduction(n);
  if(place.kind==='town'){
    n.loc=place.town;delete n.npcLocal;delete n.banditRoadRisk;n.npcProgress.loc=n.loc;n.action={id:'return-town'};log('journal.back-in-town',{who:n,town:place.id});
  }else{
    const {path,...state}=l;n.npcLocal={...state,placeId:place.id,visited:[...new Set([...state.visited,place.id])]};
    n.action={id:'arrive-site'};
  }
}
function npcGatherLocal(n,kind,goal){
  const targets=knownGatherTargets(s,n,kind);
  for(const d of targets){
    observeKnownResource(s,n,d.id);
    if(startNpcActivity(n,kind,goal,null,d.id))return true;
  }
  return false;
}
function npcBanditHuntAffordable(n,id,home){
  const route=npcKnownPlaceRoute(n,id,home);if(!route)return false;
  const stamina=Math.max(0,n.stamina+lifeConfig.staminaRate.hunt*lifeConfig.huntMinutes),back=npcLocalRouteEstimate(n,id,route.links,stamina);
  const minutes=lifeConfig.huntMinutes+back.minutes+npcDetourReturnEstimate(n,back.stamina).minutes;
  return roadMeals(n.satiety,minutes)<=personalFood(n)&&(!isVisitor(n)||s.worldMinute+minutes<n.visitorUntil*MINUTES_PER_DAY);
}
function chooseNpcLocalAction(n){
  const l=n.npcLocal,id=l.placeId,home=npcLocalHome(n);
  if(!id)throw Error('NPC 野外移動缺少活動');
  const returning=()=>{
    l.returning=true;
    if(l.returnRoad&&id===home&&startNpcLocalTravel(n,l.returnRoad.linkId))return true;
    const route=npcKnownPlaceRoute(n,id,home);
    if(route?.links.length&&startNpcLocalTravel(n,route.links[0]))return true;
    return startNpcActivity(n,'wait',n.npcGoal,60);
  };
  if(n.stamina<lifeConfig.npcRestBelow){startNpcActivity(n,'rest',n.npcGoal,Math.ceil((lifeConfig.npcRestTarget-n.stamina)/lifeConfig.staminaRate.rest));return;}
  // Seek actual local surplus before spending time gathering or returning.
  if(personalFood(n)<lifeConfig.npcBuyBelow){
    while(personalFood(n)<lifeConfig.npcReserve&&npcBuyPersonalGood(n,0,'food',price(n.loc,0))){}
    npcMeal(n);
  }
  if(personalFood(n)<lifeConfig.npcBuyBelow){
    if(npcGatherLocal(n,'food',n.npcGoal))return;
    if(l.purpose==='food'&&!l.returning){
      const candidate=npcLocalCandidates(n,id,'food',l.visited)[0];
      if(candidate&&startNpcLocalTravel(n,candidate.route.links[0]))return;
    }
    return returning();
  }
  if(l.returning||l.purpose==='food'&&personalFood(n)>=lifeConfig.npcReserve||l.purpose==='herb'&&n.cargo[1]>0||isMaterialWork(l.purpose)&&n.cargo[goodIds.indexOf(l.purpose)]>=CONFIG.materialWork.tripUnits||
    isVisitor(n)&&s.worldMinute+360>=n.visitorUntil*MINUTES_PER_DAY)return returning();
  if(banditHuntEnabled()&&l.banditDestination&&id!==l.banditDestination){const route=npcKnownPlaceRoute(n,id,l.banditDestination);if(route?.links.length&&startNpcLocalTravel(n,route.links[0]))return;return returning();}
  if(banditSearchEnabled()&&l.banditSearch&&!l.surveyed.includes(id)){if(startNpcActivity(n,'explore',BANDIT_SEARCH_GOAL,lifeConfig.duration.explore))return;}
  if(banditHuntEnabled()&&n.role==='mercenary'&&banditKnownHere(s,n)&&townOperatingBudget(n.loc).defense>=CONFIG.npc.mercIncome){if(!banditSearchEnabled()||npcBanditHuntAffordable(n,id,home)){prepareNpcGear(n,'attack');prepareNpcGear(n,'defend');if(startNpcActivity(n,'hunt','clear-site',lifeConfig.huntMinutes))return;}}
  if(banditHuntEnabled()&&l.banditDestination&&id===l.banditDestination)return returning();
  if(l.purpose!=='explore'&&npcGatherLocal(n,l.purpose,n.npcGoal))return;
  // Someone out for wood or iron goes to the place they know and comes straight back.
  if(isMaterialWork(l.purpose)){
    const next=npcMaterialSite(id)?null:npcLocalCandidates(n,id,l.purpose,l.visited).find(x=>x.known);
    if(next&&startNpcLocalTravel(n,next.route.links[0]))return;
    return returning();
  }
  if(!l.surveyed.includes(id)){
    if(startNpcActivity(n,'explore',n.npcGoal,lifeConfig.duration.explore))return;
  }
  const candidate=npcLocalCandidates(n,id,l.purpose,l.visited)[0];
  if(candidate&&startNpcLocalTravel(n,candidate.route.links[0]))return;
  return returning();
}
