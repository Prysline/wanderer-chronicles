// v0.4-C shared finite stocks and individual knowledge, independent of the UI.
// Definitions stay in DATA/CONFIG; actual stocks and actor observations are saved.
// A generated special point is absent until first discovery.
const resourceDefinitions=(()=>{
  const c=CONFIG.placeExploration,defs=[];
  const add=(scope,kind,values)=>defs.push(Object.freeze({id:scope+':'+kind,scope,kind,capacity:values[0],recovery:values[1],type:'ordinary'}));
  DATA.townGather.forEach((ks,i)=>ks.forEach(k=>add('town-'+i,k,{food:c.townFood,herb:c.townHerb,wood:c.townWood}[k])));
  for(const r of roadProfiles)for(const k of DATA.roadGather[r.id]??[])add(r.id,k,c.road);
  for(const [id,ks] of Object.entries(DATA.siteGather))for(const k of ks)add(id,k,{food:c.wildFood,herb:c.wildHerb,wood:c.wildWood,iron:c.mineIron}[k]);
  for(const d of DATA.finiteCaches)defs.push(Object.freeze({id:d.id,scope:d.placeId,kind:d.kind,capacity:d.capacity,recovery:0,type:'cache'}));
  defs.push(Object.freeze({id:'point-woodland-herb',scope:'woodland',kind:'herb',capacity:c.specialHerb[0],recovery:c.specialHerb[1],type:'special',generated:true}));
  return Object.freeze(defs);
})();
function resourceById(id){return resourceDefinitions.find(d=>d.id===id)||null;}
function positionScope(position){
  if(!validPlacePosition(position))return null;
  return position.kind==='place'?position.placeId:position.roadId;
}
function initialResourceState(day){
  return {stocks:Object.fromEntries(resourceDefinitions.filter(d=>!d.generated).map(d=>[d.id,d.capacity])),recoveredThrough:day};
}
function resourceExists(world,id){return !!resourceById(id)&&!!world.placeState&&Object.hasOwn(world.placeState.stocks,id);}
function resourceStock(world,id){return resourceExists(world,id)?world.placeState.stocks[id]:0;}
function resourceCondition(world,id){
  if(!resourceExists(world,id))return null;
  const d=resourceById(id),qty=resourceStock(world,id);
  return qty===0?'depleted':qty*2<d.capacity?'scarce':'available';
}
function resourceEfficiency(world,id,base=100){
  if(!resourceExists(world,id))return 0;
  const d=resourceById(id),stock=resourceStock(world,id);
  return Math.floor(base*Math.min(d.capacity,2*stock)/d.capacity);
}
function takeResourceStock(world,id,requested){
  if(!Number.isSafeInteger(requested)||requested<0||!resourceExists(world,id))return 0;
  const qty=Math.min(resourceStock(world,id),requested);
  world.placeState.stocks[id]-=qty;
  return qty;
}
function generateResourcePoint(world,id){
  const d=resourceById(id);
  if(!d?.generated||!world.placeState||resourceExists(world,id))return false;
  world.placeState.stocks[id]=d.capacity;
  return true;
}
function recoverResourceStocks(world){
  const state=world.placeState;
  if(!state||state.recoveredThrough>=world.day)return;
  const days=world.day-state.recoveredThrough;
  for(const [id,qty] of Object.entries(state.stocks)){
    const d=resourceById(id);
    if(d.recovery)state.stocks[id]=Math.min(d.capacity,qty+Math.min(days,d.capacity)*d.recovery);
  }
  state.recoveredThrough=world.day;
}
function initialPlaceKnowledge(world,loc){
  const id='town-'+loc;
  const k={places:Object.fromEntries(placeDefinitions.filter(p=>p.kind==='town').map(p=>[p.id,{located:true,visited:p.id===id,observedAt:p.id===id?world.worldMinute:null}])),
    routes:roadProfiles.map(r=>r.id),resources:{},remainders:{active:{},passive:{},travel:{}}};
  for(const d of resourceDefinitions)if(d.type==='ordinary'&&d.scope===id&&resourceExists(world,d.id))
    k.resources[d.id]={observedAt:world.worldMinute,condition:resourceCondition(world,d.id)};
  // Initial residence can observe its own obvious outgoing connection without a roll.
  if(explorationEnabled())for(const l of localLinks)if(explorationVisible(l)&&[l.a,l.b].some(e=>e.kind==='place'&&e.placeId===id)){
    k.routes.push(l.id);for(const e of [l.a,l.b])if(e.kind==='place'&&!k.places[e.placeId])k.places[e.placeId]={located:true,visited:false,observedAt:null};
  }
  return k;
}
function initializePlaceState(world){
  world.placeState=initialResourceState(world.day);
  for(const actor of [world.player,...world.npcs,...(world.dormantVisitors??[])])
    actor.placeKnowledge=initialPlaceKnowledge(world,actor.loc);
  return world;
}
function observePlace(world,actor,id){
  if(!placeById(id)||!actor.placeKnowledge)return false;
  actor.placeKnowledge.places[id]={located:true,visited:true,observedAt:world.worldMinute};
  for(const d of resourceDefinitions)if(d.scope===id&&d.type==='ordinary'&&resourceExists(world,d.id))
    actor.placeKnowledge.resources[d.id]={observedAt:world.worldMinute,condition:resourceCondition(world,d.id)};
  visiblePlaceLinks(world,actor,{kind:'place',placeId:id});
  return true;
}
// The player keeps ordinary resources around them in view whenever time passes.
// A special point or cache must be visited: gathered at, or confirmed by a search.
function playerObservationEnabled(){return s?.v===6&&gatherRulesEnabled()&&explorationEnabled();}
function observeSurroundings(){
  if(!playerObservationEnabled()||s.dead)return;
  const scope=positionScope(actorPlacePosition(s,s.player));
  for(const d of resourceDefinitions)if(d.scope===scope&&d.type==='ordinary'&&resourceExists(s,d.id))observeKnownResource(s,s.player,d.id);
}
// Known points here that can still change; a cache seen empty stays empty.
function knownSpecialPoints(p=s.player){
  if(!playerObservationEnabled())return [];
  const scope=positionScope(actorPlacePosition(s,p)),seen=p.placeKnowledge.resources;
  return resourceDefinitions.filter(d=>d.scope===scope&&d.type!=='ordinary'&&seen[d.id]&&(d.recovery>0||seen[d.id].condition!=='depleted'));
}
function uncheckedPoints(a,p=s.player){return knownSpecialPoints(p).filter(d=>!(a.checked??[]).includes(d.id));}
// Each searched minute confirms one point not yet seen during this search.
function checkSpecialPoint(a){
  const list=uncheckedPoints(a);
  if(list.length)a.checked=[...(a.checked??[]),list[list.length>1?Math.floor(rng()*list.length):0].id];
  for(const id of a.checked??[])observeKnownResource(s,s.player,id);
}
// Nothing was left when the player reached a point believed to hold something.
function emptyPointVisit(a){return isGatherKind(a.kind)&&resourceById(a.resourceId).type!=='ordinary'&&!a.produced&&!resourceStock(s,a.resourceId);}
// What the player believes, never the hidden stock. A point that regrows may
// hold something again on a later day.
function believedCondition(d){
  if(d.type==='ordinary'||!playerObservationEnabled())return resourceCondition(s,d.id);
  const r=s.player.placeKnowledge.resources[d.id];
  return r.condition==='depleted'&&d.recovery>0&&worldDayAt(r.observedAt)<s.day?'scarce':r.condition;
}
function observeKnownResource(world,actor,id){
  if(!actor.placeKnowledge||!resourceExists(world,id))return false;
  actor.placeKnowledge.resources[id]={observedAt:world.worldMinute,condition:resourceCondition(world,id)};
  return true;
}
function validPlaceState(world){
  const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),state=world.placeState;
  if(!obj(state)||Object.keys(state).length!==2||!obj(state.stocks)||!roadBoundedInt(state.recoveredThrough,1,world.day))return false;
  for(const d of resourceDefinitions)if(!d.generated&&!Object.hasOwn(state.stocks,d.id))return false;
  for(const [id,qty] of Object.entries(state.stocks)){
    const d=resourceById(id);
    if(!d||!roadBoundedInt(qty,0,d.capacity))return false;
  }
  const moment=t=>t===null||roadBoundedInt(t,0,world.worldMinute);
  const c=CONFIG.placeExploration,area=id=>!!placeById(id)||!!roadById(id),route=id=>!!roadById(id)||!!localLinkById(id);
  for(const actor of [world.player,...world.npcs,...(world.dormantVisitors??[])]){
    const k=actor.placeKnowledge;
    if(!obj(k)||Object.keys(k).length!==4||!obj(k.places)||!Array.isArray(k.routes)||!obj(k.resources)||!obj(k.remainders)||Object.keys(k.remainders).length!==3)return false;
    if(new Set(k.routes).size!==k.routes.length||!k.routes.every(route))return false;
    for(const [id,p] of Object.entries(k.places)){
      if(!placeById(id)||!obj(p)||Object.keys(p).length!==3||typeof p.located!=='boolean'||typeof p.visited!=='boolean'||
        !moment(p.observedAt)||p.visited&&!p.located||p.observedAt!==null&&!p.visited)return false;
    }
    for(const [id,r] of Object.entries(k.resources)){
      if(!resourceExists(world,id)||!obj(r)||Object.keys(r).length!==2||!moment(r.observedAt)||
        (resourceById(id).type!=='ordinary'&&(r.observedAt===null||!k.places[resourceById(id).scope]?.visited))||
        (r.observedAt===null?r.condition!==null:!['depleted','scarce','available'].includes(r.condition)))return false;
    }
    for(const [key,limit,validId] of [['active',c.activeMinutes,area],['passive',c.passiveMinutes,area],['travel',c.travelUnits*ROAD_UNIT,route]]){
      const map=k.remainders[key];
      if(!obj(map)||!Object.entries(map).every(([id,n])=>validId(id)&&roadBoundedInt(n,0,limit-1)))return false;
    }
  }
  return true;
}

