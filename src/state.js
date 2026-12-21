// 動態狀態與既有存檔欄位。
let s=null,storageError=false;const app=document.getElementById('app');
function esc(x){return String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}function rng(){s.r=(Math.imul(s.r,1664525)+1013904223)>>>0;return s.r/4294967296}function rand(a,b){return a+Math.floor(rng()*(b-a+1))}function clamp(v,a,b){return Math.max(a,Math.min(b,v))}function adj(i){return roadNeighbors(i)}function save(){stampGoals();try{localStorage.setItem(KEY,JSON.stringify(s));storageError=false}catch(e){storageError=true}}function commit(){if(s){reconcileLifeProgress();pruneRoadContacts();refreshRumors();}save();render()}
// One character-ID namespace per world; allocation never consumes game RNG.
function createCharacter(world,name,loc,gold,extra={}){
  const id=world.nextCharacterId;
  if(!Number.isSafeInteger(id)||id<1||id>=Number.MAX_SAFE_INTEGER)throw Error('角色 ID 已用盡');
  world.nextCharacterId++;
  return {...(extra.role?initialNpcLife(loc):{}),...extra,id,name,loc,gold,placeKnowledge:initialPlaceKnowledge(world,loc)};
}
function newGame(name,seed){let v=Number(seed);s=attachWorldClock({v:5,textFormat:TEXT_FORMAT,r:Number.isFinite(v)&&seed!==''?v>>>0:(Date.now()>>>0),seed:0,worldMinute:minuteAt(CONFIG.start.day,8),player:null,towns:[],npcs:[],nextCharacterId:1,quests:[],qid:0,log:[],battle:null,dead:false});s.placeState=initialResourceState(s.day);s.player=createCharacter(s,name.trim()||'無名旅人',CONFIG.start.loc,CONFIG.start.gold,{hp:CONFIG.start.hp,maxhp:CONFIG.start.hp,...Object.fromEntries(goodIds.map(k=>[k,CONFIG.start[k]??0])),xp:CONFIG.start.xp,level:CONFIG.start.level,rep:CONFIG.start.rep,...initialPlayerLife(CONFIG.start.loc)});s.seed=s.r;s.towns=towns.map((_,i)=>({stock:goodIds.map((k,g)=>materialRule(g)?materialRule(g).opening[i]:rand(...(minuteNpcEnabled()&&g===0?lifeConfig.foodStock:CONFIG.market[k+'Stock']))),danger:rand(...CONFIG.world.initialDanger)}));s.npcs=names.map((n,i)=>createCharacter(s,n,rand(0,towns.length-1),rand(...CONFIG.npc.initialGold),{role:roles[i%roles.length],bold:rand(...CONFIG.npc.initialBold),cargo:goodIds.map(()=>0),wins:0,action:{id:'ready'}}));for(let i=0;i<towns.length;i++)makeQuests(i);if(CONFIG.equipment.enabled)Equipment.initialize(s);log('journal.journey-start');if(RELEASE_VERSION===6){s.v=6;if(!initializeNewEconomy(s,regionalEconomyProfiles().map(x=>x.opening))||!initializeBandits(s,RELEASE_MODEL)||!validRelease(ensureRumors(ensureChronicle(s))))throw Error('invalid release initialization');}commit()}
function marketCap(g,i=0,world=s){const base=minuteNpcEnabled()&&g===0?lifeConfig.foodCap:materialRule(g)?.cap??CONFIG.market.stockCap;return world?.v===6?regionalScale(i,base)*marketVolumeScale(world):base;}
function goodBasePrice(i,g){return towns[i][goodIds[g]];}
function price(i,g,stock=s.towns[i].stock[g]){let base=goodBasePrice(i,g),food=minuteNpcEnabled()&&g===0;const target=marketTarget(i,g),step=(food?lifeConfig.foodPriceStep:materialRule(g)?.priceStep??CONFIG.market.priceStockStep)*(s.v===6?CONFIG.regionalEconomy.size[i]/100:1)*marketVolumeScale(s);return clamp(base+Math.floor((target-stock)/step),CONFIG.market.buyMin,CONFIG.market.buyMax)}function sellPrice(i,g){return Math.max(CONFIG.market.sellMin,price(i,g)-CONFIG.market.spread)}function inventory(g){return goodIds[g]}
function makeQuests(i){let t=s.towns[i];if(s.v===6)makeFundedDeliveryQuest(i);else if(!s.quests.some(q=>q.from===i&&['open','active'].includes(q.status)&&q.type==='delivery')){let targets=CONFIG.quest.longDistance?towns.map((_,j)=>j).filter(j=>j!==i&&Number.isFinite(roadDistance(i,j))):adj(i);if(targets.length){let to=targets[rand(0,targets.length-1)],extra=roadDistance(i,to)-1;let g=s.towns[to].stock[0]<s.towns[to].stock[1]?0:1;s.quests.push({id:++s.qid,type:'delivery',from:i,to,g,qty:CONFIG.quest.deliveryQty,reward:price(to,g)*CONFIG.quest.deliveryQty+rand(...CONFIG.quest.deliveryBonus)+extra*CONFIG.quest.extraRoadReward,until:s.day+CONFIG.quest.deliveryDays+extra*CONFIG.quest.extraRoadDays,status:'open'})}}if(banditHuntEnabled()){makeBanditHuntOffer(i);return;}if(t.danger>=CONFIG.quest.huntMinDanger&&!s.quests.some(q=>q.from===i&&['open','active'].includes(q.status)&&q.type==='hunt'))s.quests.push({id:++s.qid,type:'hunt',from:i,to:i,reward:CONFIG.quest.huntBaseReward+t.danger*CONFIG.quest.huntRewardPerDanger,until:s.day+CONFIG.quest.huntDays,status:'open',done:false})}
// All elapsed time goes through the absolute minute clock. The old actions
// still consume 24 hours until their individual activity conversion.
function advanceWorldTime(minutes,onBoundary=updateWorld){
  return advanceMinuteClock(s.worldMinute,minutes,(_from,to)=>{s.worldMinute=to},()=>onBoundary());
}
function settleLegacyDay(){if(s.player.food>0)s.player.food-=CONFIG.survival.dailyFood;else{s.player.hp=Math.max(0,s.player.hp-CONFIG.survival.hungerDamage);log('journal.hunger',{hp:CONFIG.survival.hungerDamage},'player',true)}if(!s.player.hp){s.dead=true;log('journal.died',{},'player',true);return false}updateWorld()}
function tick(kind='wait'){if(CONFIG.minuteLife.enabled)advancePlayerTime(MINUTES_PER_DAY,kind);else advanceWorldTime(MINUTES_PER_DAY,settleLegacyDay)}
// 測試入口：只推進世界，不消耗玩家資源、不儲存或渲染。正常玩法仍由 tick() 控制。
function advanceWorldDay(){if(minuteNpcEnabled())advancePlayerTime(MINUTES_PER_DAY,'wait',{playerNeeds:false});else advanceWorldTime(MINUTES_PER_DAY);reconcileLifeProgress()}
// B1 candidate only: group strength is an abstract threat unit, not head count.
const BANDIT_RULES=Object.freeze({initialChance:.5,initialStrength:2,maxStrength:5,formationChance:.14,growthChance:.14,recoveryDays:2,reformationDays:7});
const BANDIT_SITES=[
  {placeId:'cave-inner',roads:['road-0-1','road-0-2'],segments:{'road-0-1':[120,360],'road-0-2':[360,480]}},
  {placeId:'riverbank',roads:['road-1-3'],segments:{'road-1-3':[120,360]}},
  {placeId:'abandoned-mine',roads:['road-3-4'],segments:{'road-3-4':[120,360]}}
];
function banditEnabled(w=s){return w?.v===6&&['bandit-v2','bandit-v3','bandit-v4','bandit-v5','bandit-v6','bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(w.banditState?.model);}
function banditRoll(b){b.r=(Math.imul(b.r,1664525)+1013904223)>>>0;return b.r/4294967296;}
function banditSiteTowns(site){return [...new Set(site.roads.flatMap(id=>{const road=roadById(id);return [road.a,road.b];}))];}
function banditTownGroups(w,i){return w.banditState.groups.filter(g=>banditSiteTowns(BANDIT_SITES[g.site]).includes(i));}
function banditRoadGroups(w,id){return w.banditState.groups.filter(g=>BANDIT_SITES[g.site].roads.includes(id));}
function banditThreat(groups){return Math.min(CONFIG.world.dangerMax,groups.reduce((sum,g)=>sum+g.strength,0));}
function banditRoadDanger(w,id){return banditThreat(banditRoadGroups(w,id));}
// One configured interval per road in B1. Coordinates follow the canonical road direction.
function banditRoadInterval(id){const site=BANDIT_SITES.find(x=>x.roads.includes(id));return site?site.segments[id].map(x=>x*ROAD_UNIT):null;}
function banditExposure(road,distance){const interval=banditRoadInterval(road.roadId);if(!interval)return 0;const previous=road.distance-road.direction*distance;return Math.max(0,Math.min(Math.max(previous,road.distance),interval[1])-Math.max(Math.min(previous,road.distance),interval[0]));}
function banditRiskDistance(t,rate){const interval=banditRoadInterval(t.road.roadId);if(!interval||!rate)return Infinity;const p=t.road,need=Math.ceil((t.risk.threshold-t.risk.units)/rate);const ahead=p.direction===1?Math.max(0,interval[0]-p.distance):Math.max(0,p.distance-interval[1]);const inside=p.direction===1?interval[1]-Math.max(p.distance,interval[0]):Math.min(p.distance,interval[1])-interval[0];return need<=inside?ahead+need:Infinity;}
function newNpcBanditRisk(w,road){const b=w.banditState;b.roadR=(Math.imul(b.roadR,1664525)+1013904223)>>>0;return {roadId:road.roadId,threshold:Math.max(1,Math.ceil(-Math.log1p(-b.roadR/4294967296)*ROAD_RISK_SCALE)),units:0,triggered:false};}
function npcBanditTrip(n){return n.npcActivity?.kind==='travel'?n.npcActivity:n.npcActivity?.roadStop??n.npcLocal?.returnRoad??null;}
function npcBanditRiskNode(n,a){return banditEnabled()?roadRiskNode({...a,risk:n.banditRoadRisk},n):Infinity;}
function settleNpcBanditRisk(n,a,distance){if(!banditEnabled()||!settleRoadRisk({...a,risk:n.banditRoadRisk},distance,true))return false;const before=n.stamina,total=Math.max(0,n.stamina*ROAD_STAMINA_UNIT+a.road.staminaRemainder-600*ROAD_STAMINA_UNIT);n.stamina=Math.floor(total/ROAD_STAMINA_UNIT);a.road=roadResolveRest({...a.road,staminaRemainder:total%ROAD_STAMINA_UNIT},total);s.banditState.npcEncounters++;s.banditState.npcEncounterStamina+=before-n.stamina;log('journal.bandit-avoided',{who:n});return true;}
function syncBanditThreat(w){for(let i=0;i<towns.length;i++)w.towns[i].danger=banditThreat(banditTownGroups(w,i));}
function formBandit(w,site,strength){const b=w.banditState;if(b.nextId>=Number.MAX_SAFE_INTEGER)throw Error('bandit ID exhausted');const g={id:b.nextId++,site,strength,formedDay:w.day,lastActivityDay:w.day,recoverAfterDay:w.day};b.groups.push(g);b.formed++;return g;}
function initializeBandits(w,model='bandit-v2'){
  if(!['bandit-v2','bandit-v3','bandit-v4','bandit-v5','bandit-v6','bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(model)||w!==s||w.v!==6||!validEconomyState(w)||!minuteNpcEnabled()||Object.hasOwn(w,'banditState')||w.worldMinute!==minuteAt(CONFIG.start.day,8)||w.playerActivity||w.battle||w.quests.some(q=>q.type==='hunt'&&q.status==='active'))return false;
  w.banditState={model,r:(w.seed^0x9e3779b9)>>>0,roadR:(w.seed^0x85ebca6b)>>>0,npcEncounters:0,npcEncounterStamina:0,nextId:1,lastDay:w.day,availableDay:BANDIT_SITES.map(()=>w.day),groups:[],formed:0,disbanded:0,losses:0};
  if(marketVolumeScale(w)>1)for(const t of w.towns)t.stock=t.stock.map((q,g)=>materialRule(g)?q:q*marketVolumeScale(w));
  for(let i=0;i<BANDIT_SITES.length;i++)if(banditRoll(w.banditState)<BANDIT_RULES.initialChance)formBandit(w,i,BANDIT_RULES.initialStrength);
  syncBanditThreat(w);
  if(securityEnabled(w))w.securityState={day:w.day,used:{},jobs:[],totals:{guard:0,patrol:0,search:0,paid:0,refunds:0}};
  if(garrisonEnabled(w))w.garrisonState={contracts:[],coverageDay:0,totals:{hired:0,completed:0,missed:0,cancelled:0,shifts:0,paid:0,refundGold:0,foodConsumed:0,foodReturned:0}};
  if(externalEconomyEnabled(w))initializeExternalEconomy(w);
  w.quests=w.quests.filter(q=>q.type!=='hunt'&&(!demandProcurementEnabled(w)||q.type!=='delivery'));
  if(demandProcurementEnabled(w))for(let i=0;i<towns.length;i++)makeFundedDeliveryQuest(i);
  for(let i=0;i<towns.length;i++)if(banditHuntEnabled(w))makeBanditHuntOffer(i);else if(w.towns[i].danger>=CONFIG.quest.huntMinDanger)w.quests.push({id:++w.qid,type:'hunt',from:i,to:i,reward:CONFIG.quest.huntBaseReward+w.towns[i].danger*CONFIG.quest.huntRewardPerDanger,until:w.day+CONFIG.quest.huntDays,status:'open',done:false});
  return true;
}
function advanceBanditDay(w){
  if(!banditEnabled(w)||w.day<=w.banditState.lastDay)return;
  if(securityEnabled(w))rollSecurityDay(w);
  const b=w.banditState;if(w.day!==b.lastDay+1)throw Error('bandit clock skipped');b.lastDay=w.day;
  for(let i=0;i<BANDIT_SITES.length;i++){
    const g=b.groups.find(g=>g.site===i);
    if(g){if(w.day>=g.recoverAfterDay){g.lastActivityDay=w.day;if(g.strength<BANDIT_RULES.maxStrength&&banditRoll(b)<BANDIT_RULES.growthChance)g.strength++;}}
    else if(w.day>=b.availableDay[i]&&banditRoll(b)<BANDIT_RULES.formationChance)formBandit(w,i,1);
  }
  syncBanditThreat(w);
}
function banditTarget(w,groups){
  const busy=w.battle?.banditId??w.playerActivity?.risk?.banditId;
  return groups.filter(g=>g.id!==busy).sort((a,b)=>b.strength-a.strength||a.id-b.id)[0]??null;
}
function loseBanditStrength(w,id){
  const b=w.banditState,g=b.groups.find(g=>g.id===id);if(!g)return false;
  g.strength--;b.losses++;
  if(g.strength===0){b.groups=b.groups.filter(x=>x!==g);b.availableDay[g.site]=w.day+BANDIT_RULES.reformationDays;b.disbanded++;}
  else g.recoverAfterDay=w.day+BANDIT_RULES.recoveryDays;
  syncBanditThreat(w);return true;
}
// B2: actors retain their own last observation, never a live remote target list.
function banditHuntEnabled(w=s){return w?.v===6&&['bandit-v3','bandit-v4','bandit-v5','bandit-v6','bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(w.banditState?.model);}
function banditGroupById(w,id){return w.banditState?.groups.find(g=>g.id===id)??null;}
function banditLocalPlace(w,actor){return actor===w.player?w.playerLocal?.placeId:actor.npcLocal?.placeId;}
function banditKnownHere(w,actor){const place=banditLocalPlace(w,actor);return actor.banditSeen?.[place]?.id??null;}
function banditGroupAt(w,actor,id){const g=banditGroupById(w,id);return g&&BANDIT_SITES[g.site].placeId===banditLocalPlace(w,actor)?g:null;}
// The player learns what someone does in the wild only by being at the same site.
function playerSees(n,w=s){return n===w.player||!n.npcLocal||sameSitePosition(w,w.player,n);}
function observeBanditSite(w,actor){
  if(!banditHuntEnabled(w))return false;
  const place=banditLocalPlace(w,actor),site=BANDIT_SITES.findIndex(x=>x.placeId===place);
  if(site<0||!actor.placeKnowledge.places[place]?.visited)return false;
  const id=w.banditState.groups.find(g=>g.site===site)?.id??null,prior=actor.banditSeen?.[place];
  (actor.banditSeen??={})[place]={id,observedAt:w.worldMinute};
  if((!prior||prior.id!==id)&&playerSees(actor,w)){
    log((id===null?'journal.site-empty':'journal.site-bandits')+(actor===w.player?'-own':''),{who:actor,place,group:id});
  }
  return id!==null;
}
function makeBanditHuntOffer(i){
  if(s.quests.some(q=>q.type==='hunt'&&q.from===i&&['open','active'].includes(q.status)))return;
  const g=banditTownGroups(s,i).filter(g=>g.strength>=CONFIG.quest.huntMinDanger&&!s.quests.some(q=>q.type==='hunt'&&q.banditId===g.id&&['open','active'].includes(q.status))).sort((a,b)=>b.strength-a.strength||a.id-b.id)[0];
  if(!g)return;
  s.quests.push({id:++s.qid,type:'hunt',from:i,to:i,banditId:g.id,banditSite:g.site,reward:CONFIG.quest.huntBaseReward+g.strength*CONFIG.quest.huntRewardPerDanger,until:s.day+CONFIG.quest.huntDays,status:'open',done:false});
}
function huntObjectiveGone(q){return banditHuntEnabled()?!banditGroupById(s,q.banditId):s.towns[q.from].danger===0;}
function startNpcBanditExpedition(n){
  if(n.npcActivity||n.npcLocal||n.personTradeRoute||contractActorHeld(n.id)||personalQuests().some(q=>q.issuer===n.id||q.carrier===n.id)||townOperatingBudget(n.loc).defense<CONFIG.npc.mercIncome)return false;
  const home='town-'+n.loc;
  for(const site of BANDIT_SITES){
    if(!n.banditSeen?.[site.placeId]?.id||!banditSiteTowns(site).includes(n.loc))continue;
    const route=npcKnownPlaceRoute(n,home,site.placeId),back=npcKnownPlaceRoute(n,site.placeId,home);
    if(!route?.links.length||!back||!npcLocalBudget(n,home,route,home,'explore'))continue;
    const out=npcLocalRouteEstimate(n,home,route.links),ret=npcLocalRouteEstimate(n,site.placeId,back.links,Math.max(0,out.stamina-1800)),minutes=out.minutes+lifeConfig.huntMinutes+ret.minutes;
    if(roadMeals(n.satiety,minutes)>personalFood(n)||isVisitor(n)&&s.worldMinute+minutes>=n.visitorUntil*MINUTES_PER_DAY)continue;
    const old=n.npcGoal;n.npcGoal='go-bandit-site';
    if(startNpcLocalTravel(n,route.links[0],{home:n.loc,purpose:'explore',returning:false,visited:[],surveyed:[],banditDestination:site.placeId}))return true;
    n.npcGoal=old;
  }
  return false;
}
function resolveNpcBanditHunt(n,a){
  const g=banditGroupAt(s,n,a.banditId);
  if(!g){observeBanditSite(s,n);return false;}
  if(!banditTarget(s,[g])||!banditSiteTowns(BANDIT_SITES[g.site]).includes(n.loc)||townOperatingBudget(n.loc).defense<CONFIG.npc.mercIncome)return false;
  const success=rng()<mercChance(n);
  trainAbility(n,'attack');trainAbility(n,'defend');gearWear(n,'attack');gearWear(n,'defend');
  if(!success){log('journal.raid-failed',{who:n});return false;}
  if(!settleTownCash(s,n.loc,n,'background',false,CONFIG.npc.mercIncome))return false;
  if(!loseBanditStrength(s,g.id))throw Error('missing NPC group');
  n.wins++;equipmentDrop(n);observeBanditSite(s,n);if(playerSees(n))log('journal.raid-won',{who:n,group:g.id});else log('journal.bandits-cleared',{who:n,town:townId(n.loc)});return true;
}
// B2 active search uses public local danger and an actor's own known routes.
// Two-day retry interval per search origin / road / entry; no exact hidden target routing.
const BANDIT_SEARCH_GOAL='search-threat';
function banditSearchEnabled(w=s){return w?.v===6&&['bandit-v4','bandit-v5','bandit-v6','bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(w.banditState?.model);}
function searchDue(n,key){return s.day-(n.banditSearchDay?.[key]??-100)>=2;}
function markBanditSearch(n,key){(n.banditSearchDay??={})[key]=s.day;}
function banditSearchReady(n){return n.role==='mercenary'&&!n.personTradeRoute&&!contractActorHeld(n.id)&&!personalQuests().some(q=>q.issuer===n.id||q.carrier===n.id)&&personalFood(n)>=lifeConfig.npcBuyBelow&&n.stamina>=lifeConfig.npcRestBelow&&townOperatingBudget(n.loc).defense>=CONFIG.npc.mercIncome;}
function startNpcActiveBanditSearch(n){
  if(!banditSearchEnabled()||n.npcActivity||n.npcLocal||!banditSearchReady(n)||!s.towns[n.loc].danger)return false;
  const home='town-'+n.loc;
  if(searchDue(n,home)){
    const options=knownLocalConnections({kind:'place',placeId:home},n.placeKnowledge.routes).filter(e=>e.to.kind==='place'&&placeById(e.to.placeId).kind!=='town');
    for(const e of options){
      const route={links:[e.id]};
      if(!npcLocalBudget(n,home,route,home,'explore'))continue;
      const old=n.npcGoal;n.npcGoal=BANDIT_SEARCH_GOAL;
      if(startNpcLocalTravel(n,e.id,{home:n.loc,purpose:'explore',returning:false,visited:[],surveyed:[],banditSearch:true})){markBanditSearch(n,home);return true;}
      n.npcGoal=old;
    }
  }
  const options=adj(n.loc).map(to=>({to,id:roadBetween(n.loc,to).id})).filter(x=>n.placeKnowledge.routes.includes(x.id)&&searchDue(n,x.id));
  // Rank by public notices and prior personal observations, never by live hidden group location.
  const hints=new Set(s.quests.filter(q=>q.type==='hunt'&&q.from===n.loc&&q.until>=s.day&&['open','active'].includes(q.status)&&!q.done).flatMap(q=>BANDIT_SITES[q.banditSite]?.roads??[]));
  options.sort((a,b)=>Number(hints.has(b.id))-Number(hints.has(a.id))||(n.banditSearchDay?.[a.id]??-100)-(n.banditSearchDay?.[b.id]??-100)||a.to-b.to);
  for(const x of options){
    const plan=npcTravelChoice(n,x.to,BANDIT_SEARCH_GOAL,{mode:'steady'});
    if(!plan||roadMeals(n.satiety,plan.minutes+lifeConfig.duration.explore)>personalFood(n)||isVisitor(n)&&s.worldMinute+plan.minutes+lifeConfig.duration.explore>=n.visitorUntil*MINUTES_PER_DAY)continue;
    if(startNpcTravel(n,x.to,BANDIT_SEARCH_GOAL,{mode:'steady'})){markBanditSearch(n,x.id);return true;}
  }
  return false;
}
function banditClueText(q){
  if(!banditSearchEnabled()||q.type!=='hunt'||q.done)return '';
  const site=BANDIT_SITES[q.banditSite];if(!site)return '';
  const roads='線索：'+site.roads.map(id=>{const r=roadById(id);return towns[r.a].n+'—'+towns[r.b].n;}).join('、')+' 周邊；';
  // Only the player's own sighting of this exact group names the site. An empty or
  // different observation must not reveal which searched place the notice refers to.
  const seen=s.player.banditSeen?.[site.placeId];
  if(seen&&seen.id===q.banditId)return roads+'你於'+worldTimeLabel(seen.observedAt)+' 在'+placeById(site.placeId).name+'發現目標。';
  return roads+'據點未確認，須自行探索。';
}
function validBanditSearch(w,model){
  for(const n of [w.player,...w.npcs,...dormantVisitors(w)]){
    if(Object.hasOwn(n,'banditSearchDay')){
      if(!['bandit-v4','bandit-v5','bandit-v6','bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(model)||n===w.player||n.role!=='mercenary')return false;
      const map=n.banditSearchDay;if(!map||typeof map!=='object'||Array.isArray(map)||!Object.entries(map).every(([k,v])=>(roadById(k)||localLinkById(k)||towns.some((_,i)=>k==='town-'+i))&&Number.isSafeInteger(v)&&v>=1&&v<=w.day))return false;
    }
    if(Object.hasOwn(n.npcLocal??{},'banditSearch')&&(!['bandit-v4','bandit-v5','bandit-v6','bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(model)||n.role!=='mercenary'||n.npcLocal.banditSearch!==true||n.npcLocal.purpose!=='explore'))return false;
  }
  return true;
}
// B3-1: escrowed finite short duties; no new treasury and no automatic enemy losses.
const SECURITY_DUTIES=Object.freeze({guard:{minutes:120,wage:3},patrol:{wage:6},search:{minutes:120,wage:4}});
const SECURITY_PATROL_GOAL='hired-patrol';
function securityEnabled(w=s){return w?.v===6&&['bandit-v5','bandit-v6','bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(w.banditState?.model);}
function securityKey(type,loc,road=null){return type==='patrol'?'patrol:'+road:type+':'+loc;}
function securityCap(key){const [type,id]=key.split(':');if(type==='patrol')return roadById(id)?1:0;const i=Number(id);if(!Number.isSafeInteger(i)||i<0||i>=towns.length||String(i)!==id)return 0;return type==='guard'?Math.max(1,Math.round(CONFIG.regionalEconomy.defense[i]/100)):type==='search'?1:0;}
function rollSecurityDay(w){const b=w.securityState;if(b.day!==w.day){b.day=w.day;b.used={};}}
function securityJob(w,actor){return w.securityState?.jobs.find(q=>q.actor===actor.id);}
function securityUsed(w,key){return w.securityState?.day===w.day?w.securityState.used[key]??0:0;}
function securityPosition(w,actor,type){
  const p=actorPlacePosition(w,actor);
  return type==='search'?p.kind==='place'&&placeById(p.placeId)?.kind!=='town'&&p.placeId:workTownPosition(w,actor)?'town-'+actor.loc:null;
}
function securityQuote(actor,type,road=null){
  if(!securityEnabled()||s.dead||!SECURITY_DUTIES[type]||securityJob(s,actor)||garrisonContract(s,actor)||workReservationFor(s,actor))return null;
  const loc=actor.loc,position=securityPosition(s,actor,type),r=roadById(road),key=securityKey(type,loc,road),wage=SECURITY_DUTIES[type].wage;
  if(!position||type==='patrol'&&(!r||![r.a,r.b].includes(loc))||type==='search'&&!s.towns[loc].danger||
    securityUsed(s,key)+s.securityState.jobs.filter(q=>q.key===key).length>=securityCap(key)||townOperatingBudget(loc).available<wage)return null;
  return {actor:actor.id,type,loc,position,road,key,wage,escrow:0,created:s.worldMinute};
}
// Player-facing reasons mirror securityQuote; tests require both to agree.
function securityReasons(type,road=null){
  const p=s.player;
  if(blocked())return [blockedReason()];
  if(garrisonContract(s,p))return ['駐防契約期間不能承接治安勤務'];
  if(securityJob(s,p)||workReservationFor(s,p))return ['已有工作安排'];
  if(!securityPosition(s,p,type))return ['目前位置無法執行勤務'];
  if(type==='search'&&!s.towns[p.loc].danger)return ['當地目前沒有搜索需求'];
  const key=securityKey(type,p.loc,road),reasons=[];
  if(securityUsed(s,key)+s.securityState.jobs.filter(q=>q.key===key).length>=securityCap(key))reasons.push('今日名額已滿');
  if(townOperatingBudget(p.loc).available<SECURITY_DUTIES[type].wage)reasons.push('城鎮預算不足');
  return reasons;
}
function reserveSecurity(actor,type,road=null){
  const q=securityQuote(actor,type,road);if(!q)return null;
  if(!settleAssetMoves([{from:townGoldCell(s.economy.accounts,q.loc,'background'),to:goldCell(q,'escrow',q.wage),amount:q.wage}]))return null;
  s.securityState.jobs.push(q);return q;
}
function finishSecurity(actor,completed=false){
  const q=securityJob(s,actor);if(!q)return 0;
  const b=s.securityState;rollSecurityDay(s);
  const to=completed?goldCell(actor):townGoldCell(s.economy.accounts,q.loc,'background');
  if(!settleAssetMoves([{from:goldCell(q,'escrow',q.wage),to,amount:q.wage}]))throw Error('security settlement failed');
  b.jobs=b.jobs.filter(x=>x!==q);
  if(completed){if(garrisonEnabled()&&q.type==='guard')trainAbility(actor,'defend');b.used[q.key]=(b.used[q.key]??0)+1;b.totals[q.type]++;b.totals.paid+=q.wage;if(actor===s.player){countChronicle('duties');log('journal.duty-done-own',{wage:q.wage});}else log('journal.duty-done',{who:actor,wage:q.wage});}
  else b.totals.refunds+=q.wage;
  return completed?q.wage:0;
}
function securityRiskFactor(w,id){
  if(!securityEnabled(w))return 1;
  const r=roadById(id);if(!r)return 1;
  if(securityUsed(w,'patrol:'+id))return .75;
  if(garrisonEnabled(w)&&w.garrisonState?.coverageDay===w.day&&[r.a,r.b].includes(4))return .85;
  return (securityUsed(w,'guard:'+r.a)||securityUsed(w,'guard:'+r.b)) ? .9 : 1;
}
function startNpcSecurity(n,type){
  if(!securityEnabled()||n.role!=='mercenary'||n.npcActivity||n.npcLocal||n.personTradeRoute||contractActorHeld(n.id)||personalQuests().some(q=>q.issuer===n.id||q.carrier===n.id))return false;
  if(type==='guard'){
    if(roadMeals(n.satiety,SECURITY_DUTIES.guard.minutes)>personalFood(n)||isVisitor(n)&&s.worldMinute+SECURITY_DUTIES.guard.minutes>=n.visitorUntil*MINUTES_PER_DAY)return false;
    if(!reserveSecurity(n,'guard'))return false;
    if(startNpcActivity(n,'guard','hired-guard',SECURITY_DUTIES.guard.minutes))return true;
    finishSecurity(n);return false;
  }
  const choices=adj(n.loc).map(to=>({to,id:roadBetween(n.loc,to).id})).sort((a,b)=>banditRoadDanger(s,b.id)-banditRoadDanger(s,a.id)||a.to-b.to);
  for(const x of choices){
    const plan=npcTravelChoice(n,x.to,SECURITY_PATROL_GOAL,{mode:'steady'});
    if(!plan||isVisitor(n)&&s.worldMinute+plan.minutes>=n.visitorUntil*MINUTES_PER_DAY||!reserveSecurity(n,'patrol',x.id))continue;
    if(startNpcTravel(n,x.to,SECURITY_PATROL_GOAL,{mode:'steady'})&&n.npcActivity?.kind==='travel')return true;
    finishSecurity(n);
  }
  return false;
}
function startPlayerSecurity(type,to=null){
  if(!securityEnabled()||blocked())return false;
  const kind=type==='guard'?'guard':type==='search'?'explore':'travel',duration=type==='patrol'?lifeConfig.roadMinutes:SECURITY_DUTIES[type]?.minutes;
  if(!duration||!startLifeActivity(kind,duration,{mode:'time'},to,'steady','avoid',null,type))return false;
  return playLifeActivity();
}
function validSecurityState(w,model){
  const actors=[w.player,...w.npcs,...dormantVisitors(w)],b=w.securityState;
  if(!['bandit-v5','bandit-v6','bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(model))return !Object.hasOwn(w,'securityState')&&actors.every(a=>a.npcActivity?.kind!=='guard')&&w.playerActivity?.kind!=='guard'&&w.activityResult?.kind!=='guard';
  const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
  if(!b||Object.keys(b).length!==4||!int(b.day,1,w.day)||b.day!==w.day&&!w.dead||!b.used||typeof b.used!=='object'||Array.isArray(b.used)||!Array.isArray(b.jobs)||!b.totals||Object.keys(b.totals).length!==5||!['guard','patrol','search','paid','refunds'].every(k=>int(b.totals[k]))||b.totals.paid!==3*b.totals.guard+6*b.totals.patrol+4*b.totals.search)return false;
  if(!Object.entries(b.used).every(([k,v])=>securityCap(k)>0&&int(v,1,securityCap(k))))return false;
  const ids=new Set(),keys=new Set(Object.keys(b.used));
  for(const q of b.jobs){
    if(!q||Object.keys(q).length!==9||!SECURITY_DUTIES[q.type]||!int(q.loc,0,towns.length-1)||!int(q.created,0,w.worldMinute)||!int(q.actor,1)||ids.has(q.actor)||q.wage!==SECURITY_DUTIES[q.type].wage||q.escrow!==q.wage||q.key!==securityKey(q.type,q.loc,q.road))return false;
    const n=[w.player,...w.npcs].find(a=>a.id===q.actor),a=n===w.player?w.playerActivity:n?.npcActivity;
    if(!n||!a||a.startMinute!==q.created||a.loc!==q.loc||n.loc!==q.loc||workReservationFor(w,n)||w.dead)return false;
    if(q.type==='guard'){if(a.kind!=='guard'||securityPosition(w,n,'guard')!==q.position||q.position!=='town-'+q.loc||q.road!==null||(n===w.player?a.duration:a.endMinute-a.startMinute)!==120)return false;}
    else if(q.type==='search'){if(a.kind!=='explore'||securityPosition(w,n,'search')!==q.position||typeof q.position!=='string'||q.road!==null||(n===w.player?a.duration:a.endMinute-a.startMinute)!==120)return false;}
    else if(a.kind!=='travel'||a.road?.roadId!==q.road||!['steady','stopgo','rush'].includes(a.road.mode)||q.position!=='town-'+q.loc)return false;
    ids.add(q.actor);keys.add(q.key);
  }
  for(const k of keys)if(securityUsed(w,k)+b.jobs.filter(q=>q.key===k).length>securityCap(k))return false;
  return [w.player,...w.npcs].every(n=>((n===w.player?w.playerActivity:n.npcActivity)?.kind==='guard')===!!b.jobs.find(q=>q.actor===n.id&&q.type==='guard'));
}
// B3-2: a finite North Fort station contract, with real wage and ration escrow.
const GARRISON=Object.freeze({loc:4,slots:1,days:3,shift:240,wage:7,food:10,attack:250,defend:210,barracks:120});
function garrisonEnabled(w=s){return w?.v===6&&['bandit-v6','bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(w.banditState?.model);}
function garrisonContract(w,n){return Array.isArray(w?.garrisonState?.contracts)?w.garrisonState.contracts.find(q=>q?.actor===n.id):undefined;}
function garrisonFoodHeld(w,i){return i===GARRISON.loc&&Array.isArray(w?.garrisonState?.contracts)?w.garrisonState.contracts.reduce((sum,q)=>sum+(Number.isSafeInteger(q?.food)&&q.food>=0?q.food:0),0):0;}
function garrisonCount(mask){return (mask&1)+((mask>>1)&1)+((mask>>2)&1);}
function garrisonQuote(n){
  if(!garrisonEnabled()||s.dead||!n||n.loc!==GARRISON.loc||garrisonContract(s,n)||securityJob(s,n)||workReservationFor(s,n)||!workTownPosition(s,n)||s.garrisonState.contracts.length>=GARRISON.slots)return null;
  if(n===s.player?blocked():!s.npcs.includes(n)||n.npcActivity||n.role!=='mercenary'||n.personTradeRoute||contractActorHeld(n.id)||personalQuests().some(q=>q.issuer===n.id||q.carrier===n.id))return null;
  const c=GARRISON,end=s.worldMinute+c.days*MINUTES_PER_DAY;
  if(!Number.isSafeInteger(end)||abilityScore(n,'attack')<c.attack||abilityScore(n,'defend')<c.defend||townOperatingBudget(c.loc).available<c.wage*c.days||s.towns[c.loc].stock[0]<c.food+Math.ceil(lifeConfig.foodConsumption[1]*CONFIG.regionalEconomy.size[c.loc]/100)||isVisitor(n)&&end>=n.visitorUntil*MINUTES_PER_DAY)return null;
  return {actor:n.id,started:s.worldMinute,until:end,mask:0,escrow:0,food:0};
}
// Player-facing reasons mirror garrisonQuote and the shift/barracks checks.
function garrisonHireReasons(){
  const p=s.player,c=GARRISON,reasons=[];
  if(blocked())return [blockedReason()];
  if(securityJob(s,p)||workReservationFor(s,p))return ['已有工作安排'];
  if(!workTownPosition(s,p))return ['目前位置無法申請'];
  if(s.garrisonState.contracts.length>=c.slots)reasons.push('駐防名額已滿');
  if(abilityScore(p,'attack')<c.attack)reasons.push('攻擊能力不足');
  if(abilityScore(p,'defend')<c.defend)reasons.push('防禦能力不足');
  if(townOperatingBudget(c.loc).available<c.wage*c.days)reasons.push('城鎮預算不足');
  if(s.towns[c.loc].stock[0]<c.food+Math.ceil(lifeConfig.foodConsumption[1]*CONFIG.regionalEconomy.size[c.loc]/100))reasons.push('要塞糧食庫存不足');
  return reasons;
}
function garrisonShiftReasons(){
  if(blocked())return [blockedReason()];
  if(garrisonShiftAvailable(s.player))return [];
  const q=garrisonContract(s,s.player),i=garrisonWindow(q,s.worldMinute),next=q.started+(i+1)*MINUTES_PER_DAY;
  return [(q.mask&(1<<i)?'本日班次已完成':'本日剩餘時間不足一班')+(i+1<GARRISON.days?'，下一班'+worldTimeLabel(next)+' 起':'，契約已無後續班次')];
}
function garrisonBarracksReasons(){return blocked()?[blockedReason()]:garrisonBarracksAvailable(s.player)?[]:['契約剩餘時間不足'];}
function hireGarrison(n){
  const q=garrisonQuote(n);if(!q)return false;const c=GARRISON;
  if(!settleAssetMoves([{from:townGoldCell(s.economy.accounts,c.loc,'background'),to:goldCell(q,'escrow',c.wage*c.days),amount:c.wage*c.days},{from:goodCell(s.towns[c.loc].stock,0,0,reservedMarketCapacity(s,c.loc,0,marketCap(0,c.loc))),to:goodCell(q,'food',0,c.food),amount:c.food}]))return false;
  s.garrisonState.contracts.push(q);s.garrisonState.totals.hired++;
  if(n===s.player)log('journal.garrison-hired-own');else log('journal.garrison-hired',{who:n});
  return true;
}
function closeGarrison(n,reason='cancelled'){
  const q=garrisonContract(s,n);if(!q)return false;const c=GARRISON,b=s.garrisonState,moves=[];
  const gold=q.escrow,food=q.food;
  if(gold)moves.push({from:goldCell(q,'escrow',c.wage*c.days),to:townGoldCell(s.economy.accounts,c.loc,'background'),amount:gold});
  if(food)moves.push({from:goodCell(q,'food',0,c.food),to:goodCell(s.towns[c.loc].stock,0,0,reservedMarketCapacity(s,c.loc,0,marketCap(0,c.loc))+food),amount:food});
  if(moves.length&&!settleAssetMoves(moves))throw Error('garrison refund failed');
  b.contracts=b.contracts.filter(x=>x!==q);b.totals[reason]++;b.totals.refundGold+=gold;b.totals.foodReturned+=food;
  if(n===s.player)log('journal.garrison-'+(['completed','missed'].includes(reason)?reason:'cancelled')+'-own');
  else log(reason==='completed'?'journal.garrison-completed':'journal.garrison-ended',{who:n});
  return true;
}
function garrisonMeal(n){
  const q=garrisonContract(s,n);if(!q||s.worldMinute>=q.until||n.loc!==GARRISON.loc)return false;
  let ate=false;while(q.food>0&&n.satiety<=lifeConfig.mealAt){q.food--;s.garrisonState.totals.foodConsumed++;n.satiety=Math.min(lifeConfig.scale,n.satiety+lifeConfig.mealGain);ate=true;if(n===s.player){n.starvationMinutes=0;n.foodShortage=false;log('journal.garrison-meal');}}
  return ate;
}
function garrisonWindow(q,at){return Math.floor((at-q.started)/MINUTES_PER_DAY);}
function garrisonShiftAvailable(n,at=s.worldMinute){
  const q=garrisonContract(s,n);if(!q||n.loc!==GARRISON.loc)return false;const i=garrisonWindow(q,at);
  return i>=0&&i<GARRISON.days&&!(q.mask&(1<<i))&&at+GARRISON.shift<q.started+(i+1)*MINUTES_PER_DAY;
}
function garrisonBarracksAvailable(n,duration=GARRISON.barracks){const q=garrisonContract(s,n);return !!q&&n.loc===GARRISON.loc&&duration===GARRISON.barracks&&s.worldMinute+duration<q.until;}
function finishGarrisonShift(n,a,completed){
  if(a?.kind!=='garrison'||!completed)return 0;
  const q=garrisonContract(s,n);if(!q)throw Error('missing garrison contract');
  const i=garrisonWindow(q,a.startMinute),c=GARRISON,b=s.garrisonState;
  if(i<0||i>=c.days||q.mask&(1<<i)||s.worldMinute!==a.startMinute+c.shift||s.worldMinute>=q.started+(i+1)*MINUTES_PER_DAY)throw Error('invalid garrison shift');
  if(!settleAssetMoves([{from:goldCell(q,'escrow',c.wage*c.days),to:goldCell(n),amount:c.wage}]))throw Error('garrison wage failed');
  q.mask|=1<<i;b.totals.shifts++;b.totals.paid+=c.wage;b.coverageDay=s.day;trainAbility(n,'defend');
  if(n===s.player){countChronicle('duties');log('journal.garrison-shift-own',{wage:c.wage});}else log('journal.garrison-shift',{who:n,wage:c.wage});
  return c.wage;
}
function nextGarrisonNode(w=s){return garrisonEnabled(w)?Math.min(Infinity,...w.garrisonState.contracts.map(q=>Math.max(1,q.until-w.worldMinute))):Infinity;}
function expireGarrisons(){
  if(!garrisonEnabled())return;
  for(const q of s.garrisonState.contracts.slice())if(s.worldMinute>=q.until){const n=[s.player,...s.npcs].find(x=>x.id===q.actor);if(!n)throw Error('missing garrison actor');closeGarrison(n,garrisonCount(q.mask)===GARRISON.days?'completed':'missed');}
}
function garrisonNpcDecision(n){
  if(!garrisonEnabled())return false;
  let q=garrisonContract(s,n);if(!q){if(!hireGarrison(n))return false;q=garrisonContract(s,n);}
  garrisonMeal(n);
  if(n.stamina>=lifeConfig.npcRestBelow&&garrisonShiftAvailable(n))return startNpcActivity(n,'garrison','garrison',GARRISON.shift);
  if(n.stamina<lifeConfig.npcRestTarget&&garrisonBarracksAvailable(n))return startNpcActivity(n,'barracks','barracks',GARRISON.barracks);
  const next=Math.min(q.until,q.started+(garrisonWindow(q,s.worldMinute)+1)*MINUTES_PER_DAY);
  return startNpcActivity(n,'wait','garrison-rest',Math.max(1,Math.min(60,next-s.worldMinute)));
}
function leaveGarrisonForTravel(){
  if(!garrisonContract(s,s.player))return true;
  if(!askConfirm('離開北境要塞將提前解除駐防契約，未完成薪資及未用糧食退回。確定？'))return false;
  return closeGarrison(s.player);
}
function playerHireGarrison(){if(hireGarrison(s.player)){commit();return true;}return false;}
function playerCancelGarrison(){if(blocked()||!garrisonContract(s,s.player)||!askConfirm('提前解除駐防契約？已完成班次保留報酬。'))return false;if(closeGarrison(s.player)){commit();return true;}return false;}
function validGarrisonState(w,model){
  const acts=[w.playerActivity,w.activityResult,...w.npcs.map(n=>n.npcActivity),...dormantVisitors(w).map(n=>n.npcActivity)].filter(Boolean);
  if(!['bandit-v6','bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(model))return !Object.hasOwn(w,'garrisonState')&&acts.every(a=>!['garrison','barracks'].includes(a.kind));
  const b=w.garrisonState,c=GARRISON,int=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max,
    keys=['hired','completed','missed','cancelled','shifts','paid','refundGold','foodConsumed','foodReturned'];
  if(!b||Object.keys(b).length!==3||!int(b.coverageDay,0,w.day)||!Array.isArray(b.contracts)||b.contracts.length>c.slots||!b.totals||Object.keys(b.totals).length!==keys.length||!keys.every(k=>int(b.totals[k])))return false;
  const t=b.totals,ids=new Set();let cash=0,food=0;
  for(const q of b.contracts){
    if(!q||Object.keys(q).length!==6||!int(q.actor,1)||ids.has(q.actor)||!int(q.started,0,w.worldMinute)||q.until!==q.started+c.days*MINUTES_PER_DAY||!int(q.until,w.worldMinute+1)||!int(q.mask,0,7)||!int(q.food,0,c.food)||q.escrow!==c.wage*(c.days-garrisonCount(q.mask))||w.dead)return false;
    const n=[w.player,...w.npcs].find(x=>x.id===q.actor),a=n===w.player?w.playerActivity:n?.npcActivity;
    if(!n||n.loc!==c.loc||!workTownPosition(w,n)||securityJob(w,n)||q.mask>>Math.min(c.days,garrisonWindow(q,w.worldMinute)+1))return false;
    if(a?.kind==='garrison'){
      const i=garrisonWindow(q,a.startMinute);if(i<0||i>=c.days||q.mask&(1<<i)||(n===w.player?a.duration:a.endMinute-a.startMinute)!==c.shift||a.startMinute+c.shift>=q.started+(i+1)*MINUTES_PER_DAY)return false;
    }
    if(a?.kind==='barracks'&&((n===w.player?a.duration:a.endMinute-a.startMinute)!==c.barracks||a.startMinute+c.barracks>=q.until||a.startMinute<q.started))return false;
    ids.add(q.actor);cash+=q.escrow;food+=q.food;
  }
  for(const n of [w.player,...w.npcs])if(['garrison','barracks'].includes((n===w.player?w.playerActivity:n.npcActivity)?.kind)&&!ids.has(n.id))return false;
  return t.hired===b.contracts.length+t.completed+t.missed+t.cancelled&&t.paid===t.shifts*c.wage&&t.paid+t.refundGold+cash===t.hired*c.days*c.wage&&t.foodConsumed+t.foodReturned+food===t.hired*c.food;
}
function validBanditObjectives(w,model){
  if(!validBanditSearch(w,model)||!validSecurityState(w,model)||!validGarrisonState(w,model)||!validExternalEconomy(w))return false;
  const actors=[w.player,...w.npcs,...dormantVisitors(w)],activities=[w.playerActivity,w.activityResult,...actors.slice(1).map(n=>n.npcActivity)].filter(Boolean);
  if(!['bandit-v3','bandit-v4','bandit-v5','bandit-v6','bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(model))return actors.every(n=>!Object.hasOwn(n,'banditSeen')&&!Object.hasOwn(n.npcLocal??{},'banditDestination'))&&w.quests.every(q=>!Object.hasOwn(q,'banditId')&&!Object.hasOwn(q,'banditSite'))&&activities.every(a=>!Object.hasOwn(a,'banditId'));
  const b=w.banditState,int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max,idOK=id=>int(id,1,b.nextId-1);
  for(const n of actors){
    if(Object.hasOwn(n,'banditSeen')){
      const seen=n.banditSeen;if(!seen||typeof seen!=='object'||Array.isArray(seen)||Object.keys(seen).length>BANDIT_SITES.length)return false;
      for(const [place,e] of Object.entries(seen)){
        const site=BANDIT_SITES.findIndex(x=>x.placeId===place);
        if(site<0||!n.placeKnowledge?.places[place]?.visited||!e||Object.keys(e).length!==2||!int(e.observedAt,0,w.worldMinute)||!(e.id===null||idOK(e.id)))return false;
        const g=banditGroupById(w,e.id);if(g&&g.site!==site)return false;
      }
    }
    const a=n===w.player?w.playerActivity:n.npcActivity;
    if(a?.kind==='hunt'&&(!idOK(a.banditId)||banditKnownHere(w,n)!==a.banditId||!banditLocalPlace(w,n)))return false;
  }
  if(!activities.every(a=>a.kind==='hunt'?idOK(a.banditId):!Object.hasOwn(a,'banditId')))return false;
  const openIds=new Set();
  for(const q of w.quests){
    if(q.type!=='hunt'){if(Object.hasOwn(q,'banditId')||Object.hasOwn(q,'banditSite'))return false;continue;}
    if(!idOK(q.banditId)||!int(q.banditSite,0,BANDIT_SITES.length-1)||!banditSiteTowns(BANDIT_SITES[q.banditSite]).includes(q.from))return false;
    const g=banditGroupById(w,q.banditId);if(g&&g.site!==q.banditSite||q.done&&g||q.status==='done'&&!q.done||q.status==='open'&&q.done)return false;
    if(['open','active'].includes(q.status)&&!q.done){if(!g||openIds.has(q.banditId))return false;openIds.add(q.banditId);}
  }
  return true;
}
function validBanditState(w,model){
  if(model==='legacy')return validBanditObjectives(w,model)&&![...w.npcs,...dormantVisitors(w)].some(n=>Object.hasOwn(n,'banditRoadRisk'))&&!Object.hasOwn(w,'banditState')&&!Object.hasOwn(w.battle??{},'banditId')&&[w.playerActivity,w.playerRoad,w.activityResult].every(t=>!Object.hasOwn(t?.risk??{},'banditId'));
  const b=w.banditState,integer=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  if(!['bandit-v2','bandit-v3','bandit-v4','bandit-v5','bandit-v6','bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v22','bandit-v23','bandit-v24','bandit-v18','bandit-v19','bandit-v20','bandit-v21'].includes(model)||!banditEnabled(w)||!b||b.model!==model||!integer(b.roadR,0,0xffffffff)||!integer(b.npcEncounters)||!integer(b.npcEncounterStamina)||b.npcEncounterStamina>b.npcEncounters*600||!integer(b.r,0,0xffffffff)||!integer(b.nextId,1)||!integer(b.lastDay,1,w.day)||(b.lastDay!==w.day&&!(w.dead&&b.lastDay===w.day-1))||!integer(b.formed)||!integer(b.disbanded)||!integer(b.losses)||b.nextId!==b.formed+1||!Array.isArray(b.groups)||b.formed-b.disbanded!==b.groups.length||!Array.isArray(b.availableDay)||b.availableDay.length!==BANDIT_SITES.length||!b.availableDay.every(d=>integer(d,1,w.day+BANDIT_RULES.reformationDays)))return false;
  if(new Set(b.groups.map(g=>g?.id)).size!==b.groups.length||new Set(b.groups.map(g=>g?.site)).size!==b.groups.length)return false;
  if(!b.groups.every(g=>g&&integer(g.id,1,b.nextId-1)&&integer(g.site,0,BANDIT_SITES.length-1)&&integer(g.strength,1,BANDIT_RULES.maxStrength)&&integer(g.formedDay,1,b.lastDay)&&integer(g.lastActivityDay,g.formedDay,b.lastDay)&&integer(g.recoverAfterDay,g.formedDay,w.day+BANDIT_RULES.recoveryDays)&&b.availableDay[g.site]<=g.formedDay))return false;
  if(!w.towns.every((t,i)=>t.danger===banditThreat(banditTownGroups(w,i)))||!validBanditObjectives(w,model))return false;
  for(const n of [...w.npcs,...dormantVisitors(w)]){const trip=w.npcs.includes(n)?npcBanditTrip(n):null,risk=n.banditRoadRisk;if(!trip){if(Object.hasOwn(n,'banditRoadRisk'))return false;continue;}if(!risk||risk.roadId!==trip.road.roadId||!validRoadRisk(risk,trip.road)||!(risk.triggered?integer(risk.banditId,1,b.nextId-1):!Object.hasOwn(risk,'banditId')))return false;if(risk.triggered){const group=b.groups.find(g=>g.id===risk.banditId);if(!banditRoadInterval(risk.roadId)||group&&!BANDIT_SITES[group.site].roads.includes(risk.roadId))return false;}}
  const trips=[w.playerActivity,w.playerRoad,w.activityResult].filter(t=>t?.risk);
  if(!trips.every(t=>t.risk.triggered?integer(t.risk.banditId,1,b.nextId-1):!Object.hasOwn(t.risk,'banditId')))return false;
  if(w.battle){const g=b.groups.find(g=>g.id===w.battle.banditId);if(!g)return false;if(w.battle.hunt){if(banditHuntEnabled(w)?!banditGroupAt(w,w.player,g.id)||banditKnownHere(w,w.player)!==g.id:!banditSiteTowns(BANDIT_SITES[g.site]).includes(w.player.loc))return false;}else if(w.playerRoad?.risk?.banditId!==g.id||!BANDIT_SITES[g.site].roads.includes(w.playerRoad.road.roadId))return false;}
  return true;
}
