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
function endpointName(p){
  if(p.kind==='place')return placeById(p.placeId).name;
  const r=roadById(p.roadId);return towns[r.a].n+'—'+towns[r.b].n+' 道路入口';
}
function localRouteLabel(p){
  const l=localLinkById(p.roadId);return endpointName(p.direction===1?l.a:l.b)+' → '+endpointName(p.direction===1?l.b:l.a);
}
function playerLocalLabel(){
  const l=s.playerLocal;
  return l.path?localRouteLabel(l.path)+(s.playerActivity?.kind==='localTravel'?'（途中）':'（停留）'):placeById(l.placeId).name;
}
function localTravelAllowed(kind){
  return !s.playerLocal||['wait','rest','heal'].includes(kind)||kind==='explore'&&!s.playerLocal.path&&playerExplorationAvailable()||(!s.playerLocal.path&&isGatherKind(kind)&&knownGatherTargets(s,s.player,kind).length>0);
}
function validPlayerLocal(w){
  const l=w.playerLocal,a=w.playerActivity;
  if(!Object.hasOwn(w,'playerLocal'))return a?.kind!=='localTravel';
  if(!l||typeof l!=='object'||Array.isArray(l)||Object.keys(l).some(k=>!['placeId','path','returnRoad'].includes(k))||
    w.playerRoad||a?.kind==='travel'||w.battle)return false;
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
  return !a||['wait','rest'].includes(a.kind)||!l.path&&(a.kind==='explore'||isGatherKind(a.kind)&&validGatherTarget(w,w.player,a));
}
function clearLocationProduction(){const q=s.player.lifeProgress;q.food=q.herb=q.work=0;delete q.foodTarget;delete q.herbTarget;}
function beginLocalMovement(){
  const p=s.playerLocal?.path;
  if(!p||localRemaining(p)===0||blocked())return false;
  const duration=localEstimate(p,s.player.stamina,actorRoadStats(s.player)).minutes;
  if(!Number.isSafeInteger(s.worldMinute+duration)||duration<1)return false;
  delete s.activityResult;
  s.playerActivity={kind:'localTravel',state:'running',startMinute:s.worldMinute,duration,stop:{mode:'time'},loc:s.player.loc,
    localLinkId:p.roadId,cost:0,food:0,herb:0,wage:0,produced:0,foodUsed:0,healed:0,staminaChange:0};
  commit();return true;
}
function startLocalJourney(id){
  if(!s||blocked()||!CONFIG.minuteLife.enabled||s.playerLocal?.path)return false;
  const position=actorPlacePosition(s,s.player),known=s.player.placeKnowledge.routes;
  if(!knownLocalConnections(position,known).some(c=>c.id===id))return false;
  const previous=s.playerRoad,returnRoad=s.playerLocal?.returnRoad;
  if(previous?.carriage&&!confirm('進入此通路須提前下車，已付車資不退。確定？'))return false;
  const path=localDeparture(position,id,known);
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
    if(place.kind==='town'){s.player.loc=place.town;delete s.playerLocal;clearLocationProduction();reconcileLifeProgress();}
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
  log('抵達'+endpointName(arrival)+'。');
}
function knownRoadEntrances(t){
  return localLinks.flatMap(l=>{
    if(!s.player.placeKnowledge.routes.includes(l.id))return [];
    const p=[l.a,l.b].find(x=>x.kind==='road'&&x.roadId===t.road.roadId);
    return p?[{id:l.id,distance:p.distance,to:p===l.a?l.b:l.a}]:[];
  });
}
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