// Historical isolated daily regression retains its old production rules.
function gatherRulesEnabled(){return minuteNpcEnabled();}
// Goods gathered as an activity from a shared stock; the activity is named after the good.
const GATHER_KINDS=['food','herb',...MATERIAL_WORK];
function isGatherKind(k){return GATHER_KINDS.includes(k);}
function gatherToolBonus(tool,kind){return isMaterialWork(kind)?CONFIG.materialWork.toolBonus:DATA.equipmentTypes[tool.type].bonus;}
function ordinaryGatherPool(world,actor,kind){
  const id=positionScope(actorPlacePosition(world,actor))+':'+kind;
  return isGatherKind(kind)&&resourceExists(world,id)?id:null;
}
function activeGatherPool(world,actor,a){return a?.resourceId??knownGatherTargets(world,actor,a?.kind)[0]?.id??null;}
function knownGatherTargets(world,actor,kind){
  if(!isGatherKind(kind))return [];
  const scope=positionScope(actorPlacePosition(world,actor));
  return resourceDefinitions.filter(d=>d.scope===scope&&d.kind===kind&&resourceExists(world,d.id)&&
    (d.type==='ordinary'||!!actor.placeKnowledge.resources[d.id]));
}
function gatherTargetName(d){return textOf('ui.gather.'+(['ordinary','special'].includes(d.type)?d.type:'cache'));}
function gatherSelection(world,actor,kind,id){const list=knownGatherTargets(world,actor,kind);return id?list.find(d=>d.id===id)??null:list[0]??null;}
function playerGatherProgress(kind,id){
  const q=s.playerRoad?.production??s.player.lifeProgress,previous=s.player.lifeProgress[kind+'Target'];
  return previous===id||!previous&&resourceById(id)?.type==='ordinary'?q[kind]:0;
}
function validGatherProgress(world,actor,q){
  for(const kind of GATHER_KINDS)if(Object.hasOwn(q,kind+'Target')){
    const d=resourceById(q[kind+'Target']);
    if(!d||d.kind!==kind||!resourceExists(world,d.id)||d.type!=='ordinary'&&!actor.placeKnowledge.resources[d.id])return false;
    if(q[kind]>0&&d.scope!==positionScope(actorPlacePosition(world,actor)))return false;
  }
  return true;
}
function validGatherTarget(world,actor,a,active=true){
  if(!isGatherKind(a.kind))return !Object.hasOwn(a,'resourceId');
  if(!gatherRulesEnabled()&&!Object.hasOwn(a,'resourceId'))return true;
  const id=a.resourceId,d=resourceById(id);
  return !!d&&d.kind===a.kind&&resourceExists(world,id)&&(d.type==='ordinary'||!!actor.placeKnowledge.resources[id])&&(!active||!!gatherSelection(world,actor,a.kind,id));
}
function gatherRate(world,actor,kind,base,a){
  if(!gatherRulesEnabled()||!isGatherKind(kind))return base;
  const id=activeGatherPool(world,actor,a??{kind});
  return resourceById(id)?.type==='cache'?resourceStock(world,id)>0?base:0:resourceEfficiency(world,id,base);
}
function gatherAbilityExtra(actor,kind,q){
  const c=CONFIG.ability;
  return kind==='food'?abilityBonus(actor,'food',c.gatherStep,c.gatherMax):kind!=='herb'?0:
    Number(c.enabled&&abilityScore(actor,'herb')>=c.start+c.herbBonusStep&&
      (s.day%c.herbBonusPeriod+actor.id%c.herbBonusPeriod)%c.herbBonusPeriod===0&&q.herbAbilityDay!==s.day);
}
function gatherClaim(actor,a,units){
  const pc=actor===s.player,k=a.kind,q=pc?actor.lifeProgress:actor.npcProgress,
    prod=pc?(s.playerRoad?.production??q):q,tool=pc?activityTool(k):npcTool(actor,k),id=activeGatherPool(s,actor,a);
  const held=pc?actor[k]:k==='food'&&a.goal!=='contract'?personalFood(actor):actor.cargo[goodIds.indexOf(k)];
  let space=Number.MAX_SAFE_INTEGER-held;
  const cache=resourceById(id)?.type==='cache';
  const base=prod[k]+units>=lifeConfig.duration[k]*100?Math.min(space,cache?1:1+gatherAbilityExtra(actor,k,q)):0;
  space-=base;
  const bonus=!cache&&tool&&(tool.lifeWearUnits??0)+units>=lifeConfig.practiceUnits?Math.min(space,gatherToolBonus(tool,k)):0;
  return {actor,id,units,base,bonus,requested:base+bonus,baseGranted:0,toolGranted:0,tied:false};
}
// Same effective-time settlement for PC and NPC. No pre-reservation or PC priority.
function settleGatherClaims(claims){
  for(const id of new Set(claims.map(c=>c.id).filter(Boolean))){
    const group=claims.filter(c=>c.id===id&&c.requested>0).sort((a,b)=>a.actor.id-b.actor.id);
    const grant=(c,n)=>{const got=takeResourceStock(s,id,n);c.baseGranted=Math.min(got,c.base);c.toolGranted=got-c.baseGranted;};
    if(group.reduce((v,c)=>v+c.requested,0)<=resourceStock(s,id)){for(const c of group)grant(c,c.requested);continue;}
    const ranked=group.map(c=>({c,score:abilityScore(c.actor,resourceById(id).kind)})).sort((a,b)=>b.score-a.score||a.c.actor.id-b.c.actor.id);
    while(ranked.length&&resourceStock(s,id)>0){
      const peers=ranked.filter(x=>x.score===ranked[0].score);ranked.splice(0,peers.length);
      if(peers.reduce((v,x)=>v+x.c.requested,0)<=resourceStock(s,id)){for(const x of peers)grant(x.c,x.c.requested);continue;}
      if(peers.length===1){grant(peers[0].c,peers[0].c.requested);continue;}
      const rolled=peers.map(x=>({...x,roll:rand(1,100)})).sort((a,b)=>b.roll-a.roll||a.c.actor.id-b.c.actor.id);
      let disputed=false;
      while(rolled.length&&resourceStock(s,id)>0){
        const top=rolled.filter(x=>x.roll===rolled[0].roll);rolled.splice(0,top.length);
        if(top.length>1&&top.reduce((v,x)=>v+x.c.requested,0)>resourceStock(s,id)){
          for(const x of top)x.c.tied=true;
          log('journal.gather-tie',{},top.some(x=>x.c.actor===s.player)?'player':'world');disputed=true;break;
        }
        for(const x of top)grant(x.c,x.c.requested);
      }
      if(disputed)break;
    }
  }
  for(const c of claims)if(c.id&&(c.requested||resourceStock(s,c.id)===0))observeKnownResource(s,c.actor,c.id);
  return new Map(claims.map(c=>[c.actor.id,c]));
}
// Fixed by the world, the minute and the person; the world's own dice are not used.
function furRoll(n){
  let h=Math.imul(s.seed^s.worldMinute,2654435761)^Math.imul(n.id,2246822519);
  h=Math.imul(h^h>>>16,2246822507);h=Math.imul(h^h>>>13,3266489909);return ((h^h>>>16)>>>0)%100;
}
// After a harvest of food: what came along with it. An NPC picks up fur only while
// carrying nothing else and with no business under way, and no iron onto a merchant's load. What someone finds far away
// would tell where they are and what is left there, so it is written down only in sight.
function gatherMaterials(n,claim){
  if(!MATERIAL_GOODS||!claim?.baseGranted)return;
  const pc=n===s.player,seen=playerSees(n),c=CONFIG.foundMaterial,fur=goodIds.indexOf('fur'),take=(id,qty)=>{
    const g=goodIds.indexOf(id),holder=pc?n:n.cargo,key=pc?id:g;
    if(!Number.isSafeInteger(holder[key]+qty))return false;
    holder[key]+=qty;return true;
  };
  if(claim.id===c.iron.resource&&(pc||!n.personTradeRoute)){
    const qty=c.iron.qty*claim.baseGranted;
    if(take('iron',qty)&&seen)log(pc?'journal.mine-iron-own':'journal.mine-iron',{who:n,qty});
  }
  if(claim.id===c.fur.resource){
    const busy=!pc&&(n.cargo.some((q,g)=>q&&g!==fur)||n.personTradeRoute||contractActorHeld(n.id)||personalQuests().some(q=>q.issuer===n.id)),knife=pc?activityTool('food'):npcTool(n,'food');
    if(!busy&&furRoll(n)<(knife?c.fur.knifePercent:c.fur.percent)&&take('fur',1)&&seen)log(pc?'journal.fur-found-own':'journal.fur-found',{who:n,qty:1});
  }
}
function sharedGatherResults(steps,step,playerEfficiency){
  if(!gatherRulesEnabled())return null;
  const claims=steps.filter(({a})=>isGatherKind(a.kind)).map(({n,a,units})=>gatherClaim(n,a,units));
  const a=s.playerActivity;
  if(!s.dead&&playerEfficiency!==null&&a&&isGatherKind(a.kind))claims.push(gatherClaim(s.player,a,step*playerEfficiency));
  return settleGatherClaims(claims);
}

