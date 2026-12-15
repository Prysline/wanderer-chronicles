// v0.4-C shared finite stocks and individual knowledge, independent of the UI.
// Definitions stay in DATA/CONFIG; actual stocks and actor observations are saved.
// A generated special point is absent until first discovery.
const resourceDefinitions=(()=>{
  const c=CONFIG.placeExploration,defs=[];
  const add=(scope,kind,values)=>defs.push(Object.freeze({id:scope+':'+kind,scope,kind,capacity:values[0],recovery:values[1],type:'ordinary'}));
  DATA.townGather.forEach((ks,i)=>ks.forEach(k=>add('town-'+i,k,k==='food'?c.townFood:c.townHerb)));
  for(const r of roadProfiles)for(const k of DATA.roadGather[r.id]??[])add(r.id,k,c.road);
  for(const [id,ks] of Object.entries(DATA.siteGather))for(const k of ks)add(id,k,k==='food'?c.wildFood:c.wildHerb);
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
  return true;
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
function isGatherKind(k){return k==='food'||k==='herb';}
function ordinaryGatherPool(world,actor,kind){
  const id=positionScope(actorPlacePosition(world,actor))+':'+kind;
  return isGatherKind(kind)&&resourceExists(world,id)?id:null;
}
function activeGatherPool(world,actor,a){return a?.resourceId??ordinaryGatherPool(world,actor,a?.kind);}
function validGatherTarget(world,actor,a,active=true){
  if(!isGatherKind(a.kind))return !Object.hasOwn(a,'resourceId');
  if(!gatherRulesEnabled()&&!Object.hasOwn(a,'resourceId'))return true;
  const id=a.resourceId,d=resourceById(id);
  return !!d&&d.type==='ordinary'&&d.kind===a.kind&&resourceExists(world,id)&&(!active||id===ordinaryGatherPool(world,actor,a.kind));
}
function gatherRate(world,actor,kind,base,a){
  return gatherRulesEnabled()&&isGatherKind(kind)?resourceEfficiency(world,activeGatherPool(world,actor,a??{kind}),base):base;
}
function gatherAbilityExtra(actor,kind,q){
  const c=CONFIG.ability;
  return kind==='food'?abilityBonus(actor,'food',c.gatherStep,c.gatherMax):
    Number(c.enabled&&abilityScore(actor,'herb')>=c.start+c.herbBonusStep&&
      (s.day%c.herbBonusPeriod+actor.id%c.herbBonusPeriod)%c.herbBonusPeriod===0&&q.herbAbilityDay!==s.day);
}
function gatherClaim(actor,a,units){
  const pc=actor===s.player,k=a.kind,q=pc?actor.lifeProgress:actor.npcProgress,
    prod=pc?(s.playerRoad?.production??q):q,tool=pc?activityTool(k):npcTool(actor,k),id=activeGatherPool(s,actor,a);
  const held=pc?actor[k]:k==='food'&&a.goal!=='contract'?personalFood(actor):actor.cargo[k==='food'?0:1];
  let space=Number.MAX_SAFE_INTEGER-held;
  const base=prod[k]+units>=lifeConfig.duration[k]*100?Math.min(space,1+gatherAbilityExtra(actor,k,q)):0;
  space-=base;
  const bonus=tool&&(tool.lifeWearUnits??0)+units>=lifeConfig.practiceUnits?Math.min(space,DATA.equipmentTypes[tool.type].bonus):0;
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
          log('同時採集競爭平手，爭議資源未分配。',top.some(x=>x.c.actor===s.player)?'player':'world');disputed=true;break;
        }
        for(const x of top)grant(x.c,x.c.requested);
      }
      if(disputed)break;
    }
  }
  for(const c of claims)if(c.id&&(c.requested||resourceStock(s,c.id)===0))observeKnownResource(s,c.actor,c.id);
  return new Map(claims.map(c=>[c.actor.id,c]));
}
function sharedGatherResults(steps,step,playerEfficiency){
  if(!gatherRulesEnabled())return null;
  const claims=steps.filter(({a})=>isGatherKind(a.kind)).map(({n,a,units})=>gatherClaim(n,a,units));
  const a=s.playerActivity;
  if(!s.dead&&playerEfficiency!==null&&a&&isGatherKind(a.kind))claims.push(gatherClaim(s.player,a,step*playerEfficiency));
  return settleGatherClaims(claims);
}
