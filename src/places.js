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
  return p.kind==='town'?{kind:'place',placeId:'town-'+p.town}:
    {kind:'road',roadId:p.roadId,distance:p.distance};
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