// Discoveries are individual knowledge. A route is known only from an actual
// endpoint observation or an applicable discovery check; no information lookup
// in the UI mutates world state. Visible links require no random roll.
function explorationEnabled(){return minuteNpcEnabled();}
function explorationVisible(link){return CONFIG.placeExploration.visibleLinks.includes(link.id);}
function discoverLink(world,actor,link){
  const k=actor.placeKnowledge;
  if(k.routes.includes(link.id))return false;
  k.routes.push(link.id);
  for(const e of [link.a,link.b])if(e.kind==='place'&&!k.places[e.placeId])
    k.places[e.placeId]={located:true,visited:false,observedAt:null};
  if(actor===world.player)log('journal.path-found',{from:endpointId(link.a),to:endpointId(link.b)});
  return true;
}
function visiblePlaceLinks(world,actor,position){
  if(!explorationEnabled()||!validPlacePosition(position))return 0;
  let count=0;
  for(const l of localLinks)if(explorationVisible(l)&&[l.a,l.b].some(e=>samePlacePosition(e,position)))
    count+=Number(discoverLink(world,actor,l));
  return count;
}
function visibleTravelLinks(world,actor,from,to){
  if(!explorationEnabled())return 0;
  let count=0;
  for(const l of localLinks)if(explorationVisible(l)&&[l.a,l.b].some(e=>e.kind==='road'&&e.roadId===from.roadId&&e.distance>=Math.min(from.distance,to.distance)&&e.distance<=Math.max(from.distance,to.distance)))
    count+=Number(discoverLink(world,actor,l));
  return count;
}
function discoverResource(world,actor,d){
  const k=actor.placeKnowledge;
  if(k.resources[d.id])return false;
  if(d.generated)generateResourcePoint(world,d.id);
  if(!resourceExists(world,d.id))return false;
  observeKnownResource(world,actor,d.id);
  if(actor===world.player)log(d.type==='special'?'journal.spot-found':'journal.cache-found',{good:d.kind});
  return true;
}
function explorationEvents(world,actor,position){
  if(!validPlacePosition(position))return [];
  const k=actor.placeKnowledge,scope=positionScope(position),range=CONFIG.placeExploration.hiddenRange*ROAD_UNIT;
  const events=[];
  for(const l of localLinks)if(!explorationVisible(l)&&!k.routes.includes(l.id)&&[l.a,l.b].some(e=>
      e.kind==='place'?samePlacePosition(e,position):position.kind==='road'&&e.roadId===position.roadId&&Math.abs(e.distance-position.distance)<=range))
    events.push({id:l.id,apply:()=>discoverLink(world,actor,l)});
  for(const d of resourceDefinitions)if(d.scope===scope&&d.type!=='ordinary'&&!k.resources[d.id]&&(d.generated||resourceStock(world,d.id)>0))
    events.push({id:d.id,apply:()=>discoverResource(world,actor,d)});
  return events.sort((a,b)=>a.id.localeCompare(b.id));
}
function explorationScopeAllowed(p){
  return validPlacePosition(p)&&(p.kind==='road'||placeById(p.placeId)?.kind!=='town');
}
function explorationTimeMode(kind,position){
  if(!explorationEnabled()||!explorationScopeAllowed(position))return null;
  if(kind==='explore')return 'active';
  // Rest and waiting do not constitute an effective search.
  return isGatherKind(kind)||['work','hunt'].includes(kind)?'passive':null;
}
function explorationRolls(world,actor,position,mode){
  const c=CONFIG.placeExploration,perception=CONFIG.ability.enabled?abilitiesFor(actor).attrs[4]:CONFIG.ability.start;
  const chance=(mode==='active'?c.activeChance:c.passiveChance)*clamp(1+(perception-CONFIG.ability.start)/800,c.perceptionMin,c.perceptionMax);
  let count=0;
  for(const event of explorationEvents(world,actor,position))if(rng()<chance)count+=Number(event.apply());
  return count;
}
function explorationTimeNode(actor,kind){
  const position=actorPlacePosition(s,actor),mode=explorationTimeMode(kind,position);
  if(!mode)return Infinity;
  const c=CONFIG.placeExploration,limit=mode==='active'?c.activeMinutes:c.passiveMinutes;
  return limit-(actor.placeKnowledge.remainders[mode][positionScope(position)]??0);
}
function settleExplorationTime(actor,kind,minutes){
  const position=actorPlacePosition(s,actor),mode=explorationTimeMode(kind,position);
  if(!mode||!minutes)return 0;
  const key=positionScope(position),c=CONFIG.placeExploration,limit=mode==='active'?c.activeMinutes:c.passiveMinutes,map=actor.placeKnowledge.remainders[mode];
  let total=(map[key]??0)+minutes,count=visiblePlaceLinks(s,actor,position);
  while(total>=limit){total-=limit;count+=explorationRolls(s,actor,position,mode);if(mode==='active'&&banditHuntEnabled())observeBanditSite(s,actor);}
  map[key]=total;return count;
}
function explorationTravelNode(actor,path,profile=roadById(path.roadId)){
  if(!explorationEnabled()||!profile)return Infinity;
  const speed=roadRates(path,actor.stamina*ROAD_STAMINA_UNIT+path.staminaRemainder,...actorRoadStats(actor),profile).speed;
  if(!speed)return Infinity;
  const limit=CONFIG.placeExploration.travelUnits*ROAD_UNIT,map=actor.placeKnowledge.remainders.travel;
  return Math.max(1,Math.ceil((limit-(map[path.roadId]??0))/speed));
}
function settleExplorationTravel(actor,from,to,distance){
  if(!explorationEnabled()||!distance)return 0;
  const key=from.roadId,limit=CONFIG.placeExploration.travelUnits*ROAD_UNIT,map=actor.placeKnowledge.remainders.travel;
  let count=visibleTravelLinks(s,actor,from,to),total=(map[key]??0)+distance;
  while(total>=limit){
    total-=limit;
    if(roadById(key))count+=explorationRolls(s,actor,{kind:'road',roadId:key,distance:to.distance},'travel');
  }
  map[key]=total;
  return count;
}
function playerExplorationAvailable(){
  return !!s&&explorationEnabled()&&explorationScopeAllowed(actorPlacePosition(s,s.player));
}
function countActivityDiscoveries(a,count){if(count)a.discoveries=(a.discoveries??0)+count;}

// Tied acquisition settles once before a decision. Disputed stock stays in
// the world; continuing requires new effective time, not a free reroll.
function validGatherDecision(w){
  if(!Object.hasOwn(w,'gatherDecision'))return true;
  const e=w.gatherDecision,a=w.playerActivity;
  return !!e&&typeof e==='object'&&!Array.isArray(e)&&Object.keys(e).length===3&&e.kind==='gatherTie'&&
    e.at===w.worldMinute&&!w.dead&&!w.battle&&a?.state==='paused'&&isGatherKind(a.kind)&&
    a.resourceId===e.resourceId&&validGatherTarget(w,w.player,a)&&resourceStock(w,e.resourceId)>0&&
    w.worldMinute>a.startMinute&&w.worldMinute<a.startMinute+a.duration;
}
function resolveGatherDecision(choice){
  if(!s?.gatherDecision||!validGatherDecision(s)||!['continue','stop'].includes(choice))return false;
  delete s.gatherDecision;
  if(choice==='stop'){finishLifeActivity('interrupted','gather-tie-stop');commit();return true;}
  s.playerActivity.state='running';commit();playLifeActivity();return true;
}
