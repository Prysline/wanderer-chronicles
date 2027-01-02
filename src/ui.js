// Text from the tables, ready for HTML.
function uiText(id,values){return esc(textOf(id,values));}
// The same with one variable already marked up.
function uiMarkup(id,values,key,html){return uiText(id,{...values,[key]:'\u0000'}).replace('\u0000',()=>html);}
function btn(text,action,disabled=false,cls=''){return `<button class="${cls}" onclick="${action}" ${disabled?'disabled':''}>${text}</button>`}function stat(n,v,sub=''){return `<div class="stat"><small>${n}</small><strong>${v}</strong>${sub}</div>`}
// Ongoing work (to-do) and contracts on offer (board) are separate sections; the person summary shows the same contract records.
function moneyText(value){return '<span class="money">'+esc(value)+' G</span>'}
function moneyMarkup(t){return esc(t).replace(/([+−-]?\d+) G/g,'<span class="money">$1 G</span>')}
function actionReasons(reasons){return reasons.length?'<div class="action-reason">'+esc(reasons.join(' · '))+'</div>':''}
function blockedReason(){return s.dead?textOf('ui.reason.dead'):s.battle?textOf('ui.reason.battle'):s.playerActivity?textOf('ui.reason.activity'):''}
// Shared reasons appear once; partial ones name the affected actions.
function groupedActionReasons(items){
  const groups=new Map();
  for(const {name,reasons} of items)for(const r of reasons)groups.set(r,[...(groups.get(r)??[]),name]);
  return actionReasons([...groups].map(([r,names])=>names.length===items.length?r:textOf('ui.reason.for',{names:names.join(textOf('list.separator')),reason:r})));
}
function townQuestReasons(q){
  if(blocked())return [blockedReason()];
  if(playerOutsideTown())return [textOf(s.playerLocal?'ui.quest.not-in-town':'ui.quest.on-road')];
  if(transportQuest(q)&&q.returning)return [];
  if(q.until<s.day)return [textOf('ui.quest.expired')];
  if(q.status==='open'){
    const reasons=s.quests.filter(playerTownQuest).length>=CONFIG.quest.activeMax?[textOf('ui.quest.full')]:[];
    if(!townQuestCapacityAvailable(q))reasons.push(textOf('ui.quest.no-space'));
    else if(!publicDeliveryOfferAvailable(q))reasons.push(textOf('ui.quest.changed'));
    else if(!canReserveTownQuest(q))reasons.push(textOf(demandProcurementEnabled()&&q.type==='delivery'?'ui.quest.no-budget-buyer':'ui.quest.no-budget'));return reasons;
  }
  const reasons=[];
  if(q.type==='delivery'&&!demandProcurementEnabled()&&s.player[inventory(q.g)]<q.qty)reasons.push('尚缺'+goods[q.g]+' ×'+(q.qty-s.player[inventory(q.g)]));
  if(s.v===6&&q.type==='delivery'&&s.towns[q.to].stock[q.g]+q.qty>reservedMarketCapacity(s,q.to,q.g,marketCap(q.g,q.to),q))reasons.push(textOf('ui.quest.stock-full'));
  if(q.type==='hunt'&&!q.done)reasons.push(textOf('ui.quest.not-killed'));
  if(q.to!==s.player.loc)reasons.push(textOf('ui.quest.not-there',{place:townId(q.to)}));
  return reasons;
}
function personalQuestReasons(q,n,need,item,mine){
  if(blocked())return [blockedReason()];
  if(q.until<s.day)return [textOf('ui.quest.expired')];
  const reasons=[];
  if(!personPair(n,s.player))reasons.push(textOf('ui.contract.not-met'));
  if(!need)reasons.push(textOf('ui.contract.need-gone'));
  if(mine){
    if(q.kind==='gear'&&!item)reasons.push(textOf('ui.contract.no-gear'));
    if(q.kind!=='gear'&&s.player[inventory(q.g)]<1)reasons.push(textOf('ui.contract.missing',{good:goodIds[q.g]}));
    if(!reasons.length&&!contractReady(q,s.player))reasons.push(textOf('ui.contract.not-ready'));
  }else{
    if(!contractOpenActor(n))reasons.push(textOf('ui.contract.issuer-closed'));
    if(n.gold-q.reward<contractBudgetReserve(q,n))reasons.push(textOf('ui.contract.issuer-poor'));
    if(personalQuests().filter(x=>x.carrier===s.player.id).length>=CONFIG.personQuest.playerMax)reasons.push(textOf('ui.contract.full'));
  }
  return reasons;
}
function contractRow(q,context='board'){
  const n=contractActor(q.issuer),p=s.player,active=q.carrier!==null,mine=q.carrier===p.id;
  if(!n)return '';
  const deadline=deadlineHint(q,'personal-'+context+'-'+q.id);
  const need=contractNeed(q,n),item=q.kind==='gear'?contractGearItem(q,p,need):null;
  const equipped=item&&Object.values(gearActorView(p).gear?.slots||{}).includes(item.id);
  const progress=q.kind==='gear'?textOf('ui.contract.min-durability',{n:need?String(need.min+1):'—'})+' · '+(item?textOf(equipped?'ui.contract.handover-worn':'ui.contract.handover',{id:String(item.id),now:String(item.durability),max:String(item.maxDurability)}):textOf('ui.contract.no-gear')):textOf('ui.contract.have',{n:String(p[inventory(q.g)])});
  const from=context==='person'?n.id:0,call=action=>"runContractUI("+q.id+",'"+action+"',"+from+")";
  const actions=mine?btn(uiText('ui.contract.deliver'),call('finish'),!contractReady(q,p)||blocked())+btn(uiText('ui.quest.give-up'),call('abandon'),blocked(),'alt'):
    !active?btn(uiText('ui.contract.accept'),call('accept'),!canAcceptContract(q,p)||blocked()):'';
  const reason=q.kind==='food'?(s.v===6&&personFoodDemand(n)?.urgent?'food-urgent':'food'):q.kind==='cargo'?'cargo':'gear';
  const status=mine?textOf('ui.contract.mine'):active?textOf('ui.contract.taken',{who:contractActor(q.carrier)?personText(contractActor(q.carrier)):textOf('ui.contract.someone')}):textOf('ui.contract.open');
  const reasons=mine||!active?personalQuestReasons(q,n,need,item,mine):[];
  return '<div class="personal-contract" data-contract-id="'+q.id+'"><div class="contract-line"><strong>'+esc(contractLabel(q))+'</strong><strong class="contract-pay">'+moneyText(q.reward)+'</strong></div><div class="contract-line"><span>'+(context==='board'?personName(n):esc(personText(n)))+' · '+esc(roleText(n))+'</span><span>'+deadline+'</span></div><small>'+uiText('ui.contract.at',{place:contractPlace(n)})+' · '+esc(status)+(mine?' · '+contractEtaMarkup(n):'')+' · '+esc(progress)+(s.v===6&&!active&&q.firstPosted!=null?' · '+uiText('ui.contract.waited',{n:s.day-q.firstPosted}):'')+'</small><details><summary>'+uiText('ui.contract.detail')+'</summary><small>'+esc(joinSentences(textOf('ui.contract.need-'+reason),q.kind==='gear'&&textOf('ui.contract.need-gear-note')))+'</small></details>'+actionReasons(reasons)+(actions?'<div class="actions">'+actions+'</div>':'')+'</div>';
}
function personContractsMarkup(n){
  if(!CONFIG.personQuest.enabled||!s.npcs.includes(n))return '';
  const qs=personalQuests().filter(q=>q.issuer===n.id);
  if(!qs.length)return '';
  return '<div class="person-contracts"><h3>'+uiText('ui.contract.title')+'</h3>'+qs.map(q=>contractRow(q,'person')).join('')+'</div>';
}
function localPersonalQuests(){return personalQuests().filter(q=>q.carrier===null&&q.until>=s.day&&(()=>{const n=contractActor(q.issuer);return n&&(sameTownPosition(s,n,s.player)||sameSitePosition(s,n,s.player)||openRoadPair(n,s.player));})())}
// Each kind of ongoing work is one part; custom orders will join as another part.
function todoMarkup(active){
  const mine=CONFIG.personQuest.enabled?personalQuests().filter(q=>q.carrier===s.player.id):[];
  const orders=customOrderEnabled()?ordersBy(s,s.player.id):[];
  const rental=rentalOf(s.player);
  const parts=[
    active.length?'<h4>'+esc(textOf('ui.todo.town',{count:active.length,max:CONFIG.quest.activeMax}))+'</h4>'+active.map(quest).join(''):'',
    mine.length?'<h4>'+esc(textOf('ui.todo.personal',{count:mine.length,max:CONFIG.personQuest.playerMax}))+'</h4>'+mine.map(q=>contractRow(q)).join(''):'',
    orders.length?'<h4>'+esc(textOf('ui.todo.orders',{count:orders.length,max:CONFIG.customOrder.maxOpen}))+'</h4>'+orders.map(orderTodoRow).join(''):'',
    rental?'<h4>'+uiText('ui.todo.rental')+'</h4><div class="custom-order" id="todo-rental"><div class="contract-line"><strong>'+uiText('ui.station.row',{place:townId(rental.town),station:rental.kind})+'</strong></div><small>'+rentalTimeText(rental)+'</small></div>':''
  ].filter(Boolean);
  return foldSection('todo','todo',esc(textOf('ui.todo.title',{count:active.length+mine.length+orders.length+Number(!!rental)})),parts.join('')||'<small>'+esc(textOf('ui.todo.empty'))+'</small>');
}
function rentalTimeText(r){return uiText('ui.station.left',{time:worldTimeLabel(r.until),left:durationText(r.until-s.worldMinute)});}
// Only what the player can tell from where they are (orderSeen). Collecting is in the market window.
function orderStateText(w,o){
  const seen=orderSeen(w,o);
  if(seen==='making')return textOf('ui.order.making',{day:o.ready});
  if(seen==='ready')return textOf('ui.order.ready',{day:o.until,left:o.until-w.day+1});
  if(seen==='sold')return textOf('ui.order.sold',{day:o.sold});
  if(seen==='unknown')return textOf('ui.order.unknown',{place:townId(o.town)});
  return textOf('ui.order.'+seen);
}
function orderTodoRow(o){
  const name=textOf('ui.order.row',{place:townId(o.town),gear:o.type,item:o.id});
  return '<div class="custom-order" data-order-id="'+o.id+'"><div class="contract-line"><strong>'+esc(name)+'</strong></div><small>'+esc(orderStateText(s,o))+'</small></div>';
}
// Contracts that can be taken here. Only the town page shows them.
function questBoardMarkup(open){
  const town='<h4>'+esc(textOf('ui.board.town'))+'</h4>'+(open.map(quest).join('')||'<small>'+esc(textOf('ui.board.town-empty'))+'</small>');
  if(!CONFIG.personQuest.enabled)return foldSection('quests','quest-board',esc(textOf('ui.board.title-town',{count:open.length})),town);
  const local=localPersonalQuests(),title=textOf('ui.board.title',{town:open.length,personal:local.length});
  const personal='<h4>'+esc(textOf('ui.board.personal'))+'</h4>'+(local.map(q=>contractRow(q)).join('')||'<small>'+esc(textOf('ui.board.personal-empty'))+'</small>');
  return foldSection('quests','quest-board',esc(title),town+personal);
}
function runContractUI(id,action,issuer){
  if(action==='abandon'&&!askConfirm(textOf('ui.confirm.drop-personal')))return false;
  const view=issuer?capturePersonUI():null;
  if(!playerContractAction(id,action))return false;
  if(issuer&&contractActor(issuer)){openPerson(issuer);restorePersonUI(view)}
  return true;
}
// Shared presentation-only elapsed time. Input and simulation stay in integer minutes.
function durationText(minutes){
  if(!Number.isSafeInteger(minutes)||minutes<0)return textOf('duration.unknown');
  const days=Math.floor(minutes/MINUTES_PER_DAY),hours=Math.floor(minutes%MINUTES_PER_DAY/60),rest=minutes%60;
  return [days?textOf('duration.days',{n:days}):'',hours?textOf('duration.hours',{n:hours}):'',rest||!days&&!hours?textOf('duration.minutes',{n:rest}):''].filter(Boolean).join(' ');
}
function roadTimeText(roads){return minuteNpcEnabled()?durationText(roads*lifeConfig.roadMinutes):roads+' 日'}
function deliveryDistance(to){
  if(!minuteNpcEnabled()){const days=roadDistance(s.player.loc,to);return days===0?textOf('ui.distance.arrived'):'距交付地 '+roadTimeText(days);}
  const pos=actorPosition(s,s.player);
  if(pos.kind==='town'&&pos.town===to)return textOf('ui.distance.arrived');
  const eta=roadActorEta(s.player,to);
  return Number.isFinite(eta)?textOf('ui.distance.about',{time:durationText(eta)}):textOf('ui.distance.none');
}
function contractDistance(n){
  if(!minuteNpcEnabled())return deliveryDistance(n.loc);
  if(sameTownPosition(s,s.player,n)||sameSitePosition(s,s.player,n)||openRoadPair(s.player,n))return textOf('ui.distance.met');
  if(n.npcLocal)return textOf('ui.distance.wild');
  if(n.npcActivity?.roadStop)return textOf('ui.distance.road-stop');
  const trip=n.npcActivity?.kind==='travel'?n.npcActivity:null;
  if(!trip)return deliveryDistance(n.loc);
  const eta=roadActorEta(s.player,trip.to);
  return Number.isFinite(eta)?textOf('ui.distance.moving',{time:durationText(eta)}):textOf('ui.distance.none');
}
function contractPlace(n){
  if(n.npcLocal)return playerSees(n)?placeName(n.npcLocal.placeId):textOf('ui.distance.in-wild');
  return npcInTransit(n)?textOf(n.npcActivity.roadStop?'ui.distance.gathering':'place.moving',{place:roadRouteLabel(n.npcActivity.roadStop??n.npcActivity)}):townName(n.loc);
}
// A distant raid looks like any other search, so it does not give away a hideout.
// Neither does mining give away the mine: on the road towards it, too, the trip reads as a search.
function npcActionText(n){return actionText(['prepare-hunt','mine-iron'].includes(n.action.id)&&!playerSees(n)?{id:'explore'}:n.action.goal==='mine-iron'?{...n.action,goal:'explore'}:n.action);}
function deliveryEtaMarkup(to){return '<span data-delivery-town="'+to+'">'+esc(deliveryDistance(to))+'</span>';}
function contractEtaMarkup(n){return '<span data-delivery-person="'+n.id+'">'+esc(contractDistance(n))+'</span>';}
function procurementActions(q,reasons){
  if(transportQuest(q))return btn(uiText('ui.quest.accept-transport'),`accept(${q.id})`,!!reasons.length);
  const cost=playerProcurementCost(q),own=s.player[inventory(q.g)]>=q.qty;
  return btn(cost===null?uiText('ui.quest.accept-buy-none'):uiText('ui.quest.accept-buy',{cost}),`accept(${q.id})`,!!reasons.length||cost===null||s.player.gold<cost)+btn(uiText('ui.quest.accept-own'),`accept(${q.id},true)`,!!reasons.length||!own,'alt');
}
function quest(q){const active=q.status==='active',reasons=townQuestReasons(q);return `<div class="quest" data-town-quest-id="${q.id}"><strong>${questName(q)}</strong><div class="muted">${q.type==='delivery'?(transportQuest(q)||demandProcurementEnabled()?uiText('ui.quest.cargo-'+(transportQuest(q)?'client':active?'locked':'choice'),{good:goodIds[q.g],qty:q.qty}):goods[q.g]+' ×'+q.qty+'（自備）')+' · '+(active?deliveryEtaMarkup(q.to):uiText('ui.quest.shortest',{time:roadTimeText(roadDistance(q.from,q.to))}))+' · ':''}${moneyText(q.reward)} · ${questDateHint(q)} ${q.done?'· '+uiText('ui.quest.killed'):''}</div>${transportQuest(q)?'<div class="muted">'+(q.returning?uiText('ui.quest.client-return',{place:townId(q.to)}):uiText('ui.quest.client-'+(postedOffer(q)?'reserved':q.heldCargo===q.qty?'paid':'expected'),{place:townId(q.to),cost:q.heldCargo===q.qty?q.goodsCost:transportPurchaseCost(q)??q.goodsCost,fee:q.reward}))+'</div>':demandProcurementEnabled()&&q.type==='delivery'?'<div class="muted">'+uiText(active?'ui.quest.payer':'ui.quest.payer-open',{place:townId(q.to),cost:q.unitReward*q.qty,fee:q.transportReward})+'</div>':''}${banditClueText(q)?'<div class="muted">'+esc(banditClueText(q))+'</div>':''}${actionReasons(reasons)}<div class="actions">${active?(transportQuest(q)&&q.returning?btn(uiText('ui.quest.return'),`complete(${q.id})`,!!reasons.length):btn(uiText('ui.quest.deliver'),`complete(${q.id})`,!!reasons.length)+btn(uiText('ui.quest.give-up'),`abandonTown(${q.id})`,blocked()||q.until<s.day,'alt')):demandProcurementEnabled()&&q.type==='delivery'?procurementActions(q,reasons):btn(uiText('ui.quest.accept'),`accept(${q.id})`,!!reasons.length)}</div></div>`}
// Date hints are presentation-only; all dates and countdowns derive from the current journey.
function dateHint(label,detail,id,urgent=false){
  const tipId='date-tip-'+id;
  return '<span class="date-hint" onpointerenter="dateHintEnter(event)" onpointerleave="dateHintLeave(event)"><button type="button" class="date-hint-trigger'+(urgent?' alert':'')+'" aria-describedby="'+tipId+'" aria-expanded="false" onfocus="showDateHint(this)" onblur="hideDateHint(this)" onclick="showDateHint(this)">'+esc(label)+'</button><span id="'+tipId+'" class="date-hint-popup" role="tooltip" popover="manual" hidden>'+esc(detail)+'</span></span>';
}
function deadlineHint(q,id){
  const days=q.until-s.day;
  return dateHint(days>0?textOf('ui.date.left',{n:days}):textOf(days===0?'ui.date.today':'ui.date.over'),textOf('ui.date.until',{day:q.until}),id,days<=1);
}
function questDateHint(q){return deadlineHint(q,'quest-'+q.id);}
function visitorDateHint(n,context){
  const days=n.visitorUntil-s.day;
  if(days<=0&&contractActorHeld(n.id))return dateHint(textOf('ui.visitor.held'),textOf(npcPublicDelivery(s,n.id)?'ui.visitor.held-public':'ui.visitor.held-personal',{day:n.visitorUntil}),'visitor-'+context+'-'+n.id,true);
  return dateHint(days>1?textOf('ui.visitor.days',{n:days}):textOf(days===1?'ui.visitor.tomorrow':'ui.visitor.today'),textOf('ui.visitor.until',{day:n.visitorUntil}),'visitor-'+context+'-'+n.id,days<=1);
}
function hideDateHint(trigger){
  const tip=trigger?.nextElementSibling;
  if(!tip||tip.hidden)return;
  if(typeof tip.hidePopover==='function'&&tip.matches(':popover-open'))tip.hidePopover();
  tip.hidden=true;trigger.setAttribute('aria-expanded','false');
}
function closeDateHints(except=null){
  document.querySelectorAll('.date-hint-trigger[aria-expanded="true"]').forEach(t=>{if(t!==except)hideDateHint(t)});
}
function showDateHint(trigger){
  const tip=trigger?.nextElementSibling;
  if(!tip)return;
  closeDateHints(trigger);
  tip.hidden=false;
  // Native top layer avoids clipping in narrow panels and the modal. The fixed-position
  // fallback also supports older browsers without the Popover API.
  if(typeof tip.showPopover==='function'&&!tip.matches(':popover-open'))tip.showPopover();
  trigger.setAttribute('aria-expanded','true');
  positionDateHint(trigger);
}
function positionDateHint(trigger){
  const tip=trigger.nextElementSibling;
  if(!tip||tip.hidden)return;
  const r=trigger.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
  // Scroll events can arrive after pointerenter (including browser auto-scroll
  // before a hover). Keep an in-view anchor open and reposition the top layer.
  if(!trigger.getClientRects().length||r.bottom<=0||r.top>=window.innerHeight||
    r.right<=0||r.left>=window.innerWidth){hideDateHint(trigger);return}
  const left=Math.max(4,Math.min(r.left,window.innerWidth-w-4));
  const top=Math.max(4,Math.min(r.bottom+h<=window.innerHeight-4?r.bottom:r.top-h,window.innerHeight-h-4));
  tip.style.left=left+'px';tip.style.top=top+'px';
}
function repositionDateHints(){
  document.querySelectorAll('.date-hint-trigger[aria-expanded="true"]').forEach(positionDateHint);
}
function dateHintEnter(e){if(e.pointerType==='mouse')showDateHint(e.currentTarget.firstElementChild)}
function dateHintLeave(e){const t=e.currentTarget.firstElementChild;if(e.pointerType==='mouse'&&document.activeElement!==t)hideDateHint(t)}
if(typeof document.addEventListener==='function'){
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest?.('.date-hint'))closeDateHints();
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&document.querySelector('.date-hint-trigger[aria-expanded="true"]')){
      closeDateHints();e.preventDefault();e.stopPropagation();
    }
  },true);
  document.addEventListener('scroll',repositionDateHints,true);
  window.addEventListener('resize',repositionDateHints);
}

// Drawing coordinates only. Distances, time and access always come from the rules.
const MAP_TOWNS=[[150,215],[360,125],[360,330],[650,220],[640,78]];
const MAP_PLACES={woodland:[292,205],stream:[300,278],riverbank:[545,140],cave:[440,222],'cave-inner':[505,262],'abandoned-mine':[725,140]};
function mapArc(a,b,bend){return [a,[(a[0]+b[0])/2+(b[1]-a[1])*bend,(a[1]+b[1])/2-(b[0]-a[0])*bend],b];}
function mapArcPoint([a,c,b],f){return [0,1].map(i=>(1-f)*(1-f)*a[i]+2*f*(1-f)*c[i]+f*f*b[i]);}
function mapArcPath([a,c,b]){return 'M'+a+'Q'+c+' '+b;}
function mapRoadArc(r){return mapArc(MAP_TOWNS[r.a],MAP_TOWNS[r.b],.07);}
function mapEndpoint(e){
  if(e.kind==='road'){const r=roadById(e.roadId);return mapArcPoint(mapRoadArc(r),e.distance/r.length);}
  const p=placeById(e.placeId);return p.kind==='town'?MAP_TOWNS[p.town]:MAP_PLACES[p.id];
}
function mapLinkArc(l){return mapArc(mapEndpoint(l.a),mapEndpoint(l.b),.14);}
function mapPosition(p){
  if(p.kind==='path'){const l=localLinkById(p.roadId);return mapArcPoint(mapLinkArc(l),p.distance/l.length);}
  return mapEndpoint(p);
}
// Decoration is fixed and never reflects places the traveller has not found.
const mapScenery=(()=>{
  let seed=77,g='';const rnd=()=>(seed=seed*16807%2147483647)/2147483647,n=v=>v.toFixed(1);
  const path=(d,extra='')=>'<path d="'+d+'"'+extra+'/>';
  const hill=(x,y,k)=>path('M'+n(x-14*k)+' '+n(y)+'Q'+n(x-5*k)+' '+n(y-20*k)+' '+n(x)+' '+n(y-22*k)+'Q'+n(x+7*k)+' '+n(y-16*k)+' '+n(x+15*k)+' '+n(y),' class="map-hill"')+path('M'+n(x+2*k)+' '+n(y-18*k)+'L'+n(x+6*k)+' '+n(y-5*k)+'M'+n(x+6*k)+' '+n(y-13*k)+'L'+n(x+10*k)+' '+n(y-3*k),' class="map-shade"');
  const tree=(x,y)=>path('M'+n(x)+' '+n(y)+'v-6M'+n(x-5)+' '+n(y-5)+'L'+n(x)+' '+n(y-17)+'L'+n(x+5)+' '+n(y-5)+'Z',' class="map-tree"');
  for(const x of [0,8])g+=path('M590 -60Q520 60 440 90T345 150T235 190Q180 260 235 300T190 480',' class="map-river" transform="translate('+x+')"');
  for(let i=0;i<16;i++)g+=hill(440+rnd()*330,20+rnd()*24+i*.6,.8+rnd()*.4);
  for(let i=0;i<7;i++)g+=hill(722+rnd()*50,205+i*20,.9);
  for(let i=0;i<32;i++)g+=tree(405+rnd()*150,352+rnd()*56);
  for(let i=0;i<15;i++)g+=tree(40+rnd()*110,305+rnd()*80);
  for(let i=0;i<11;i++)g+=tree(200+rnd()*80,45+rnd()*45);
  return '<g aria-hidden="true">'+g+'</g>';
})();
const mapTownMark='<path class="map-mark" d="M-13 7v-12l7-7 7 7v12M1 7v-19l5-6 5 6v19Z"/>';
// Every target runs the same action as its text button; null means the map offers no move there.
function mapTargets(){
  const targets={},add=(key,name,action)=>{targets[key]={name,action};};
  if(blocked())return targets;
  const key=e=>e.kind==='road'?null:e.placeId,links=list=>{
    for(const l of list)add(key(l.to)??'entry-'+l.id,endpointName(l.to),"enterLocalJourney('"+l.id+"')");
  };
  const routes=s.player.placeKnowledge?.routes??[],local=s.playerLocal?.path,t=playerTrip();
  if(local){
    const l=localLinkById(local.roadId),ahead=local.direction===1?l.b:l.a,behind=local.direction===1?l.a:l.b;
    add(key(ahead)??'entry-'+l.id,endpointName(ahead),'continueLocalJourney()');
    if(localRemaining(localTurn(local)))add(key(behind)??'entry-'+l.id,endpointName(behind),'if(turnLocalJourney())continueLocalJourney()');
  }else if(s.playerLocal)links(knownLocalConnections(actorPlacePosition(s,s.player),routes));
  else if(t){
    const r=roadById(t.road.roadId),back=t.to===r.a?r.b:r.a;
    add('town-'+t.to,townName(t.to),'continueRoadTrip()');
    add('town-'+back,townName(back),'if(turnRoadTrip())continueRoadTrip()');
    for(const e of knownRoadEntrances(t))if(e.distance!==t.road.distance)for(const k of ['entry-'+e.id,key(e.to)])add(k,entranceName(e.id),"if(approachRoadEntrance('"+e.id+"'))playLifeActivity()");
    links(knownLocalConnections(actorPlacePosition(s,s.player),routes));
  }else{
    for(const i of adj(s.player.loc))add('town-'+i,townName(i),(minuteNpcEnabled()?'openRoadDeparture(':'travel(')+i+')');
    for(const e of townRoadEntrances())for(const k of ['entry-'+e.id,key(e.to)])add(k,entranceName(e.id),'openRoadDeparture('+e.town+",'"+e.id+"')");
    links(knownLocalConnections(actorPlacePosition(s,s.player),routes));
  }
  return targets;
}
// A known point without a direct way still answers: it shows the known way there, stop by stop.
let mapAsk=null;
function mapAskRoute(key){mapAsk={key,journey:s,at:JSON.stringify(actorPlacePosition(s,s.player))};roadSetup=null;render();}
function mapPointName(key){
  if(key.startsWith('entry-'))return entranceName(key.slice(6));
  return placeText(key);
}
function knownRouteTo(target){
  const links=(s.player.placeKnowledge?.routes??[]).map(localLinkById).filter(Boolean),p=actorPlacePosition(s,s.player);
  const entries=links.map(l=>({key:'entry-'+l.id,at:[l.a,l.b].find(e=>e.kind==='road')})).filter(e=>e.at);
  const end=(l,e)=>e.kind==='road'?'entry-'+l.id:e.placeId;
  const onRoad=(id,at)=>{
    const r=roadById(id);
    return [['town-'+r.a,at],['town-'+r.b,r.length-at],...entries.filter(e=>e.at.roadId===id).map(e=>[e.key,Math.abs(e.at.distance-at)])];
  };
  const next=key=>[...links.flatMap(l=>{const a=end(l,l.a),b=end(l,l.b);return a===key?[[b,l.length]]:b===key?[[a,l.length]]:[];}),
    ...(key.startsWith('entry-')?entries.filter(e=>e.key===key).flatMap(e=>onRoad(e.at.roadId,e.at.distance)):
      key.startsWith('town-')?roadProfiles.filter(r=>'town-'+r.a===key||'town-'+r.b===key).flatMap(r=>onRoad(r.id,'town-'+r.a===key?0:r.length)):[])];
  const l=p.kind==='path'?localLinkById(p.roadId):null;
  const first=p.kind==='place'?next(p.placeId):p.kind==='road'?onRoad(p.roadId,p.distance):[[end(l,l.a),p.distance],[end(l,l.b),l.length-p.distance]];
  const queue=first.map(([key,length])=>({key,length,stops:length?[key]:[]})),seen=new Set();
  while(queue.length){
    queue.sort((a,b)=>a.length-b.length||a.stops.length-b.stops.length);
    const c=queue.shift();if(c.key===target)return c.stops;
    if(seen.has(c.key))continue;seen.add(c.key);
    for(const [key,length] of next(c.key))if(!seen.has(key))queue.push({key,length:c.length+length,stops:[...c.stops,key]});
  }
  return null;
}
function mapRouteMarkup(){
  if(!mapAsk||mapAsk.journey!==s||blocked()||mapAsk.at!==JSON.stringify(actorPlacePosition(s,s.player)))return '';
  const stops=knownRouteTo(mapAsk.key),name='<strong>'+esc(mapPointName(mapAsk.key))+'</strong>';
  if(stops&&!stops.length)return '<p id="map-route" role="status">'+uiMarkup('ui.map.here',{},'place',name)+'</p>';
  return '<p id="map-route" role="status">'+(stops?uiMarkup('ui.map.route',{route:stops.map(mapPointName).join(' → ')},'place',name):uiMarkup('ui.map.no-route',{},'place',name))+'</p>';
}
function mapKey(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();e.currentTarget.dispatchEvent(new MouseEvent('click',{bubbles:true}));}}
// Outside a town the map closes in on the traveller; the frame depends only on the known position.
// The traveller may still ask for the whole map; that choice is UI-only and not saved.
let mapWhole=false;
function mapHasCloseUp(){const trip=playerTrip();return !!(s.playerLocal||s.playerRoad&&trip&&knownRoadEntrances(trip).length);}
function toggleMapWhole(){mapWhole=!mapWhole;render();}
function mapHeading(){
  if(!mapHasCloseUp())return '<h2>'+uiText('ui.map.world')+'</h2>';
  return '<div class="map-heading"><h2>'+uiText(mapWhole?'ui.map.world':'ui.map.near')+'</h2>'+btn(uiText(mapWhole?'ui.map.zoom-in':'ui.map.zoom-out'),'toggleMapWhole()',false,'alt')+'</div>';
}
function mapFrame(point){
  if(mapWhole||!mapHasCloseUp())return {zoom:false,frame:[20,0,770,430]};
  const path=s.playerLocal?.path,c=path?mapArcPoint(mapLinkArc(localLinkById(path.roadId)),.5):point,w=470,h=262;
  return {zoom:true,frame:[clamp(c[0]-w/2,20,790-w),clamp(c[1]+22-h/2,0,430-h),w,h].map(v=>Math.round(v))};
}
// Names in letters run long, so each takes the freest side of its mark: below, above, right or left.
// Sizes are those of the narrowest phone, in map units. Chinese names keep their fixed place.
function mapLabelSpots(items,[left,top,width,height],k){
  const seen=items.filter(([,[x,y]])=>x>=left&&x<=left+width&&y>=top&&y<=top+height),spots={};
  const taken=seen.map(([,[x,y]])=>[x-13*k,y-13*k,x+13*k,y+13*k]);
  for(const [key,[x,y],label,below] of seen){
    if(!/^[ -~]+$/.test(label))continue;
    const half=label.length*8.5,centre=(clamp(x,left+half*k,left+width-half*k)-x)/k;
    const choices=[[centre,below],[centre,-22],[half+20,9],[-half-20,9]].map(([dx,dy])=>{
      const box=[x+(dx-half)*k,y+(dy-24)*k,x+(dx+half)*k,y+(dy+6)*k];
      const over=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
      const size=(box[2]-box[0])*(box[3]-box[1]);
      return {spot:[dx,dy],box,cost:taken.reduce((n,b)=>n+over(box,b),0)+2*(size-over(box,[left,top,left+width,top+height]))};
    });
    const best=choices.reduce((a,b)=>b.cost<a.cost?b:a);
    spots[key]=best.spot;taken.push(best.box);
  }
  return spots;
}
function map(){
  const p=actorPlacePosition(s,s.player),point=mapPosition(p),{zoom,frame}=mapFrame(point),k=zoom?.62:1,targets=mapTargets(),known=s.player.placeKnowledge;
  const places=Object.entries(known?.places??{}).filter(([id,v])=>v.located&&MAP_PLACES[id]);
  const labels=mapLabelSpots([...towns.map((t,i)=>['town-'+i,MAP_TOWNS[i],townName(i),45]),...places.map(([id])=>[id,MAP_PLACES[id],placeName(id),36])],frame,k);
  const node=(key,[x,y],cls,mark,label,here)=>{
    const outside=x<frame[0]||x>frame[0]+frame[2]||y<frame[1]||y>frame[1]+frame[3];if(outside&&!targets[key])return '';
    const to=targets[key],ask=!to&&!here&&!blocked(),half=label.length*17*k,free=labels[key];
    // Keep a name readable when its mark sits close to the edge of the frame.
    const shift=outside?0:(clamp(x,frame[0]+half,frame[0]+frame[2]-half)-x)/k,above=y+50*k>frame[1]+frame[3];
    const dx=free?free[0]:shift,dy=free?free[1]:above?-22:cls==='town'?45:36;
    return '<g class="map-node '+cls+(here?' here':'')+(to?' reachable':'')+(ask?' asking':'')+(roadSetup&&key===(roadSetup.entry?'entry-'+roadSetup.entry:'town-'+roadSetup.to)?' chosen':'')+'" data-map="'+key+'" transform="translate('+x.toFixed(1)+' '+y.toFixed(1)+') scale('+k+')"'+
      (to?' role="button" tabindex="0" aria-label="'+uiText('ui.map.go',{place:to.name})+'" onclick="'+to.action+'" onkeydown="mapKey(event)"':ask?' role="button" tabindex="0" aria-label="'+uiText(cls==='entry'&&x===point[0]&&y===point[1]?'ui.map.look':'ui.map.ask',{place:mapPointName(key)})+'" onclick="mapAskRoute(\''+key+'\')" onkeydown="mapKey(event)"':'')+'><circle class="map-hit" r="'+(cls==='entry'?36:48)+'"/><circle class="map-ring" r="'+(cls==='entry'?13:25)+'"/>'+mark+(label?'<text x="'+dx.toFixed(1)+'" y="'+dy+'" text-anchor="middle">'+esc(label)+'</text>':'')+'</g>';
  };
  const links=(known?.routes??[]).map(localLinkById).filter(Boolean);
  return '<svg id="road-map" class="'+(zoom?'zoom':'')+'" viewBox="'+frame.join(' ')+'" role="group" aria-label="'+uiText(zoom?'ui.map.near':'ui.map.world')+'">'+mapScenery+
    '<g aria-hidden="true">'+roadProfiles.map(r=>'<path class="map-road'+(roadSetup&&roadBetween(s.player.loc,roadSetup.to)===r||p.kind==='road'&&p.roadId===r.id?' chosen':'')+'" d="'+mapArcPath(mapRoadArc(r))+'"/>').join('')+
    links.map(l=>'<path class="map-trail" d="'+mapArcPath(mapLinkArc(l))+'"/>').join('')+'</g>'+
    links.flatMap(l=>[l.a,l.b].filter(e=>e.kind==='road').map(e=>node('entry-'+l.id,mapEndpoint(e),'entry','<circle class="map-mark" r="5"/>','',false))).join('')+
    places.map(([id,v])=>node(id,MAP_PLACES[id],'site'+(v.visited?'':' unvisited'),'<path class="map-mark" d="M-10 0L0-12L10 0L0 12Z"/>',placeName(id),p.kind==='place'&&p.placeId===id)).join('')+
    towns.map((t,i)=>node('town-'+i,MAP_TOWNS[i],'town',mapTownMark,townName(i),p.kind==='place'&&p.placeId==='town-'+i)).join('')+
    (p.kind==='place'?'':'<circle id="road-player-dot" cx="'+point[0].toFixed(1)+'" cy="'+point[1].toFixed(1)+'" r="'+(zoom?5.5:9)+'"><title>'+uiText('ui.map.you')+'</title></circle>')+'</svg>';
}
function roadModeText(mode){return textOf('ui.road.mode-'+mode);}
function roadContactText(mode){return textOf('ui.road.contact-'+mode);}
function roadLeftText(units){return (units/ROAD_UNIT).toFixed(1);}
function roadRouteLabel(t){const r=roadById(t.road.roadId);return placeName(townId(t.to===r.a?r.b:r.a))+' → '+(t.entryTarget?entranceName(t.entryTarget):placeName(townId(t.to)));}
function roadArrivalMarkup(t){
  const p=t.road,eta=roadLegMinutes(t),l=roadLeg(t);
  return '<small>'+esc(roadModeText(p.mode))+(p.resting?' · '+uiText('ui.road.resting'):'')+' · '+uiText('ui.road.arrive',{time:worldTimeLabel(s.worldMinute+eta)})+'<span class="wide-only"> · '+uiText('ui.road.left',{left:roadLeftText(roadRemaining(l.road,l.route))})+'</span></small>';
}
function roadPositionSummary(t){
  const p=t.road,l=roadLeg(t),r=l.route,remaining=roadRemaining(l.road,r),eta=roadLegMinutes(t);
  return [roadModeText(p.mode),...(p.resting?[textOf('ui.road.resting')]:[]),textOf('ui.road.left-of',{left:roadLeftText(remaining),length:String(r.length/ROAD_UNIT)}),textOf('ui.road.about',{time:durationText(eta)}),textOf('ui.road.arrive',{time:worldTimeLabel(s.worldMinute+eta)})].join(' · ');
}
function roadSelect(label,values,selected,nameOfValue,action,disabled=false){return '<label>'+label+'<select aria-label="'+label+'" onchange="if('+action+'(this.value)===false)render()" '+(disabled?'disabled':'')+'>'+values.map(v=>'<option value="'+v+'" '+(v===selected?'selected':'')+'>'+esc(nameOfValue(v))+'</option>').join('')+'</select></label>';}
const ROAD_PREF_KEY='wanderer_road_pref_v1';
let roadPrefCache={mode:'steady',contact:'passive'};
function readRoadPreference(){
  let p=roadPrefCache;
  try{const saved=JSON.parse(localStorage.getItem(ROAD_PREF_KEY));if(saved&&typeof saved==='object'&&!Array.isArray(saved))p=saved;}catch(e){}
  return {mode:ROAD_MODES.includes(p.mode)?p.mode:'steady',contact:ROAD_CONTACT_MODES.includes(p.contact)?p.contact:'passive'};
}
function rememberRoadPreference(patch){
  roadPrefCache={...readRoadPreference(),...patch};
  try{localStorage.setItem(ROAD_PREF_KEY,JSON.stringify(roadPrefCache));}catch(e){}
}
function chooseRoadMode(v){
  if(!changeRoadMode(v))return false;
  // A carriage cannot be hired out on the road, so a change made there must not drop that preference.
  if(readRoadPreference().mode!=='carriage')rememberRoadPreference({mode:v});
  return true;
}
function chooseRoadContact(v){
  if(!setRoadContactMode(v))return false;
  rememberRoadPreference({contact:v});return true;
}
function openRoadDeparture(i,entry=null){
  if(townBlocked()||!adj(s.player.loc).includes(i)||entry&&!townRoadEntrances().some(e=>e.id===entry&&e.town===i))return false;
  mapAsk=null;
  if(!minuteNpcEnabled()){travel(i);return true;}
  const prefs=readRoadPreference(),r=roadBetween(s.player.loc,i),fallback=prefs.mode==='carriage'&&!r.carriage;
  roadSetup={to:i,entry,mode:fallback?'steady':prefs.mode,contact:prefs.contact,fallback};render();
  document.querySelector?.('#road-navigation .road-setup')?.scrollIntoView?.({block:'nearest'});return true;
}
function roadSetupMode(v){if(roadSetup&&ROAD_MODES.includes(v)){roadSetup.mode=v;roadSetup.fallback=false;render();}}
function roadSetupContact(v){if(roadSetup&&ROAD_CONTACT_MODES.includes(v)){roadSetup.contact=v;render();}}
function cancelRoadSetup(){roadSetup=null;render();}
function confirmRoadDeparture(){
  const t=roadSetup;if(!t)return false;
  if(startLifeActivity('travel',lifeConfig.roadMinutes,{mode:'time'},t.to,t.mode,t.contact,null,null,t.entry)){rememberRoadPreference({mode:t.mode,contact:t.contact});roadSetup=null;playLifeActivity();return true;}
  return false;
}
function roadSetupMarkup(){
  const t=roadSetup;if(!t||townBlocked()||!adj(s.player.loc).includes(t.to))return '';
  const r=roadBetween(s.player.loc,t.to),trip={road:roadDeparture(s.player.loc,t.to,t.mode),...(t.entry?{entryTarget:t.entry}:{})},eta=roadLegMinutes(trip),fee=t.mode==='carriage'?roadFare(r.length):0;
  return '<div class="road-setup" aria-label="'+uiText('ui.road.setup')+'"><strong>'+uiText('ui.road.setup-title',{place:t.entry?entranceName(t.entry):townName(t.to)})+'</strong><div class="road-fields">'+roadSelect(uiText('ui.road.mode'),ROAD_MODES.filter(v=>v!=='carriage'||r.carriage),t.mode,roadModeText,'roadSetupMode')+roadSelect(uiText('ui.road.contact'),ROAD_CONTACT_MODES,t.contact,roadContactText,'roadSetupContact')+'</div><small>'+uiText('ui.road.length',{length:String(roadLeg(trip).route.length/ROAD_UNIT)})+' · '+uiText('ui.road.about',{time:durationText(eta)})+' · '+uiText('ui.road.arrive-guess',{time:worldTimeLabel(s.worldMinute+eta)})+' · '+moneyMarkup(textOf('ui.road.fare',{fee}))+'</small><small>'+esc(joinSentences(t.entry&&textOf('ui.road.note-entrance'),t.entry&&fee&&textOf('ui.road.note-fare'),textOf('ui.road.note-risk')))+'</small>'+actionReasons([...(t.fallback?[textOf('ui.road.no-carriage')]:[]),...(fee>s.player.gold?[textOf('ui.road.no-fare')]:[])])+'<div class="actions">'+btn(uiText('ui.road.depart'),'confirmRoadDeparture()',fee>s.player.gold)+btn(uiText('ui.dialog.no'),'cancelRoadSetup()',false,'alt')+'</div></div>';
}
function localConnectionButtons(){
  if(!s.player.placeKnowledge||blocked())return '';
  const links=knownLocalConnections(actorPlacePosition(s,s.player),s.player.placeKnowledge.routes);
  return links.length?'<div class="actions">'+links.map(l=>btn(uiText('ui.road.go',{place:endpointName(l.to)}),"enterLocalJourney('"+l.id+"')")).join('')+'</div>':'';
}
function localNavigationMarkup(){
  const l=s.playerLocal,p=l.path;
  if(!p)return '<div class="road-setup"><strong>'+esc(playerLocalLabel())+'</strong>'+localConnectionButtons()+'<small>'+uiText('ui.road.local-note')+'</small></div>';
  const link=localLinkById(p.roadId),[behind,ahead]=p.direction===1?[link.a,link.b]:[link.b,link.a];
  return '<div class="road-setup"><strong>'+esc(playerLocalLabel())+'</strong><small>'+uiText('ui.road.left',{left:roadLeftText(localRemaining(p))})+'</small>'+
    (s.playerActivity?'':'<div class="actions">'+btn(uiText('ui.road.go-on',{place:endpointName(ahead)}),'continueLocalJourney()',blocked())+btn(uiText('ui.road.go-back',{place:endpointName(behind)}),'if(turnLocalJourney())continueLocalJourney()',blocked()||localRemaining(localTurn(p))===0,'alt')+'</div>')+'</div>';
}
function roadEntranceMarkup(t){
  if(!s.playerRoad||blocked())return '';
  return localConnectionButtons()+knownRoadEntrances(t).filter(e=>e.distance!==t.road.distance).map(e=>
    '<div class="actions">'+btn(uiText('ui.road.go',{place:entranceName(e.id)}),"if(approachRoadEntrance('"+e.id+"'))playLifeActivity()")+'</div>').join('');
}
function knownResources(scope){
  return Object.entries(s.player.placeKnowledge?.resources??{}).filter(([id])=>resourceById(id).scope===scope).map(([id,r])=>{
    const d=resourceById(id);
    return {name:['special','cache'].includes(d.type)?textOf('ui.place.resource-'+d.type,{good:d.kind}):goodName(d.kind),
      state:conditionName(r.condition),at:r.observedAt===null?'':worldTimeLabel(r.observedAt)};
  });
}
function knownPlacesMarkup(){
  if(!explorationEnabled())return '';
  const k=s.player.placeKnowledge,items=Object.entries(k.places).map(([id,p])=>{
    const resources=knownResources(id).map(r=>r.at?uiText('ui.place.resource-dated',{good:r.name,condition:r.state,time:r.at}):uiText('ui.place.resource-brief',{good:r.name,condition:r.state})).join(uiText('list.semicolon'));
    return '<div class="row"><div><strong>'+esc(placeName(id))+'</strong><small> · '+uiText(p.visited?'ui.place.visited':p.located?'ui.place.located':'ui.place.heard')+'</small>'+(resources?'<div class="muted">'+resources+'</div>':'')+'</div></div>';
  });
  const routes=k.routes.filter(id=>localLinkById(id)).map(id=>{const l=localLinkById(id);return '<div class="muted">'+esc(upperStart(endpointName(l.a))+' ↔ '+endpointName(l.b))+'</div>';});
  return '<details id="known-places"><summary>'+uiText('ui.place.known')+'</summary>'+items.join('')+(routes.length?'<small>'+uiText('ui.place.known-trails')+'</small>'+routes.join(''):'')+'</details>';
}
// Each button names its destination and leaves at once, like the same place on the map.
function roadStopActions(t){
  const r=roadById(t.road.roadId),back=t.to===r.a?r.b:r.a,fee=t.carriage?roadFare(roadRemaining(roadTurn(t.road)),false):0,poor=s.player.gold<fee;
  return '<div class="actions">'+btn(uiText('ui.road.go-on',{place:townName(t.to)}),'continueRoadTrip()',blocked())+btn(fee?moneyMarkup(textOf('ui.road.go-back-fee',{place:townName(back),fee})):uiText('ui.road.go-back',{place:townName(back)}),'if(turnRoadTrip())continueRoadTrip()',blocked()||poor,'alt')+'</div>'+
    actionReasons(poor&&!blocked()?[textOf('ui.road.go-back-poor',{place:townName(back)})]:[]);
}
function roadNavigationMarkup(){
  if(s.playerLocal)return localNavigationMarkup();
  const t=playerTrip();
  if(!t)return '<div class="actions">'+adj(s.player.loc).map(i=>btn(uiText('ui.road.go',{place:townName(i)}),(minuteNpcEnabled()?'openRoadDeparture(':'travel(')+i+')',townBlocked())).join('')+townRoadEntrances().map(e=>btn(uiText('ui.road.go',{place:entranceName(e.id)}),'openRoadDeparture('+e.town+",'"+e.id+"')",townBlocked())).join('')+'</div>'+roadSetupMarkup()+localConnectionButtons()+'<small>'+ (minuteNpcEnabled()?uiText('ui.road.choose'):'移動暫耗 1 日。')+'</small>';
  const parked=!!s.playerRoad,disabled=s.dead||!!s.battle||!!s.playerActivity&&s.playerActivity.kind!=='travel',modes=ROAD_MODES.filter(v=>v!=='carriage'||t.road.mode==='carriage');
  return '<div class="road-setup" aria-label="'+uiText('ui.road.status')+'"><strong>'+esc(roadRouteLabel(t))+' · '+uiText(parked?'ui.road.parked':'ui.road.moving')+'</strong><small id="road-position-summary">'+esc(roadPositionSummary(t))+'</small><div class="road-fields">'+roadSelect(uiText('ui.road.mode'),modes,t.road.mode,roadModeText,'chooseRoadMode',disabled)+roadSelect(uiText('ui.road.contact'),ROAD_CONTACT_MODES,t.contactMode,roadContactText,'chooseRoadContact',disabled)+'</div>'+
    (t.carriage?'<small>'+moneyMarkup(textOf('ui.road.carriage-paid',{fee:t.cost,time:durationText(ROAD_SHORT_STOP-t.carriage.shortStopMinutes)}))+'</small>':'')+
    (parked?roadStopActions(t):'')+roadEntranceMarkup(t)+'<small>'+uiText('ui.road.note-stop')+'</small></div>';
}
// What the traveller personally knows about the current place or road, and nothing about the rest.
function placeIntelMarkup(){
  if(!explorationEnabled())return '';
  const p=actorPlacePosition(s,s.player),k=s.player.placeKnowledge;
  if(p.kind==='path')return '<small>'+uiText('ui.place.path-note')+'</small>';
  const id=p.kind==='place'?p.placeId:p.roadId,resources=knownResources(id),seen=banditHuntEnabled()?s.player.banditSeen?.[id]:null;
  const line=(name,detail,cls='')=>'<div class="row"><strong>'+esc(name)+'</strong><small'+(cls?' class="'+cls+'"':'')+'>'+esc(detail)+'</small></div>';
  const trails=k.routes.map(localLinkById).filter(l=>l&&[l.a,l.b].some(e=>p.kind==='place'?e.placeId===id:e.roadId===id)).map(l=>{
    const far=[l.a,l.b].find(e=>p.kind==='place'?e.placeId!==id:e.kind==='place'),known=far.kind==='place'?k.places[far.placeId]:null;
    return line(textOf('ui.place.trail-to',{place:endpointName(far)}),known&&!known.visited?textOf('ui.place.unvisited'):textOf('ui.place.distance',{length:String(l.length/ROAD_UNIT)}));
  });
  return '<h3>'+uiText('ui.place.resources')+'</h3>'+(resources.map(r=>line(r.name,r.at?textOf('ui.place.resource-seen',{condition:r.state,time:r.at}):r.state)).join('')||'<small>'+uiText('ui.place.no-resources')+'</small>')+
    (seen?'<h3>'+uiText('ui.place.bandits')+'</h3>'+line(seen.id===null?textOf('ui.place.no-bandits'):textOf('ui.place.bandits-seen',{id:String(seen.id)}),textOf('ui.place.looked',{time:worldTimeLabel(seen.observedAt)}),seen.id===null?'':'alert'):'')+
    '<h3>'+uiText('ui.place.trails')+'</h3>'+(trails.join('')||'<small>'+uiText('ui.place.no-trails')+'</small>')+surveyMarkup(id);
}
function surveyMarkup(id){
  if(!s.chronicle)return '';
  const row=s.chronicle.surveys[id],n=row?.count??0;
  return '<div id="survey-record"><h3>'+(n?uiText('ui.survey.title-count',{n}):uiText('ui.survey.title'))+'</h3>'+(n?row.recent.map(e=>'<div class="row"><span>'+worldTimeLabel(e.at)+'</span><small>'+(e.found?uiText('ui.survey.found',{time:durationText(e.minutes),n:e.found}):uiText('ui.survey.nothing',{time:durationText(e.minutes)}))+'</small></div>').join('')+(n>row.recent.length?'<small>'+uiText('ui.survey.recent',{n:row.recent.length})+'</small>':''):
    '<small>'+esc(joinSentences(textOf('ui.survey.none'),!chronicleComplete(s)&&textOf('ui.survey.old-save')))+'</small>')+'</div>';
}
function outsidePanel(active){
  const p=actorPlacePosition(s,s.player),title=p.kind==='place'?placeName(p.placeId):textOf(p.kind==='path'?'ui.place.on-path':'ui.place.on-road');
  return '<div class="panel" id="outside-panel"><h2>'+esc(title)+'</h2><small>'+uiText('ui.place.outside-note')+'</small><div id="place-intel">'+placeIntelMarkup()+'</div></div>'+
    '<div class="panel">'+todoMarkup(active)+'</div>'+localPeople();
}



const gearSlots=['weapon','armor','tool'];
function slotName(slot){return textOf('ui.slot.'+slot);}
function gearEffect(i){
  const t=Equipment.types[i.type];
  return textOf('ui.gear.effect-'+t.action,{n:String(t.bonus)});
}
function compactGearEffect(i){
  const t=Equipment.types[i.type];
  if(t.slot!=='tool')return esc(gearEffect(i));
  const label=uiText('ui.gear.short-'+t.action,{n:String(t.bonus)});
  return '<span title="'+esc(gearEffect(i))+'" aria-label="'+esc(gearEffect(i))+'">'+label+'</span>';
}
function townName(i){return placeName(townId(i));}
function gearName(type){return upperStart(TEXT_VARIABLES.gear.show(type));}
const attributeNames=()=>DATA.attributeNames.map((name,i)=>nameOf('attribute',i,name));
const skillNames=()=>DATA.skillNames.map((name,i)=>nameOf('skill',i,name));
function goodName(id){return upperStart(nameOf('good',id,goods[goodIds.indexOf(id)]));}
function goodClass(g){return nameOf('goodClass',goodIds[g],DATA.consumableInfo[g].sub);}
// Materials are what other things are made of; crafted goods are listed with food and herbs.
function isMaterialGood(g){return !!materialRule(g)&&!isCraft(goodIds[g]);}
function healing(g){return {herb:CONFIG.survival.herbRecovery,salve:CONFIG.survival.salveRecovery}[goodIds[g]]??0;}
function goodEffect(g){return g===0?textOf('ui.item.food-effect'):healing(g)?textOf('ui.item.herb-effect',{n:String(healing(g))}):''}
function detailLink(name,kind,id,owner,context){
  return btn(esc(name),"openItemDetail('"+kind+"',"+id+","+owner+",'"+context+"')",!!s.battle,'item-name');
}
function gearItemText(i,owner,context,status='',prefix=''){
  return '<div class="gear-line"><span class="gear-name">'+(prefix?'<small>'+prefix+' </small>':'')+detailLink(gearName(i.type),'gear',i.id,owner,context)+(status?'<small class="gear-status"> '+status+'</small>':'')+'</span><span class="gear-effect">'+compactGearEffect(i)+(i.durability===0?uiText('ui.gear.broken'):'')+'</span><span class="gear-value">'+i.durability+'/'+i.maxDurability+'</span></div>';
}
function itemGroup(label,rows,category){
  return rows.length?'<section class="item-group" data-category="'+category+'"><div class="item-group-label">'+label+'</div>'+rows.join('')+'</section>':'';
}
function gearGroups(items,renderRow){
  return gearSlots.map(slot=>itemGroup(uiText('ui.slot.group',{slot:slotName(slot)}),items.filter(i=>Equipment.types[i.type].slot===slot).map(renderRow),'gear')).join('');
}

function inventoryRow(name,effect,value,action,slot=''){
  return '<div class="gear-row inventory-row'+(slot?' equip-row':'')+'">'+(slot?'<span class="equip-slot">'+slot+'</span>':'')+'<span class="inventory-name">'+name+'</span><span class="inventory-effect">'+effect+'</span><span class="inventory-value">'+value+'</span><span class="inventory-action">'+action+'</span></div>';
}
function inventoryHeading(equip=false){
  return '<div class="inventory-head '+(equip?'equip-row':'')+'">'+(equip?'<span class="equip-slot">'+uiText('ui.item.head-slot')+'</span>':'')+'<span class="inventory-name">'+(equip?'<span class="wide-name">'+uiText('ui.item.head-name')+'</span><span class="narrow-name">'+uiText('ui.item.head-slot-name')+'</span>':uiText('ui.item.head-name'))+'</span><span class="inventory-effect">'+uiText('ui.item.head-effect')+'</span><span class="inventory-value">'+uiText(equip?'ui.item.head-durability':'ui.item.head-amount')+'</span><span class="inventory-action">'+uiText('ui.trade.head-action')+'</span></div>';
}
function inventorySub(label,rows){return rows.length?'<div class="inventory-sub">'+label+'</div>'+rows.join(''):''}
function inventoryCategory(label,contents,category){return contents?'<section class="inventory-category" data-category="'+category+'"><div class="inventory-main">'+label+'</div>'+contents+'</section>':''}
function personGearRow(i,n,action,slot=''){
  return inventoryRow(detailLink(gearName(i.type),'gear',i.id,n.id,'person'),compactGearEffect(i)+(i.durability===0?uiText('ui.gear.broken'):''),i.durability+'/'+i.maxDurability,action,slot);
}
function stackRow(g,qty,n,context,pc){
  const purpose=pc?'':'<small class="inventory-purpose">'+uiText(context==='cargo'?'ui.trade.cargo':'ui.trade.for-food')+'</small>';
  return inventoryRow(detailLink(goodName(goodIds[g]),'good',g,n.id,context)+purpose,g===0?'<span class="compact-food-effect" title="'+uiText('ui.item.food-long')+'" aria-label="'+uiText('ui.item.food-long')+'">'+uiText('ui.item.food-short')+'</span>':healing(g)?uiText('ui.item.herb-short',{n:String(healing(g))}):'—','×'+qty,'—');
}
function filterItems(value){
  const panel=document.getElementById('person-items');if(!panel)return;
  const groups=[...panel.querySelectorAll('[data-category]')];let count=0;
  for(const g of groups){g.hidden=value!=='all'&&g.dataset.category!==value;if(!g.hidden)count++}
  panel.querySelector('.item-empty').hidden=count>0;
}
function gearChoices(n,slot){
  const g=gearActorView(n).gear;
  return g?.items.filter(i=>Equipment.types[i.type].slot===slot&&i.durability>0&&i.id!==g.slots[slot])||[];
}
function openGearPicker(slot){
  const d=document.getElementById('person-dialog'),panel=d?.querySelector('#gear-picker');
  if(!panel||blocked()||!gearSlots.includes(slot)||d.querySelector('#person-gear').hidden)return false;
  // Only a player gear panel has actionable slot buttons (never an NPC panel).
  if(!d.querySelector('#person-gear button[onclick="openGearPicker(\''+slot+'\')"]'))return false;
  const choices=gearChoices(s.player,slot);if(!choices.length)return false;
  // The button that opened the list also folds it.
  if(!panel.hidden&&panel.dataset.slot===slot){closeGearPicker();return false;}
  closeGearPicker(false);panel.dataset.slot=slot;
  panel.innerHTML='<div class="gear-picker-heading"><strong>'+uiText('ui.slot.choose',{slot:slotName(slot)})+'</strong></div><div class="inventory-list">'+inventoryHeading()+choices.map(i=>inventoryRow(esc(gearName(i.type))+' <small>#'+i.id+'</small>',compactGearEffect(i),i.durability+'/'+i.maxDurability,btn(uiText('ui.gear.equip'),"chooseGear('"+slot+"',"+i.id+")"))).join('')+'</div>';
  panel.hidden=false;const opener=gearPickerButton(slot);opener.setAttribute('aria-expanded','true');opener.focus();panel.scrollIntoView?.({block:'nearest'});return true;
}
function gearPickerButton(slot){return document.querySelector('#person-gear button[onclick="openGearPicker(\''+slot+'\')"]');}
function closeGearPicker(focus=true){
  const panel=document.getElementById('gear-picker');if(!panel||panel.hidden)return false;
  const slot=panel.dataset.slot;panel.hidden=true;panel.innerHTML='';
  const opener=gearPickerButton(slot);opener?.setAttribute('aria-expanded','false');if(focus)opener?.focus();return true;
}
function chooseGear(slot,id){
  const panel=document.getElementById('gear-picker');
  if(!panel||panel.hidden||panel.dataset.slot!==slot||blocked()||!gearChoices(s.player,slot).some(i=>i.id===id))return false;
  return playerGearAction('equip',id,2);
}
function gearPanels(n){
  const v=gearActorView(n),g=v.gear,pc=n===s.player,disabled=blocked();
  if(!g)return '';
  const slots=gearSlots,dash='—',readOnly=pc&&disabled?actionReasons([textOf('ui.gear.view-only',{reason:blockedReason()})]):'';
  const equipRows=slots.map(slot=>{
    const i=g.items.find(i=>i.id===g.slots[slot]);
    const options=gearChoices(n,slot),pick=btn(uiText(i?'ui.gear.change':'ui.gear.equip'),"openGearPicker('"+slot+"')",disabled||!options.length,'alt').replace('<button ','<button aria-expanded="false" aria-controls="gear-picker" ');
    const action=pc?(i?pick+btn(uiText('ui.gear.unequip'),"playerGearAction('unequip','"+slot+"',2)",disabled,'alt'):pick):dash;
    return i?personGearRow(i,n,action,esc(slotName(slot))):inventoryRow(uiText('ui.gear.not-worn'),dash,dash,action,esc(slotName(slot)));
  }).join('');
  const equipment=slots.map(slot=>inventorySub(esc(slotName(slot)),g.items.filter(i=>Equipment.types[i.type].slot===slot).map(i=>{
    const equipped=Object.values(g.slots).includes(i.id);
    const action=equipped?(pc?btn(uiText('ui.gear.unequip'),"playerGearAction('unequip','"+slot+"',3)",disabled,'alt'):'<span class="gear-status">'+uiText('ui.gear.worn')+'</span>'):pc?btn(uiText('ui.gear.equip'),"playerGearAction('equip',"+i.id+",3)",disabled||!i.durability,'alt'):dash;
    return personGearRow(i,n,action);
  }))).join('');
  // Others keep their own rations; everything else they hold is cargo.
  const goodRows=g=>(id=>pc?[stackRow(g,n[id],n,'personal',true)]:
    [...(g===0?[stackRow(g,personalFood(n),n,'personal',false)]:[]),stackRow(g,n.cargo[g],n,'cargo',false)])(goodIds[g]);
  const all=[...goodIds.keys()],consumables=all.filter(g=>!isMaterialGood(g)),
    goodsRows=[...new Set(consumables.map(goodClass))].map(c=>inventorySub(esc(c),consumables.filter(g=>goodClass(g)===c).flatMap(goodRows))).join('');
  const materialRows=all.filter(isMaterialGood).flatMap(goodRows).join('');
  return '<div id="person-gear" role="tabpanel" aria-labelledby="person-gear-tab" hidden>'+readOnly+'<div class="inventory-list equip-list">'+inventoryHeading(true)+equipRows+'</div><div id="gear-picker" hidden></div></div><div id="person-items" role="tabpanel" aria-labelledby="person-items-tab" hidden>'+readOnly+'<div class="item-filter"><label>'+uiText('ui.item.filter')+' <select aria-label="'+uiText('ui.item.filter-label')+'" onchange="filterItems(this.value)"><option value="all">'+uiText('ui.item.all')+'</option><option value="gear">'+uiText('ui.item.gear')+'</option><option value="good">'+uiText('ui.item.goods')+'</option>'+(materialRows?'<option value="material">'+uiText('ui.item.materials')+'</option>':'')+'</select></label></div><div class="gear-list inventory-list">'+inventoryHeading()+inventoryCategory(uiText('ui.item.gear'),equipment,'gear')+inventoryCategory(uiText('ui.item.goods'),goodsRows,'good')+inventoryCategory(uiText('ui.item.materials'),materialRows,'material')+'<small class="item-empty" hidden>'+uiText('ui.item.none')+'</small></div></div>';
}
function publicPurchaseMarkup(){
  if(!publicPurchaseEnabled())return '';
  return '<h3>'+uiText('ui.goods.public')+'</h3><small>'+uiText('ui.goods.public-note')+'</small>'+
    goodIds.map((id,g)=>{
      const q=publicPurchaseQuote(s.player.loc,g),reason=q.remaining===0?textOf('ui.goods.public-full'):q.qty===0?textOf('ui.goods.public-poor'):!s.player[inventory(g)]?textOf('ui.goods.nothing-to-sell'):blocked()?blockedReason():'';
      return '<div class="row goods-market-row"><div class="goods-market-info"><strong>'+esc(goodName(id))+'</strong> <small>'+moneyMarkup(textOf('ui.goods.public-values',{left:q.remaining,n:q.qty,price:q.unitPrice}))+'</small>'+actionReasons(reason?[reason]:[])+'</div><div class="actions">'+btn(uiText('ui.goods.public-sell'),'sellPublicGood('+g+')',!canPublicPurchase(s.player,g,'personal'))+'</div></div>';
    }).join('');
}
function marketReasons(i){
  if(blocked())return [blockedReason()];
  const t=s.towns[s.player.loc],p=s.player,reasons=[];
  if(!t.stock[i])reasons.push(textOf('ui.goods.no-stock'));
  else if(p.gold<price(p.loc,i))reasons.push(textOf('ui.goods.no-gold'));
  if(!p[inventory(i)])reasons.push(textOf('ui.goods.nothing-to-sell'));
  else if(t.stock[i]>=marketCap(i,s.player.loc))reasons.push(textOf('ui.goods.full'));
  else if(s.v===6&&!townCashAvailable(s,p.loc,p,'market',false,salePriceFor(p,p.loc,i)))reasons.push(textOf('ui.goods.market-poor'));
  return reasons;
}
// Every question and notice is part of the page; the browser's own dialogs are
// never used, since some viewers refuse them. After a yes, the original click,
// choice or form is repeated and checks all of its own conditions again.
let confirmedMessages=[];
function askConfirm(message,again=null){
  if(confirmedMessages.includes(message))return true;
  openPageConfirm(message,again);
  return false;
}
function showNotice(message){openPageDialog(message,'<button type="button" data-answer="ok">'+uiText('ui.dialog.ok')+'</button>');}
function pageDialogOpen(){return !!document.getElementById('page-confirm')?.open;}
// The page may have been drawn again meanwhile, so find the control by its action.
function repeatableAction(event){
  const type=event?.type,name='on'+type,source=['click','change','submit'].includes(type)?event.target?.closest?.('['+name+']'):null;
  if(!source)return null;
  const action=source.getAttribute(name),value=source.value;
  return ()=>{
    const target=source.isConnected?source:[...document.querySelectorAll('['+name+']')].find(e=>e.getAttribute(name)===action);
    if(!target||target.disabled)return;
    if(type==='change')target.value=value;
    target.dispatchEvent(new Event(type,{bubbles:true,cancelable:true}));
  };
}
function openPageDialog(message,buttons){
  if(!document.body?.append)return null;
  document.getElementById('page-confirm')?.remove();
  const d=document.createElement('dialog');d.id='page-confirm';d.setAttribute('aria-labelledby','page-confirm-text');
  d.innerHTML='<p id="page-confirm-text">'+esc(message)+'</p><div class="actions">'+buttons+'</div>';
  d.addEventListener('close',()=>d.remove());
  for(const b of d.querySelectorAll('button'))b.addEventListener('click',()=>d.close());
  document.body.append(d);d.showModal();d.querySelector('[data-answer=no],[data-answer=ok]').focus();return d;
}
function openPageConfirm(message,again){
  const repeat=again??repeatableAction(globalThis.event);
  if(!repeat)return false;
  const agreed=[...confirmedMessages,message],d=openPageDialog(message,'<button type="button" data-answer="yes">'+uiText('ui.dialog.yes')+'</button><button type="button" class="alt" data-answer="no">'+uiText('ui.dialog.no')+'</button>');
  if(!d)return false;
  d.querySelector('[data-answer=yes]').addEventListener('click',()=>{
    d.remove();
    confirmedMessages=agreed;try{repeat();}finally{confirmedMessages=[];}
  });
  return true;
}
function equipmentMarket(){return CONFIG.equipment.enabled?'<div class="actions">'+btn(uiText('ui.armory.title'),'openEquipmentMarket()',!!s.battle,'alt')+'</div>':''}
// Notes sit beside the buttons they explain. A normal condition (true) is not shown as an alert.
function gearNotes(notes){
  const shown=notes.filter(([text])=>text);
  return shown.length?'<div class="gear-notes">'+shown.map(([text,normal])=>'<div class="action-reason'+(normal?' normal':'')+'">'+esc(text)+'</div>').join('')+'</div>':'';
}
// The market window has four tabs. The one shown stays while the window is redrawn after an action.
let marketTabIndex=0;
function marketTab(i){
  const d=document.getElementById('person-dialog');if(!d?.open||!d.querySelector('#equipment-market'))return;
  const tabs=d.querySelectorAll('.market-tabs [role=tab]'),panels=d.querySelectorAll('#equipment-market [role=tabpanel]');
  if(!Number.isInteger(i)||i<0||i>=tabs.length)return;
  marketTabIndex=i;tabs.forEach((t,j)=>{t.setAttribute('aria-selected',String(j===i));t.tabIndex=j===i?0:-1;panels[j].hidden=j!==i});tabs[i].focus();
}
function marketTabKey(e){if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;const tabs=[...e.currentTarget.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0)return;e.preventDefault();marketTab(e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length)}
function orderPanelMarkup(w){
  const p=w.player,c=CONFIG.customOrder,here=customOrders(w).filter(o=>o.by.id===p.id&&o.town===p.loc),count=ordersBy(w,p.id).length;
  const rows=Object.keys(c.types).map(type=>{
    const q=orderQuote(w,p,type),good=goodIds[q.g],reasons=orderReasons(type),stock=w.towns[p.loc].stock[q.g];
    const material=q.missing?q.townShort?[textOf('ui.order.material-short',{good,missing:q.missing,stock}),false]:
      [textOf('ui.order.material-buy',{good,missing:q.missing,cost:q.material,total:q.total}),true]:
      [textOf('ui.order.material-own',{good,qty:q.qty}),true];
    const notes=blocked()?[[blockedReason()]]:[material,...reasons.map(r=>[r==='order.short-gold'?textOf('ui.order.short-gold',{total:q.total}):
      r==='order.full'?textOf('ui.order.full',{max:c.maxOpen}):''])];
    const name=gearName(type),quote=textOf('ui.order.quote',{good,qty:q.qty,fee:q.fee,days:q.days});
    return '<div class="gear-row order-row"><div class="gear-line"><span class="gear-name"><strong>'+esc(name)+'</strong></span><span class="gear-effect">'+esc(quote)+'</span></div>'+gearNotes(notes)+btn(esc(textOf('ui.order.place',{total:q.total})),"runMarketOrder('place','"+type+"')",reasons.length>0)+'</div>';
  }).join('');
  const mine=here.map(o=>{
    const pick=['ready','waiting','listed'].includes(orderSeen(w,o));
    const name=gearName(o.type)+' #'+o.id;
    return '<div class="gear-row order-row" data-order-id="'+o.id+'"><div class="gear-line"><span class="gear-name"><strong>'+esc(name)+'</strong></span><span class="gear-effect">'+esc(orderStateText(w,o))+'</span></div>'+(pick?btn(esc(textOf('ui.order.collect')),"runMarketOrder('collect',"+o.id+")",blocked()):'')+'</div>';
  }).join('');
  return '<h3>'+esc(textOf('ui.order.title'))+'</h3><small>'+esc(textOf('ui.order.intro',{keep:c.keepDays}))+'</small><div class="gear-list">'+rows+'</div><h3>'+esc(textOf('ui.order.local-title',{count,max:c.maxOpen}))+'</h3><div class="gear-list">'+(mine||'<small>'+esc(textOf('ui.order.local-empty'))+'</small>')+'</div>';
}
// Places to rent in this town: what each makes, who can still get in, and the player's own time.
function stationPanelMarkup(w){
  const p=w.player,c=CONFIG.workshop,i=p.loc,own=rentalOf(p,w),hours=c.minutes/60;
  const rows=Object.keys(c.stations).filter(k=>stationSlots(i,k)).map(kind=>{
    const slots=stationSlots(i,kind),taken=rentalsAt(i,kind,w),mine=own&&own.town===i&&own.kind===kind,why=rentRefusal(p,kind);
    const makes=COMPLEX_KINDS.filter(k=>craftRecipe(k).station===kind).map(k=>TEXT_VARIABLES.product.show(k)).join(textOf('list.separator'));
    const state=mine?rentalTimeText(own):taken.length<slots?uiText('ui.station.free',{free:slots-taken.length,slots}):uiText('ui.station.full',{time:worldTimeLabel(Math.min(...taken.map(r=>r.until)))});
    const note=blocked()?blockedReason():why==='elsewhere'?textOf('ui.station.elsewhere',{place:townId(own.town),station:own.kind}):why==='max'?textOf('ui.station.max',{max:c.maxMinutes/60}):why==='gold'?textOf('ui.order.short-gold',{total:c.fee}):'';
    return '<div class="gear-row order-row station-row" data-station="'+kind+'"><div class="gear-line"><span class="gear-name"><strong>'+esc(upperStart(TEXT_VARIABLES.station.show(kind)))+'</strong></span><span class="gear-effect">'+state+'</span></div><small class="station-makes">'+uiText('ui.station.makes',{products:makes})+'</small>'+gearNotes([[note]])+
      '<div class="actions">'+btn(uiText(mine?'ui.station.extend':'ui.station.rent',{hours,cost:c.fee}),"runMarketOrder('rent','"+kind+"')",blocked()||!!why)+(mine?btn(uiText('ui.station.leave'),"runMarketOrder('leave')",blocked(),'alt'):'')+'</div></div>';
  }).join('');
  return '<h3>'+uiText('ui.station.title')+'</h3>'+(rows?'<small>'+uiText('ui.station.intro',{hours,cost:c.fee,max:c.maxMinutes/60})+'</small><div class="gear-list">'+rows+'</div>':'<small>'+uiText('ui.station.none')+'</small>');
}
function equipmentMarketContents(){
  const w=gearWorldView(),market=w.equipment?.markets[w.player.loc]||[],p=w.player,g=p.gear;
  if(!g)return '';
  const ordered=id=>customOrders(w).some(o=>o.id===id&&o.by.id===p.id);
  const rows=gearGroups(market,i=>ordered(i.id)?'<div class="gear-row">'+gearItemText(i,p.id,'stock',esc(textOf('ui.order.mine')))+gearNotes([[blockedReason()]])+btn(esc(textOf('ui.order.reclaim')),"runMarketOrder('collect',"+i.id+")",blocked())+'</div>':
    '<div class="gear-row">'+gearItemText(i,p.id,'stock')+gearNotes([[blockedReason()||(p.gold<Equipment.buyPrice(i)?textOf('ui.life.no-gold'):'')]])+'<small class="gear-price">'+moneyText(Equipment.buyPrice(i))+'</small>'+btn(uiText('ui.armory.buy'),"runMarketGearAction('buy',"+i.id+")",blocked()||p.gold<Equipment.buyPrice(i))+'</div>');
  const own=gearGroups(g.items,i=>{
    const quote=Equipment.repairQuote(w,p,i),cost=quote.cost,useless=i.maxDurability-CONFIG.equipment.repairLoss<=i.durability,value=Equipment.sellPrice(i),full=market.filter(m=>m.type===i.type).length>=CONFIG.equipment.stockPerType,
      poor=!!value&&!full&&!townCashAvailable(w,p.loc,p,'market',false,value);
    return '<div class="gear-row">'+gearItemText(i,p.id,'own',Object.values(g.slots).includes(i.id)?uiText('ui.gear.worn'):'')+gearNotes(blocked()?[[blockedReason()]]:[
      [p.gold<cost?textOf('ui.armory.repair-no-gold'):''],
      [useless?textOf('ui.armory.repair-useless'):quote.from?textOf('repair.'+quote.from,{good:goodIds[quote.g],saved:quote.saved}):'',true],
      [!value?textOf('ui.armory.sell-worthless'):full?textOf('ui.armory.sell-full'):poor?textOf('ui.armory.sell-no-gold'):'']
    ])+'<div class="actions">'+btn(uiText('ui.armory.repair',{cost}),"runMarketGearAction('repair',"+i.id+")",blocked()||p.gold<cost||useless,'alt')+btn(uiText('ui.armory.sell',{price:value}),"runMarketGearAction('sell',"+i.id+")",blocked()||!value||full||poor,'alt')+'</div></div>';
  });
  const panels=[['buy',textOf('ui.market.buy'),'<h3>'+esc(textOf('ui.market.stock'))+'</h3><div class="gear-list">'+(rows||'<small>'+esc(textOf('ui.market.stock-empty'))+'</small>')+'</div>'],
    ['own',textOf('ui.market.own'),'<h3>'+esc(textOf('ui.market.own'))+'</h3><div class="gear-list">'+(own||'<small>'+esc(textOf('ui.market.own-empty'))+'</small>')+'</div>'],
    ...(customOrderEnabled(w)?[['order',textOf('ui.order.title'),orderPanelMarkup(w)]]:[]),
    ...(WORKSHOP_GOODS?[['station',textOf('ui.station.title'),stationPanelMarkup(w)]]:[])];
  const shown=Math.min(marketTabIndex,panels.length-1);
  const tabs=panels.map(([k,label],i)=>'<button id="market-'+k+'-tab" role="tab" aria-selected="'+(i===shown)+'" aria-controls="market-'+k+'" tabindex="'+(i===shown?0:-1)+'" onclick="marketTab('+i+')">'+esc(label)+'</button>').join('');
  return '<div class="person-tabs market-tabs'+(panels.length>3?' four':'')+'" role="tablist" aria-label="'+esc(textOf('ui.market.tabs'))+'" onkeydown="marketTabKey(event)">'+tabs+'</div><section id="equipment-market"><small>'+esc(textOf('ui.market.summary'))+'</small>'+actionReasons(blocked()?[textOf('ui.gear.view-only',{reason:blockedReason()})]:[])+
    panels.map(([k,,body],i)=>'<div id="market-'+k+'" role="tabpanel" aria-labelledby="market-'+k+'-tab"'+(i===shown?'':' hidden')+'>'+body+'</div>').join('')+'</section>';
}
function openEquipmentMarket(view=null){
  if(!s||s.battle||playerOutsideTown()||!CONFIG.equipment.enabled)return false;
  const d=document.getElementById('person-dialog');if(!d||d.open)return false;
  if(!view)marketTabIndex=0;
  delete d._itemReturn;delete d._tradeReturn;d.setAttribute('aria-labelledby','market-title');
  d.innerHTML='<div class="person-modal-heading"><div><h2 id="market-title">'+uiText('ui.armory.title')+'</h2><small>'+esc(townName(s.player.loc))+' · '+uiText('ui.stat.gold')+' '+moneyText(s.player.gold)+'</small></div><button class="alt person-close" aria-label="'+uiText('ui.armory.close')+'" onclick="closePerson()">×</button></div>'+equipmentMarketContents();
  d.showModal();
  if(view){d.querySelector('#equipment-market').scrollTop=view.marketScroll||0;[...d.querySelectorAll('.gear-list')].forEach((el,i)=>el.scrollTop=view.lists[i]||0);const target=[...d.querySelectorAll('button')].find(b=>b.getAttribute('onclick')===view.action&&!b.disabled);if(target)target.focus({preventScroll:true});d.scrollTop=view.scroll;}
  return true;
}
function marketView(d){return {scroll:d.scrollTop,marketScroll:d.querySelector('#equipment-market').scrollTop,lists:[...d.querySelectorAll('.gear-list')].map(el=>el.scrollTop),action:document.activeElement?.getAttribute('onclick')};}
function runMarketGearAction(action,id){
  const d=document.getElementById('person-dialog');
  if(!d?.open||!d.querySelector('#equipment-market')||blocked())return false;
  const view=marketView(d);
  if(!playerGearAction(action,id))return false;
  return openEquipmentMarket(view);
}
// Placing an order and giving up a rental ask first; collecting is free. The window opens again on the same tab.
function runMarketOrder(action,arg){
  const d=document.getElementById('person-dialog');
  if(!d?.open||!d.querySelector('#equipment-market')||blocked())return false;
  const view=marketView(d);
  if(!(action==='place'?placeOrder(arg):action==='collect'?collectOrder(arg):action==='rent'?playerRent(arg):action==='leave'?leaveRental():false))return false;
  if(document.getElementById('person-dialog')?.open)return true;
  return openEquipmentMarket(view);
}
function itemDetailMarkup(kind,id,owner,context){
  const n=[s.player,...s.npcs,...dormantVisitors()].find(n=>n.id===owner);
  if(!n)return '';
  if(['stock','own','goodsMarket'].includes(context)&&n!==s.player)return '';
  const fields=[];
  const field=(key,value)=>fields.push('<dt>'+esc(key)+'</dt><dd>'+esc(value)+'</dd>');
  let name,category,description;
  if(kind==='gear'){
    const v=gearActorView(n),i=(context==='stock'?gearWorldView().equipment?.markets[n.loc]:v.gear?.items)?.find(i=>i.id===id);
    if(!i)return '';
    const t=Equipment.types[i.type];
    name=gearName(i.type);category=textOf('ui.item.class-gear',{slot:slotName(t.slot)});description=nameOf('gearInfo',i.type,t.description);
    field(textOf('ui.item.head-effect'),gearEffect(i)+(i.durability===0?textOf('ui.gear.broken'):''));
    if(MATERIAL_WORK.length&&t.action==='work')field(textOf('ui.gear.material-label'),textOf('ui.gear.material-effect',{qty:CONFIG.materialWork.toolBonus}));
    field(textOf('ui.item.id'),'#'+i.id);field(textOf('ui.item.head-durability'),i.durability+'/'+i.maxDurability);field(textOf('ui.item.max'),CONFIG.equipment.maxDurability);field(textOf(t.slot==='tool'?'ui.item.wear-tool':'ui.item.wear'),t.wear);
    if(context!=='stock')field(textOf('ui.item.state'),textOf(Object.values(v.gear.slots).includes(i.id)?'ui.gear.worn':'ui.gear.not-worn'));
    if(context==='stock')field(textOf('ui.item.buy'),Equipment.buyPrice(i)+' G');
    // Away from town the plain price is shown: what the town has in stock is not known there.
    const repair=n===s.player&&!playerOutsideTown()?Equipment.repairPrice(i,s,n):Equipment.repairPrice(i);
    if(context==='own'){field(textOf('ui.item.sell'),Equipment.sellPrice(i)+' G');field(textOf('ui.item.repair-cost'),repair+' G')}else if(context==='person'&&n===s.player)field(textOf('ui.item.repair-cost'),repair+' G');
    field(textOf('ui.item.repair'),textOf('ui.item.repair-note',{n:String(CONFIG.equipment.repairLoss)}));
    if(n!==s.player&&n.role==='mercenary'&&['attack','defend'].includes(t.action))field(textOf('ui.item.mercenary'),textOf('ui.item.mercenary-note'));
  }else if(kind==='good'&&validGood(id)){
    if(context==='personal'&&n!==s.player&&id!==0)return '';
    if(context==='cargo'&&n===s.player)return '';
    name=goodName(goodIds[id]);category=isMaterialGood(id)?goodClass(id):textOf('ui.item.class-goods',{kind:goodClass(id)});description=nameOf('goodInfo',goodIds[id],DATA.consumableInfo[id].description);
    if(goodEffect(id))field(textOf('ui.item.head-effect'),goodEffect(id));
    if(context==='goodsMarket'){field(textOf('ui.item.stock'),s.towns[n.loc].stock[id]);field(textOf('ui.item.buy'),price(n.loc,id)+' G');field(textOf('ui.item.sell'),salePriceFor(n,n.loc,id)+' G')}
    else{field(textOf('ui.item.amount'),context==='cargo'?n.cargo[id]:n===s.player?n[inventory(id)]:personalFood(n));field(textOf('ui.item.use'),textOf(context==='cargo'?'ui.trade.cargo':'ui.item.own-use'))}
    if(healing(id))field(textOf('ui.item.use-cost'),textOf('ui.item.portions',{n:CONFIG.survival[goodIds[id]+'Cost']}));
  }else return '';
  return '<div class="person-modal-heading"><div><h2 id="item-title">'+esc(name)+'</h2><small>'+esc(category)+'</small></div><button type="button" class="alt item-back" onclick="backItemDetail()">'+uiText('ui.trade.back')+'</button></div><dl class="item-detail-fields">'+fields.join('')+'</dl><p class="item-description">'+esc(description)+'</p>';
}
function openItemDetail(kind,id,owner,context){
  if(!s||s.battle||!CONFIG.equipment.enabled)return;
  const d=document.getElementById('person-dialog'),html=itemDetailMarkup(kind,id,owner,context);
  if(!d||!html||d.querySelector('.item-detail-view'))return;
  const nested=d.open,focus=document.activeElement,scroll=d.scrollTop,list=focus?.closest?.('#equipment-market')||focus?.closest?.('.gear-list,.person-trade-list,.inventory-list')||d.querySelector('#person-items .gear-list'),listScroll=list?.scrollTop??0;
  if(!nested)d.innerHTML='';
  const previous=[...d.children].map(el=>[el,el.hidden]);
  previous.forEach(([el])=>el.hidden=true);
  const panel=document.createElement('div');panel.className='item-detail-view';panel.innerHTML=html;
  d.append(panel);d._itemReturn={nested,previous,focus,scroll,list,listScroll,label:d.getAttribute('aria-labelledby')};
  d.setAttribute('aria-labelledby','item-title');if(!nested)d.showModal();d.scrollTop=0;panel.querySelector('button').focus();
}
function backItemDetail(){
  const d=document.getElementById('person-dialog'),r=d?._itemReturn;
  if(!r)return;
  d.querySelector('.item-detail-view')?.remove();delete d._itemReturn;
  r.previous.forEach(([el,hidden])=>el.hidden=hidden);
  d.setAttribute('aria-labelledby',r.label||'person-title');
  if(!r.nested)d.close();
  if(r.focus?.isConnected)r.focus.focus({preventScroll:true});
  if(r.nested){d.scrollTop=r.scroll;if(r.list?.isConnected)r.list.scrollTop=r.listScroll}
}
function personCancel(e){if(e.currentTarget._itemReturn){e.preventDefault();backItemDetail()}else if(e.currentTarget._tradeReturn){e.preventDefault();backPersonTrade()}else if(closeGearPicker()){e.preventDefault()}}

// Explicit personal trading view; browsing offers never changes the journey.
function personTradeRow(n,side,kind,id,source,purpose,name,sub,amount,cost,disabled){
  const action="runPersonTrade("+n.id+",'"+side+"','"+kind+"',"+id+",'"+source+"','"+purpose+"')";
  return '<div class="person-trade-row" data-trade-side="'+side+'" data-trade-kind="'+kind+'" data-trade-id="'+id+'" data-trade-source="'+source+'" data-trade-purpose="'+purpose+'"><span class="trade-name">'+esc(name)+(sub?'<small>'+esc(sub)+'</small>':'')+'</span><span class="trade-amount">'+esc(amount)+'</span><span class="trade-price">'+moneyText(cost)+'</span><span class="trade-action">'+btn(uiText(side==='buy'?'ui.trade.buy':'ui.trade.sell'),action,disabled)+'</span></div>';
}
function personTradeMarkup(n,direct=false){
  if(!personPair(n,s.player))return '';
  const p=s.player,sale=[],wanted=[],potential=[],v=gearActorView(n),pv=gearActorView(p);
  for(let g=0;g<goods.length;g++){
    for(const source of personGoodSources(n,g)){
      const cost=personGoodAsk(n,g,source),qty=personGoodCount(n,g,source);
      sale.push(personTradeRow(n,'buy','good',g,source,'personal',goodName(goodIds[g]),textOf(source==='food'?'ui.trade.spare-food':'ui.trade.cargo'),'×'+qty,cost,!personGoodQuote(n,p,g,source,'personal','ask')));
    }
    for(const purpose of personGoodPurposes(n,g)){
      const proposed=personGoodBid(n,g,purpose),offer=s.v===6?personGoodBidOffer(n,g,purpose):proposed,
        cost=offer||proposed,need=personGoodNeed(n,g,purpose,cost);
      if(!need)continue;
      const qty=Math.max(0,Math.min(need.qty,offer?Math.floor((n.gold-need.reserve)/cost):0));
      const label=textOf('ui.trade.for-'+(['food','herb'].includes(purpose)?purpose:'cargo'));
      if(!qty){potential.push(textOf('ui.trade.other-poor',{good:goodIds[g],purpose:label}));continue}
      wanted.push(personTradeRow(n,'sell','good',g,'personal',purpose,goodName(goodIds[g]),label,'×'+qty,cost,!personGoodQuote(p,n,g,'personal',purpose,'bid')));
    }
  }
  if(CONFIG.equipment.enabled){
    for(const item of v.gear?.items||[]){
      if(!personGearSale(n,item))continue;
      const cost=personGearAsk(n,item);
      sale.push(personTradeRow(n,'buy','gear',item.id,'gear','gear',gearName(item.type),'#'+item.id,item.durability+'/'+item.maxDurability,cost,!personGearQuote(n,p,item.id,'ask')));
    }
    for(const item of pv.gear?.items||[]){
      const q=personGearQuote(p,n,item.id,'bid');
      if(!q)continue;
      wanted.push(personTradeRow(n,'sell','gear',item.id,'gear','gear',gearName(item.type),Object.values(pv.gear.slots).includes(item.id)?textOf('ui.trade.gear-worn',{id:String(item.id)}):'#'+item.id,item.durability+'/'+item.maxDurability,q.cost,false));
    }
    for(const type of personWantedGear(n)){
      const best=bestOwned(v,type)[0];
      if((!best||best.durability<=CONFIG.equipment.npcRepairAt)&&!(pv.gear?.items||[]).some(i=>i.type===type&&personGearQuote(p,n,i.id,'bid')))
        potential.push(textOf('ui.trade.other-gear',{gear:type}));
    }
  }
  const head='<div class="person-trade-row person-trade-head"><span>'+uiText('ui.trade.head-name')+'</span><span class="trade-amount">'+uiText('ui.trade.head-amount')+'</span><span class="trade-price">'+uiText('ui.trade.head-price')+'</span><span class="trade-action">'+uiText('ui.trade.head-action')+'</span></div>';
  const group=(title,rows,empty)=>'<section class="person-trade-group"><h3>'+title+'</h3>'+(rows.length?head+rows.join(''):'<small class="trade-empty">'+empty+'</small>')+'</section>';
  return '<div class="person-modal-heading"><div><h2 id="trade-title">'+uiText('ui.trade.title',{who:personText(n)})+'</h2><small>'+esc(roleText(n))+' · '+esc(contractPlace(n))+'</small></div><button type="button" class="alt trade-back" onclick="backPersonTrade()">'+uiText(direct?'ui.dialog.close':'ui.trade.back')+'</button></div>'+
    '<div class="person-trade-summary"><span>'+uiText('ui.trade.my-gold',{gold:p.gold})+'</span><span>'+uiText('ui.trade.their-gold',{gold:n.gold})+'</span><span>'+uiText('ui.trade.my-food',{n:p.food})+'</span><span>'+uiText('ui.trade.my-herb',{n:p.herb})+'</span></div>'+
    '<div class="person-trade-list">'+group(uiText('ui.trade.selling'),sale,uiText('ui.trade.selling-none'))+group(uiText('ui.trade.wanting'),wanted,uiText('ui.trade.wanting-none'))+
    (potential.length?'<p class="muted trade-potential">'+uiText('ui.trade.other',{items:potential.join(textOf('list.separator'))})+'</p>':'')+'</div><small>'+uiText('ui.trade.note')+'</small>';
}
function openPersonTrade(id){
  const n=s?.npcs.find(n=>n.id===id),d=document.getElementById('person-dialog');
  if(!n||!d?.open||d._itemReturn||d._tradeReturn)return;
  const html=personTradeMarkup(n);if(!html)return;
  const previous=[...d.children].map(el=>[el,el.hidden]),list=d.querySelector('#person-items .gear-list');
  const selected=[...d.querySelectorAll('[role=tab]')].findIndex(el=>el.getAttribute('aria-selected')==='true');
  const filter=d.querySelector('#person-items select')?.value;
  const focus=document.activeElement,scroll=d.scrollTop,listScroll=list?.scrollTop??0;
  previous.forEach(([el])=>el.hidden=true);
  const panel=document.createElement('section');panel.className='person-trade-view';panel.innerHTML=html;d.append(panel);
  d._tradeReturn={id,previous,list,listScroll,filter,selected,focus,scroll};
  d.setAttribute('aria-labelledby','trade-title');d.scrollTop=0;panel.querySelector('.trade-back').focus();
}
function backPersonTrade(){
  const d=document.getElementById('person-dialog'),r=d?._tradeReturn;if(!r)return;
  d.querySelector('.person-trade-view')?.remove();delete d._tradeReturn;
  if(r.direct){d.close();if(r.focus?.isConnected)r.focus.focus({preventScroll:true});return;}
  r.previous.forEach(([el,hidden])=>el.hidden=hidden);d.setAttribute('aria-labelledby','person-title');
  if(r.focus?.isConnected)r.focus.focus({preventScroll:true});
  d.scrollTop=r.scroll;if(r.list?.isConnected)r.list.scrollTop=r.listScroll;
}
function runPersonTrade(id,side,kind,item,source,purpose){
  const d=document.getElementById('person-dialog'),r=d?._tradeReturn;
  if(!r||r.id!==id)return false;
  const listScroll=d.querySelector('.person-trade-list')?.scrollTop??0;
  const row=d.querySelector('.person-trade-row[data-trade-side="'+side+'"][data-trade-kind="'+kind+'"][data-trade-id="'+item+'"][data-trade-source="'+source+'"][data-trade-purpose="'+purpose+'"]');
  if(!row||row.querySelector('button')?.disabled)return false;
  if(!personTradeAction(id,side,kind,item,source,purpose)){
    const n=s.npcs.find(n=>n.id===id),panel=d.querySelector('.person-trade-view');
    if(n&&panel){const focused=row.querySelector('button')===document.activeElement,key=row.querySelector('button')?.getAttribute('onclick');panel.innerHTML=personTradeMarkup(n,!!r.direct);const list=panel.querySelector('.person-trade-list');if(list)list.scrollTop=listScroll;const next=[...panel.querySelectorAll('button')].find(b=>b.getAttribute('onclick')===key&&!b.disabled);if(focused&&next)next.focus({preventScroll:true})}return false;
  }
  if(r.direct)openLocalTrade(id);else{openPerson(id);personTab(Math.max(0,r.selected));}
  const fresh=document.getElementById('person-dialog');
  if(r.filter){const select=fresh?.querySelector('#person-items select');if(select){select.value=r.filter;filterItems(r.filter)}}
  const list=fresh?.querySelector('#person-items .gear-list');if(list)list.scrollTop=r.listScroll;
  if(!r.direct){if(fresh)fresh.scrollTop=r.scroll;openPersonTrade(id);}
  const replacement=fresh?.querySelector('.person-trade-list');if(replacement)replacement.scrollTop=listScroll;
  const next=fresh?.querySelector('.person-trade-row[data-trade-side="'+side+'"][data-trade-kind="'+kind+'"][data-trade-id="'+item+'"][data-trade-source="'+source+'"][data-trade-purpose="'+purpose+'"] button:not(:disabled)');
  if(next)next.focus({preventScroll:true});
  return true;
}

// Presentation only: native modal and selected tab live in DOM, never in the journey.
function personName(n){return CONFIG.ability.enabled?btn(esc(personText(n)),'openPerson('+n.id+')',!!s.battle,'person-name'):esc(personText(n))}
function personInfoMarkup(n){
  const pc=n===s.player,sleeping=!pc&&dormantVisitors().includes(n),v=abilitiesFor(n);
  const a=attributeNames(),k=skillNames();
  const gain=i=>v.gains[i]?'<small class="ability-gain">+'+(v.gains[i]/10).toFixed(1)+'</small>':'';
  const attrs=a.map((name,i)=>'<div class="attribute-card"><small>'+esc(name)+'</small><div class="attribute-value"><strong>'+(v.attrs[i]/10).toFixed(1)+'</strong>'+gain(i)+'</div></div>').join('');
  const skills=k.map((name,i)=>'<div class="skill-row"><span class="skill-name">'+esc(name)+'</span><span class="skill-value">'+(v.skills[i]/10).toFixed(1)+'</span><span class="skill-gain">'+gain(a.length+i)+'</span><span class="bar" aria-hidden="true"><i style="width:'+clamp(v.skills[i]/CONFIG.ability.cap*100,0,100)+'%"></i></span></div>').join('');
  const gearTabs=CONFIG.equipment.enabled?'<button id="person-gear-tab" role="tab" aria-selected="false" aria-controls="person-gear" tabindex="-1" onclick="personTab(2)">'+uiText('ui.person.tab-gear')+'</button><button id="person-items-tab" role="tab" aria-selected="false" aria-controls="person-items" tabindex="-1" onclick="personTab(3)">'+uiText('ui.person.tab-items')+'</button>':'';
  const sub=pc?uiText('ui.person.player',{place:hudLocation()}):esc(roleText(n))+' · '+(sleeping?uiText('ui.person.gone',{place:n.npcLocal?contractPlace(n):townName(n.loc)}):uiText('ui.person.active',{place:contractPlace(n)}));
  const value=(k,v)=>'<span>'+uiText('ui.stat.'+k)+' '+v+'</span>';
  const summary=pc?'<div class="person-summary-values">'+[['hp',n.hp+'/'+n.maxhp],['satiety',lifePercent(n.satiety)],['stamina',lifePercent(n.stamina)],['gold',n.gold+' G'],['rep',n.rep],['food',n.food],['herb',n.herb]].map(([k,v])=>value(k,v)).join('')+'</div>':'<div class="person-summary-values">'+value('gold',n.gold+' G')+value('own-food',personalFood(n))+ (minuteNpcEnabled()?value('satiety',lifePercent(n.satiety))+value('stamina',lifePercent(n.stamina)):'') +'</div><small>'+uiText(sleeping?'ui.person.did':'ui.person.doing',{action:npcActionText(n)})+'</small>'+(isVisitor(n)?'<small>'+(sleeping?uiText('ui.person.left-day',{day:n.visitorUntil}):visitorDateHint(n,'person'))+'</small>':'');
  return '<div class="person-modal-heading"><div><h2 id="person-title">'+esc(personText(n))+'</h2><small>'+sub+'</small></div><div class="person-heading-actions">'+(personPair(n,s.player)?btn(uiText('ui.person.trade'),'openPersonTrade('+n.id+')',false,'alt person-trade-entry'):!pc&&!sleeping&&(sameTownPosition(s,n,s.player)||sameSitePosition(s,n,s.player))&&s.playerActivity?btn(uiText('ui.person.trade'),'openPersonTrade('+n.id+')',true,'alt person-trade-entry'):'')+'<button type="button" class="alt person-close" aria-label="'+uiText('ui.person.close')+'" onclick="closePerson()">×</button></div></div><div class="person-summary">'+summary+(s.playerActivity?actionReasons([textOf('ui.person.view-only')]):'')+'</div><div class="person-tabs '+(CONFIG.equipment.enabled?'gear-tabs':'')+'" role="tablist" aria-label="'+uiText('ui.person.info')+'" onkeydown="personTabKey(event)"><button id="person-attr-tab" role="tab" aria-selected="true" aria-controls="person-attr" tabindex="0" onclick="personTab(0)">'+uiText('ui.person.tab-attributes')+'</button><button id="person-skill-tab" role="tab" aria-selected="false" aria-controls="person-skill" tabindex="-1" onclick="personTab(1)">'+uiText('ui.person.tab-skills')+'</button>'+gearTabs+'</div><div id="person-attr" role="tabpanel" aria-labelledby="person-attr-tab"><div class="attribute-grid">'+attrs+'</div>'+personContractsMarkup(n)+'</div><div id="person-skill" role="tabpanel" aria-labelledby="person-skill-tab" hidden><div class="skill-list" tabindex="0" aria-label="'+uiText('ui.person.skill-list')+'">'+skills+'</div><small>'+uiText('ui.person.skill-count',{n:k.length})+'</small></div>'+(CONFIG.equipment.enabled?gearPanels(n):'')+'<small class="person-growth">'+(v.day?uiText(v.gains.some(Boolean)?'ui.person.grew':'ui.person.used',{day:v.day}):uiText('ui.person.no-growth'))+'</small>';
}
function capturePersonUI(){
  const d=document.getElementById('person-dialog');
  if(!d?.open||!d.querySelectorAll)return null;
  return {tab:[...d.querySelectorAll('[role=tab]')].findIndex(t=>t.getAttribute('aria-selected')==='true'),
    filter:d.querySelector('#person-items select')?.value,
    scroll:d.scrollTop,listScroll:d.querySelector('#person-items .gear-list')?.scrollTop||0,
    details:[...d.querySelectorAll('.personal-contract details[open]')].map(el=>el.closest('[data-contract-id]').dataset.contractId),
    action:document.activeElement?.getAttribute?.('onclick')};
}
function restorePersonUI(v){
  if(!v)return;
  const d=document.getElementById('person-dialog');if(!d?.open)return;
  personTab(Math.max(0,v.tab));
  const select=d.querySelector('#person-items select');if(v.filter&&select){select.value=v.filter;filterItems(v.filter)}
  const list=d.querySelector('#person-items .gear-list');if(list)list.scrollTop=v.listScroll;
  for(const id of v.details){const el=d.querySelector('[data-contract-id="'+id+'"] details');if(el)el.open=true}
  const target=[...d.querySelectorAll('button')].find(b=>b.getAttribute('onclick')===v.action&&!b.disabled);
  if(target)target.focus({preventScroll:true});d.scrollTop=v.scroll;
}

function openPerson(id){
  if(!s||s.battle||!CONFIG.ability.enabled)return;
  const n=[s.player,...s.npcs,...dormantVisitors()].find(n=>n.id===id),d=document.getElementById('person-dialog');
  if(!n||!d||d.open)return;
  delete d._itemReturn;delete d._tradeReturn;d.setAttribute('aria-labelledby','person-title');d.innerHTML=personInfoMarkup(n);d.showModal();
}
function closePerson(){const d=document.getElementById('person-dialog');if(d?.open){if(d._itemReturn)backItemDetail();else if(d._tradeReturn)backPersonTrade();else d.close()}}
function personBackdrop(e){if(e.target!==e.currentTarget)return;const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePerson()}
function personTab(i){
  const d=document.getElementById('person-dialog');if(!d?.open)return;
  const tabs=d.querySelectorAll('[role=tab]'),panels=d.querySelectorAll('[role=tabpanel]');
  if(!Number.isInteger(i)||i<0||i>=tabs.length)return;
  if(i!==2)closeGearPicker(false);tabs.forEach((t,j)=>{t.setAttribute('aria-selected',String(j===i));t.tabIndex=j===i?0:-1;panels[j].hidden=j!==i});d.querySelector('.person-summary').hidden=i!==0;d.querySelector('.person-growth').hidden=i>1;tabs[i].focus();
}
function personTabKey(e){if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;const tabs=[...e.currentTarget.querySelectorAll('[role=tab]')],i=tabs.indexOf(e.target);if(i<0)return;e.preventDefault();personTab(e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length)}
function followButton(n){return btn(uiText(n.followed===true?'ui.roster.unfollow':'ui.roster.follow'),'toggleFollow('+n.id+')',s.dead||!!s.playerActivity,'alt')+(s.playerActivity?actionReasons([textOf('ui.activity.running')]):'')}
function roster(){
  const active=s.npcs.filter(n=>n.followed===true);
  const sleeping=dormantVisitors();
  const rows=active.map(n=>'<div class="row person-row"><div class="person-info"><strong>'+personName(n)+'</strong> <span class="tag">#'+n.id+' · '+roleText(n)+'</span><div class="muted">'+uiText('ui.person.active',{place:contractPlace(n)})+' · '+uiText('ui.stat.own-food')+' '+personalFood(n)+' · ' +esc(npcActionText(n))+(isVisitor(n)?' · '+visitorDateHint(n,'roster'):'')+'</div></div>'+followButton(n)+'</div>').concat(sleeping.map(n=>'<div class="row person-row"><div class="person-info"><strong>'+personName(n)+'</strong> <span class="tag">'+uiText('ui.visitor.tag',{id:String(n.id)})+' · '+roleText(n)+'</span><div class="muted">'+uiText('ui.person.gone-day',{day:n.visitorUntil,place:townId(n.loc)})+' · '+uiText('ui.stat.own-food')+' '+personalFood(n)+' · ' +esc(npcActionText(n))+'</div></div>'+followButton(n)+'</div>'));
  return '<div class="panel"><h2>'+uiText('ui.roster.title')+'</h2><small>'+uiText('ui.roster.kept',{n:String(retainedCount()),max:String(CONFIG.visitor.maxRetained)})+'</small><p class="muted">'+uiText('ui.roster.note')+(retainedCount()>=CONFIG.visitor.maxRetained?' '+uiText('ui.roster.full'):'')+'</p>'+(rows.join('')||'<small>'+uiText('ui.roster.empty')+'</small>')+'</div>';
}
function openLocalTrade(id){
  if(blocked())return false;
  const n=s?.npcs.find(n=>n.id===id),d=document.getElementById('person-dialog');
  if(!n||!d||d.open)return false;
  const html=personTradeMarkup(n,true);if(!html)return false;
  const focus=document.querySelector('#local-people button[onclick="openLocalTrade('+id+')"]')||document.activeElement;
  delete d._itemReturn;delete d._tradeReturn;d.innerHTML='';
  const panel=document.createElement('section');panel.className='person-trade-view';panel.innerHTML=html;d.append(panel);
  d._tradeReturn={id,direct:true,focus};d.setAttribute('aria-labelledby','trade-title');d.showModal();d.scrollTop=0;panel.querySelector('.trade-back').focus();
  return true;
}
function npcRow(n,local=false){return `<div class="row person-row"><div class="person-info"><strong>${personName(n)}</strong> <span class="tag">${roleText(n)}${isVisitor(n)?' · '+uiText('ui.visitor.tag',{id:String(n.id)}):''}</span><div class="muted">${esc(contractPlace(n))} · ${esc(npcActionText(n))}${isVisitor(n)?' · '+visitorDateHint(n,'local'):''}</div><small class="person-assets">${uiText('ui.nearby.assets',{gold:n.gold,n:personalFood(n)})}</small></div>${local?'<div class="local-person-actions">'+btn(uiText('ui.person.trade'),'openLocalTrade('+n.id+')',blocked()||!personPair(n,s.player),'alt')+talkButton(n)+(s.playerActivity?actionReasons([textOf('ui.person.view-only')]):'')+followButton(n)+'</div>':followButton(n)}</div>${local?rumorReplyMarkup(n.id):''}`}
// What was just heard stays beside the control that asked, until time moves on.
function rumorReplyMarkup(id=null){
  const r=rumorReply;
  return r&&r.world===s&&r.minute===s.worldMinute&&r.id===id?'<div class="rumor-reply" role="status">'+r.entries.map(e=>'<div>'+journalText(e)+'</div>').join('')+'</div>':'';
}
function askTownMarkup(){
  return rumorsEnabled()?'<div class="actions">'+btn(textOf('rumor.ask',{minutes:CONFIG.rumor.townMinutes}),'askTown()',blocked(),'alt')+'</div>'+rumorReplyMarkup():'';
}
function talkButton(n){
  if(!rumorsEnabled())return '';
  return btn(textOf('rumor.talk',{minutes:CONFIG.rumor.personMinutes}),'talkTo('+n.id+')',!canTalk(n),'alt')+(carriageWaits(CONFIG.rumor.personMinutes)?'':actionReasons([textOf('rumor.carriage-short')]));
}
function roadTalkHint(){return rumorsEnabled()?'<small class="rumor-hint">'+textOf('rumor.road-hint')+'</small>':'';}
let localPeopleExpanded=true;
function nearbyPeople(){
  if(s.playerLocal)return s.npcs.filter(n=>sameSitePosition(s,s.player,n));
  if(!playerOnRoad())return s.npcs.filter(n=>n.loc===s.player.loc&&!npcInTransit(n));
  const contacts=playerRoadContacts();return s.npcs.filter(n=>contacts.some(c=>c.a===n.id||c.b===n.id));
}
// People beside the player already have their own list with trade actions.
function worldPeopleRows(){
  const near=new Set(nearbyPeople());
  return s.npcs.filter(n=>!isVisitor(n)&&!near.has(n)).map(n=>npcRow(n)).join('')||'<small>'+uiText('ui.nearby.all-here')+'</small>';
}
function toggleLocalPeople(){localPeopleExpanded=!localPeopleExpanded;render();}
function localPeople(){
  const onRoad=!s.playerLocal&&playerOnRoad(),people=nearbyPeople();
  return `<section class="panel" id="local-people" aria-labelledby="local-people-title"><h2 id="local-people-title"><button type="button" class="local-people-toggle" aria-expanded="${localPeopleExpanded}" aria-controls="local-people-body" onclick="toggleLocalPeople()">${uiText(onRoad?'ui.nearby.road':s.playerLocal?'ui.nearby.site':'ui.nearby.town',{n:people.length})}<span aria-hidden="true">${uiText(localPeopleExpanded?'ui.fold.collapse':'ui.fold.expand')}</span></button></h2><div id="local-people-body" ${localPeopleExpanded?'':'hidden'}><small>${uiText('ui.nearby.note',{place:hudLocation()})}</small>${onRoad&&people.length?roadTalkHint():''}${people.map(n=>npcRow(n,true)+(onRoad?'<div class="actions">'+btn(uiText('ui.nearby.leave'),'declineRoadContact('+n.id+')',blocked(),'alt')+'</div>':'')).join('')||'<div class="muted">'+uiText('ui.nearby.empty')+'</div>'}</div></section>`;
}
let journalView='player';
function setJournalView(view){if(['player','world','all'].includes(view)){const log=document.querySelector?.('#journey-journal .log');if(log)log.scrollTop=0;journalView=view;render()}}
function personMention(id,text){
  const name=esc(text),n=[s.player,...s.npcs,...dormantVisitors()].find(n=>n.id===id);
  return n?btn(name,'openPerson('+id+')',!!s.battle,'person-name'):'<span class="historical-person" title="'+uiText('ui.journal.person-gone')+'" aria-label="'+uiText('ui.journal.person-gone-label',{name:text})+'">'+name+'</span>';
}
// Older sentences mark people by position.
function journalPieces(e){
  if(e.m)return messagePieces(e);
  let at=0;const pieces=[];
  for(const r of e.refs??[]){pieces.push(e.t.slice(at,r.start),{id:r.id,text:e.t.slice(r.start,r.end)});at=r.end;}
  return [...pieces,e.t.slice(at)];
}
// Amounts are coloured across the whole text between two names.
function journalText(e){
  let plain='',html='';
  for(const p of journalPieces(e))if(typeof p==='string')plain+=p;else{html+=moneyMarkup(plain)+personMention(p.id,p.text);plain='';}
  return html+moneyMarkup(plain);
}
function battleLines(b){
  return '<div class="battle-lines" tabindex="0" aria-label="'+uiText('ui.journal.battle-lines')+'">'+((b?.lines||[]).map((t,i)=>'<div'+(b.warningLines?.[i]?' class="journal-warning"':'')+'>'+moneyMarkup(messageText(t))+'</div>').join('')||'<small>'+uiText('ui.journal.battle-empty')+'</small>')+'</div>';
}
function journalMarkup(){
  const tabs={player:'ui.journal.own',world:'ui.journal.world',all:'ui.journal.all'};
  const entries=s.log.filter(e=>journalView==='all'||e.category===journalView);
  return '<div class="panel" id="journey-journal"><h2>'+uiText('ui.diary.log')+'</h2><div class="actions journal-switch">'+Object.entries(tabs).map(([t,label])=>btn(uiText(label),"setJournalView('"+t+"')",false,t===journalView?'':'alt')).join('')+'</div>'+
    (journalView!=='all'&&s.log.some(e=>!e.category)?'<small>'+uiText('ui.journal.older')+'</small>':'')+
    '<div class="log">'+(entries.map(e=>'<div class="entry'+(e.warning?' journal-warning':'')+'"><span class="tag">'+uiText('time.day',{day:e.day})+'</span> '+journalText(e)+'</div>').join('')||'<small>'+uiText('ui.journal.empty')+'</small>')+'</div>'+
    (!s.battle&&s.battleRecord?.outcome!=='active'&&s.battleRecord?'<details id="recent-battle"><summary>'+uiText('ui.journal.recent-'+s.battleRecord.outcome,{day:s.battleRecord.day})+'</summary>'+battleLines(s.battleRecord)+'</details>':'')+'</div>';
}

let diaryView='log';
const diaryViews={log:'ui.diary.log',rumors:'rumor.title',goals:'ui.diary.goals',recap:'ui.diary.recap'};
function setDiaryView(k){
  if(!Object.hasOwn(diaryViews,k))return false;
  diaryView=k;
  document.querySelectorAll('[data-diary]').forEach(e=>{e.hidden=e.dataset.diary!==k;});
  document.querySelectorAll('[data-diary-view]').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.diaryView===k)));
  return true;
}
function openRecap(){setDiaryView('recap');return setTab('diary');}
// Two characters stand one above the other; longer names break at spaces and use smaller type.
function stampLines(text){return (text.length===2?[...text]:text.split(' ')).map(esc).join('<br>');}
function stampSize(text){return text.length===2?'':' words';}
function goalStamp(g,done,label=''){const text=TEXT_VARIABLES.stamp.show(g.id);return '<span class="goal-stamp'+stampSize(text)+(done?' done':'')+'" '+(label?'role="img" aria-label="'+esc(label)+'"':'aria-hidden="true"')+'>'+stampLines(text)+'</span>';}
function stampDay(day){return day?uiText('time.day',{day}):uiText('ui.goal.done-earlier');}
function goalsMarkup(){
  const c=s.chronicle;
  return '<div class="panel"><h2>'+uiText('ui.diary.goals')+'</h2><small>'+uiText('ui.goal.note')+'</small><ul class="goal-list">'+JOURNEY_GOALS.map(g=>{
    const done=Object.hasOwn(c.stamps,g.id),value=Math.max(0,Math.min(g.need,g.value(s)));
    return '<li class="goal">'+goalStamp(g,done)+'<strong>'+esc(TEXT_VARIABLES.stampGoal.show(g.id))+'</strong><small>'+(done?(c.stamps[g.id]?uiText('ui.goal.done-day',{day:c.stamps[g.id]}):stampDay(0)):g.need>1?uiText('ui.goal.progress'+(g.unit?'-'+g.unit:''),{value,need:g.need}):uiText('ui.goal.open'))+'</small></li>';
  }).join('')+'</ul></div>';
}
function endingKind(){return s.battleRecord?.outcome==='dead'?'battle':'hunger';}
function recapMarkup(){
  const c=s.chronicle,n=c.counts,places=list=>list.map(p=>esc(placeName(p.id))).join(uiText('list.separator')),row=(k,v)=>'<div class="row"><dt>'+k+'</dt><dd>'+v+'</dd></div>',
    stamps=JOURNEY_GOALS.filter(g=>Object.hasOwn(c.stamps,g.id));
  return '<div class="panel"><h2>'+uiText('ui.diary.recap')+'</h2><small>'+joinSentences(uiText(s.dead?'ui.recap.over':'ui.recap.so-far'),chronicleComplete(s)?'':uiText('ui.recap.counted-since',{time:worldTimeLabel(c.since)}))+'</small><dl class="recap">'+
    [['journey',uiText('ui.recap.journey-day',{day:s.day})],...(s.dead?[['ending',uiText('ui.recap.ending-'+endingKind())]]:[]),['towns',places(visitedTowns(s))],['sites',places(visitedSites(s))||uiText('ui.recap.sites-none')],
      ...[['battles',uiText('ui.recap.battles-count',{won:n.won,fled:n.fled})],['quests',uiText('ui.recap.quests-count',{n:n.quests})],['works',uiText('ui.recap.times',{n:n.works})],['duties',uiText('ui.recap.times',{n:n.duties})],['explorations',uiText('ui.recap.explorations-count',{n:n.explorations,finds:n.finds})]].map(r=>[...r,chronicleComplete(s)?'':' *'])].map(([k,v,mark=''])=>row(uiText('ui.recap.'+k)+mark,v)).join('')+
    '</dl><h3>'+uiText('ui.recap.stamps',{count:stamps.length,max:JOURNEY_GOALS.length})+'</h3>'+(stamps.length?'<ul class="recap-stamps">'+stamps.map(g=>'<li>'+goalStamp(g,true,TEXT_VARIABLES.stampGoal.show(g.id))+'<small>'+stampDay(c.stamps[g.id])+'</small></li>').join('')+'</ul>':'<small>'+uiText('ui.recap.stamps-none')+'</small>')+'</div>';
}
function rumorContent(r){
  if(r.kind==='market')return textOf('rumor.market',{prices:r.value});
  if(r.kind==='road')return textOf('rumor.road-'+(r.value?'bandits':'quiet'));
  if(r.kind==='site')return textOf('rumor.site-'+(r.value?'bandits':'empty'));
  if(r.kind==='place')return textOf('rumor.place');
  const d=resourceById(r.target);
  return d.type==='ordinary'?textOf('rumor.resource-'+r.value,{good:d.kind}):textOf('rumor.point-'+r.value,{point:d.id});
}
function rumorSource(r){
  const html=(id,a)=>textPieces(id,a).map(p=>p.text?personMention(p.id,p.text):esc(p)).join('');
  if(r.source==='own')return html('rumor.source-own');
  if(typeof r.source==='string')return html('rumor.source-town',{town:r.source});
  const {role,...who}=r.source;return html('rumor.source-person',{role,who});
}
function rumorSeen(r){const days=s.day-worldDayAt(r.at);return days?textOf('rumor.seen-days',{days}):textOf('rumor.seen-today');}
// Towns, then roads, then wild places. Nothing says whether a rumor still holds.
function rumorsMarkup(){
  const groups=[...placeDefinitions.filter(p=>p.kind==='town'),...roadProfiles,...placeDefinitions.filter(p=>p.kind!=='town')].map(p=>[p.id,s.rumors.filter(r=>rumorScope(r)===p.id)]).filter(([,list])=>list.length);
  return '<div class="panel" id="rumors"><h2>'+textOf('rumor.title')+'</h2>'+(groups.length?'<small>'+textOf('rumor.note',{days:CONFIG.rumor.days})+'</small>':'<small>'+textOf('rumor.empty')+'</small>')+
    groups.map(([id,list])=>'<section class="rumor-group"><h3>'+esc(upperStart(TEXT_VARIABLES.area.show(id)))+'</h3>'+list.sort((a,b)=>b.at-a.at||RUMOR_ORDER.indexOf(a.kind)-RUMOR_ORDER.indexOf(b.kind)).map(r=>
      '<div class="rumor"><span>'+moneyMarkup(upperStart(rumorContent(r)))+'</span><small>'+rumorSource(r)+(r.kind==='place'||r.source==='own'&&r.at===s.worldMinute?'':' · '+rumorSeen(r))+'</small></div>').join('')+'</section>').join('')+'</div>';
}
function diaryMarkup(){
  if(!s.chronicle)return journalMarkup();
  const body={log:journalMarkup,rumors:rumorsMarkup,goals:goalsMarkup,recap:recapMarkup};
  return '<div class="choice diary-switch" role="group" aria-label="'+uiText('ui.diary.label')+'">'+Object.entries(diaryViews).map(([k,n])=>'<button type="button" data-diary-view="'+k+'" aria-pressed="'+(k===diaryView)+'" onclick="setDiaryView(\''+k+'\')">'+uiText(n)+'</button>').join('')+'</div>'+
    Object.keys(diaryViews).map(k=>'<div data-diary="'+k+'" id="diary-'+k+'" '+(k===diaryView?'':'hidden')+'>'+body[k]()+'</div>').join('');
}

let renderedJourney=null,renderedDead=false;
// A control that starts or ends something is often gone or disabled after the redraw.
// Keyboard players return to it, or to the control used before it, once it is back.
let byKeyboard=false,focusTrail=[],focusLost=false;
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('keydown',()=>{byKeyboard=true;},true);
  document.addEventListener('pointerdown',()=>{byKeyboard=false;focusLost=false;},true);
}
function findControl(k){
  const root=document.querySelector(k.root);
  return root&&[...root.querySelectorAll('button,[data-map]')].filter(b=>b.getAttribute('onclick')===k.action)[k.index];
}
function keepFocus(k){
  const ready=k=>{const b=findControl(k);return b&&!b.disabled&&b.getClientRects().length?b:null;};
  if(k){
    const b=findControl(k);if(b&&!b.disabled)b.focus({preventScroll:true});
    focusTrail=[...focusTrail.filter(x=>x.root!==k.root||x.action!==k.action||x.index!==k.index),k].slice(-3);
    focusLost=byKeyboard&&document.activeElement===document.body;
  }else if(document.activeElement!==document.body)focusLost=false;
  if(!focusLost||s?.playerActivity||document.querySelector('dialog[open]'))return;
  for(const x of [...focusTrail].reverse()){const b=ready(x);if(b){b.focus({preventScroll:true});focusLost=false;return b;}}
}
// A fight, its result and the end of a journey start at the top, with the next action in focus.
function showTurningPoint(ended){
  if(typeof window==='undefined'||!window.scrollTo)return;
  window.scrollTo(0,0);
  if(ended){const last=document.getElementById('recent-battle');if(last&&s.battleRecord?.outcome==='dead')last.open=true;}
  document.querySelector(ended?'#journey-end h2':'#page-fight h2')?.focus({preventScroll:true});
}
function captureMainUI(){
  if(typeof window==='undefined'||!document.querySelectorAll||renderedJourney!==s||!s)return null;
  const details=[...document.querySelectorAll('#equipment-market,#recent-battle,#known-places,#external-economy,.fold-section .personal-contract details')].filter(e=>e.open).map(e=>e.id?'#'+e.id:'#'+e.closest('.fold-section').id+' [data-contract-id="'+e.closest('[data-contract-id]').dataset.contractId+'"] details');
  const lists=[...document.querySelectorAll('#journey-journal .log')].map(e=>({scroll:e.scrollTop}));
  const focus=document.activeElement,action=focus?.getAttribute?.('onclick'),scope=focus?.closest?.('#local-people,#equipment-market,#todo,#quest-board,#town-market,#journey-journal,#journey-status,#page-tabs,#person-dialog,.page');
  let focusKey=null;
  if(action&&scope&&scope.id!=='person-dialog'){
    const root=scope.id?'#'+scope.id:scope.tagName.toLowerCase();
    const matches=[...scope.querySelectorAll('button,[data-map]')].filter(b=>b.getAttribute('onclick')===action);
    focusKey={root,action,index:matches.indexOf(focus)};
  }
  return {details,lists,focusKey,x:window.scrollX,y:window.scrollY};
}
function restoreMainUI(v){
  if(!v)return;
  for(const selector of v.details){const el=document.querySelector(selector);if(el)el.open=true}
  [...document.querySelectorAll('#journey-journal .log')].forEach((e,i)=>{if(v.lists[i])e.scrollTop=v.lists[i].scroll});
  const returned=keepFocus(v.focusKey);
  window.scrollTo(v.x,v.y);
  returned?.scrollIntoView({block:'nearest'});
}
let lifeAdjust=null,roadSetup=null;
const LIFE_ADJUST_PREF_KEY='wanderer_life_adjust_v1';
let lifeAdjustPrefs={};
function adjustmentDefaults(kind){return {kind,mode:'time',minutes:String(lifeConfig.duration[kind]),target:'1',income:'1',condition:kind==='explore'?'points':isGatherKind(kind)?'scarce':'both',limit:'',error:'',resourceId:gatherRulesEnabled()?gatherSelection(s,s.player,kind)?.id??'':''};}
function readLifeAdjustment(kind){
  let prefs=lifeAdjustPrefs;
  try{const stored=JSON.parse(localStorage.getItem(LIFE_ADJUST_PREF_KEY));if(stored&&typeof stored==='object'&&!Array.isArray(stored))prefs=stored;}catch(e){}
  const d=adjustmentDefaults(kind),p=prefs[kind];if(!p||typeof p!=='object')return d;
  const positive=v=>typeof v==='string'&&/^\d+$/.test(v)&&Number.isSafeInteger(Number(v))&&Number(v)>0;
  if(gatherRulesEnabled()&&isGatherKind(kind)&&gatherSelection(s,s.player,kind,p.resourceId))d.resourceId=p.resourceId||d.resourceId;
  if(positive(p.minutes))d.minutes=p.minutes;
  if(positive(p.target))d.target=p.target;
  if(positive(p.income))d.income=p.income;
  if(positive(p.limit))d.limit=p.limit;
  if(kind==='rest'&&['hp','stamina','both'].includes(p.condition))d.condition=p.condition;
  if(p.mode==='time'||(p.mode==='amount'&&isProduction(kind))||(p.mode==='income'&&kind==='work')||(p.mode==='condition'&&(kind==='rest'||gatherRulesEnabled()&&isGatherKind(kind)||kind==='explore'&&knownSpecialPoints().length)))d.mode=p.mode;
  return d;
}
function rememberLifeAdjustment(a){
  let prefs={...lifeAdjustPrefs};
  try{const stored=JSON.parse(localStorage.getItem(LIFE_ADJUST_PREF_KEY));if(stored&&typeof stored==='object'&&!Array.isArray(stored))prefs={...stored};}catch(e){}
  const {mode,minutes,target,income,condition,limit,resourceId}=a;prefs[a.kind]={mode,minutes,target,income,condition,limit,...(resourceId?{resourceId}:{})};lifeAdjustPrefs=prefs;
  try{localStorage.setItem(LIFE_ADJUST_PREF_KEY,JSON.stringify(prefs));}catch(e){}
}
function measureJourneyStatus(){
  const e=document.getElementById('journey-status'),root=document.documentElement;if(!e?.getBoundingClientRect||!root)return;
  const top=e.getBoundingClientRect().height;root.style.setProperty('--journey-status-height',Math.ceil(top+10)+'px');
  // Keep the trip page in view beside a longer page: pin its end when it is taller than the window.
  const trip=document.getElementById('page-trip');if(trip)root.style.setProperty('--trip-top',Math.floor(Math.min(top,window.innerHeight-trip.getBoundingClientRect().height))+'px');
}
if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('toggle',measureJourneyStatus,true);
if(typeof window!=='undefined')window.addEventListener('resize',measureJourneyStatus);
function render(){const v=captureMainUI();if(renderedJourney!==s){diaryView=s?.dead&&s.chronicle?'recap':'log';localPeopleExpanded=true;lifeAdjust=null;roadSetup=null;}else if(s?.playerActivity){lifeAdjust=null;roadSetup=null;}const turned=trackFight(),ended=!!s?.dead&&renderedJourney===s&&!renderedDead;if(ended){if(s.chronicle)diaryView='recap';uiPref.tab=!wideLayout||wideLayout.matches?'diary':'trip';saveUiPreference();}const heading=document.activeElement?.matches?.('.fight-head h2');renderPage();renderedJourney=s;renderedDead=!!s?.dead;measureJourneyStatus();restoreMainUI(v);const lines=document.querySelector?.('#page-lines .battle-lines');if(lines)lines.scrollTop=lines.scrollHeight;if(turned||ended)showTurningPoint(ended);else if(heading)document.querySelector('#page-fight h2,#journey-end h2')?.focus({preventScroll:true});if(s?.gatherDecision)showGatherDecision();}

function lifeName(kind){return textOf('ui.life.'+kind);}
function activityDisplayName(kind){return textOf(kind==='hunt'?'ui.life.hunt-prepare':'ui.life.'+kind);}
const lifeConditions=['hp','stamina','both'];
function lifeConditionText(condition){return textOf('ui.life.until-'+([...lifeConditions,'scarce'].includes(condition)?condition:'points'));}
// Gear is counted in pieces of its own.
function gearText(id,kind){return isGearKind(kind)?id+'-gear':id;}
function activityGoal(a){
  if(a.kind==='travel')return roadRouteLabel(a);
  if(a.kind==='localTravel'&&s.playerLocal?.path)return upperStart(localRouteLabel(s.playerLocal.path));
  if(a.stop.mode==='condition')return lifeConditionText(a.stop.condition);
  if(a.stop.mode==='income')return textOf('ui.activity.goal-income',{wage:a.wage,target:a.stop.target});
  if(a.stop.mode==='amount')return a.kind==='work'?textOf('ui.activity.goal-work',{done:a.produced,target:a.stop.target}):textOf(gearText('ui.activity.goal-gather',a.kind),{good:a.kind,done:a.produced,target:a.stop.target});
  return '';
}
function activitySummary(x){
  const parts=[],quiet=quietExploration(x);
  for(const id of x.checked??[])parts.push(pointText(checkedPoint(id)));
  if(x.discoveries)parts.push(textOf('ui.activity.found',{n:x.discoveries}));
  else if(x.kind==='explore'&&x.stop?.condition!=='points'&&!quiet&&!(banditHuntEnabled()&&banditKnownHere(s,s.player)))parts.push(textOf('ui.activity.found-none'));
  if(isGatherKind(x.kind))parts.push(textOf('ui.activity.gained',{good:x.kind,qty:x[x.kind]}));
  if(isCraft(x.kind))parts.push(textOf('ui.activity.gained',{good:x.kind,qty:x.produced}));
  if(x.wage&&x.kind!=='work')parts.push(textOf('ui.activity.duty-pay',{wage:x.wage}));
  if(x.kind==='work')parts.push(textOf('ui.activity.jobs',{n:x.produced}),textOf('ui.activity.market-food',{n:s.v===6?x.workGoods:x.produced}),x.stop.mode==='income'&&x.endMinute!==undefined?textOf('ui.activity.pay-target',{wage:x.wage,target:x.stop.target}):textOf('ui.activity.pay',{wage:x.wage}));
  if(['rest','inn','barracks'].includes(x.kind))parts.push(textOf('ui.activity.healed',{n:x.healed}));
  if(x.foodUsed)parts.push(textOf('ui.activity.ate',{n:x.foodUsed}));
  // A search without finds states its cost in the same sentence.
  if(!quiet)parts.push(staminaChangeText(x));
  if(x.cost)parts.push(textOf('ui.activity.paid',{cost:x.cost}));
  if(quiet)parts.push(textOf(quiet,{stamina:x.staminaChange}));
  return parts.join(' · ');
}
// A roadside activity broken off by an encounter resumes with only its remaining time and goal.
function interruptedRemainder(){
  const r=s?.activityResult;
  if(!r||r.reason!=='road-meeting'||r.outcome!=='interrupted'||!s.playerRoad||blocked()||!roadLifeAllowed(s.playerRoad,r.kind))return null;
  const duration=r.duration-(r.endMinute-r.startMinute),stop={...r.stop};
  if(stop.mode==='amount')stop.target-=isCraft(r.kind)?r.produced:r[r.kind];
  if(duration<1||!validLifeStop(r.kind,stop)||lifeStopMet(r.kind,stop,r.resourceId)||lifeActionReason(r.kind,r.resourceId))return null;
  return {kind:r.kind,duration,stop,resourceId:r.resourceId??null};
}
function resumeInterruptedActivity(){
  const a=interruptedRemainder();
  if(!a||!startLifeActivity(a.kind,a.duration,a.stop,null,'steady','passive',a.resourceId))return false;
  playLifeActivity();return true;
}
// A trip to an entrance broken off by a meeting goes on to that entrance, not to the far town.
function continueEncounteredTrip(){
  const r=s?.activityResult;
  if(r?.kind==='travel'&&r.entryTarget){if(approachRoadEntrance(r.entryTarget))playLifeActivity();else dismissActivityResult();}
  else continueRoadTrip();
}
function activityPanel(){
  const a=s.playerActivity,r=s.activityResult,work=s.v===6&&a?.kind==='work'?workReservationFor(s,s.player):null;
  if(a){
    const elapsed=s.worldMinute-a.startMinute,goal=activityGoal(a),leg=a.kind==='travel'?roadLeg(a):null,progress=leg?100*(1-roadRemaining(leg.road,leg.route)/leg.route.length):elapsed/a.duration*100;
    return '<div class="activity-panel" aria-label="'+uiText('ui.activity.now')+'"><div class="activity-main"><strong>'+activityDisplayName(a.kind)+'</strong><small>'+durationText(elapsed)+' / '+durationText(a.entryTarget?elapsed+roadLegMinutes(a):a.duration)+(goal?(['travel','localTravel'].includes(a.kind)?'<span class="wide-only"> · '+goal+'</span>':' · '+goal):'')+' · '+uiText(a.state==='paused'?'ui.activity.paused':'ui.activity.running')+'</small><div class="bar" aria-label="'+uiText('ui.activity.progress')+'"><i style="width:'+progress+'%"></i></div><small>'+activitySummary(a)+'</small>'+(work?'<small>'+uiText(work.type==='production'?'ui.activity.hired-production':'ui.activity.hired-service',{wage:work.wage,held:work.escrow})+'</small>':'')+(a.kind==='travel'?roadArrivalMarkup(a):a.kind==='localTravel'?'<small>'+uiText('ui.road.left',{left:roadLeftText(localRemaining(s.playerLocal.path))})+'</small>':'')+'</div><div class="activity-controls">'+(a.state==='paused'?btn(uiText('ui.activity.resume'),'resumeWaitActivity()'):btn(uiText('ui.activity.skip'),'skipLifePlayback()',false,'alt'))+(a.kind==='travel'?btn(uiText('ui.activity.stop-road'),'stopRoadTravel()',false,'alt'):btn(uiText('ui.activity.end'),'endWaitActivity()',false,'alt'))+'</div></div>';
  }
  const canContinueEncounter=r?.reason==='road-meeting'&&!!s.playerRoad&&!blocked(),interrupted=interruptedRemainder();
  if(r)return '<div class="activity-panel" aria-label="'+uiText('ui.activity.result')+'"><div class="activity-main"><strong>'+uiText('ui.activity.'+r.outcome,{activity:activityDisplayName(r.kind)})+'</strong><small>'+uiText('ui.activity.elapsed',{time:durationText(r.endMinute-r.startMinute)})+' · '+activitySummary(r)+'</small>'+(r.kind==='hunt'&&r.outcome==='completed'&&s.battle?'<small>'+uiText('ui.activity.enemy-found')+'</small>':'')+(resultReasonText(r)?'<small class="alert">'+esc(resultReasonText(r))+'</small>':'')+'</div><div class="activity-controls">'+(interrupted?btn(uiText('ui.activity.continue',{activity:activityDisplayName(interrupted.kind)}),'resumeInterruptedActivity()'):canContinueEncounter?btn(uiText('ui.activity.continue-trip'),'continueEncounteredTrip()'):'')+btn(uiText('ui.activity.dismiss'),'dismissActivityResult()',false,'alt')+'</div></div>';
  return '';
}
function lifeActionReason(kind,resourceId=null){
  if(blocked())return blockedReason();
  if(kind==='explore'&&!playerExplorationAvailable())return textOf('ui.life.no-explore');
  if(s.playerLocal&&!localTravelAllowed(kind))return textOf('ui.life.no-activity');
  if(gatherRulesEnabled()&&isGatherKind(kind)){const d=gatherSelection(s,s.player,kind,resourceId);if(!d)return textOf('ui.life.no-resource');if(believedCondition(d)==='depleted')return textOf(d.type==='cache'?'reason.cache-empty':'ui.life.resource-gone');}
  if(s.playerRoad&&!['heal','heal-salve'].includes(kind)&&!roadLifeAllowed(s.playerRoad,kind))return textOf('ui.life.not-on-road');
  if(LIFE_PRODUCTION.includes(kind)&&!CONFIG.life.enabled)return '生活活動未啟用';
  if(kind==='work'&&!workAvailable(s.player.loc))return s.v===6?textOf(s.workDeniedAt===s.worldMinute?'ui.life.not-hired':'ui.life.no-jobs'):'工作名額已滿';
  if(kind==='hunt'&&(banditHuntEnabled()?!banditKnownHere(s,s.player):s.towns[s.player.loc].danger===0))return banditHuntEnabled()?textOf('ui.life.find-bandits'):'當地無討伐目標';
  if(kind==='inn'&&s.player.gold<CONFIG.survival.innCost)return textOf('ui.life.no-gold');
  if(isCraft(kind)&&!craftReady(s.player,kind)){
    const c=s.player.craft,lack=c?null:craftNeeds(kind).find(([g,q])=>goodHeld(s.player,g)<q);
    if(c&&c.kind!==kind)return textOf('ui.life.other-craft',{good:c.kind});
    if(lack)return textOf('ui.life.no-material',{good:goodIds[lack[0]],need:lack[1],have:goodHeld(s.player,lack[0])});
    return isComplex(kind)&&!rentalHere(s.player,kind)?textOf('ui.life.need-station',{station:craftRecipe(kind).station}):textOf('reason.goods-cap');
  }
  if(kind==='heal'&&!s.player.herb)return textOf('ui.life.no-herb');
  if(kind==='heal-salve'&&!s.player.salve)return textOf('ui.life.no-salve');
  if(['heal','heal-salve'].includes(kind)&&s.player.hp===s.player.maxhp)return textOf('ui.life.hp-full');
  return '';
}
function lifeAdjustable(kind){return isGatherKind(kind)||isCraft(kind)||['explore','work','rest','wait'].includes(kind);}
function toggleLifeAdjust(kind){
  if(!lifeAdjustable(kind)||blocked()||lifeActionReason(kind)&&!(isGatherKind(kind)&&gatherRulesEnabled()&&knownGatherTargets(s,s.player,kind).some(d=>believedCondition(d)!=='depleted')))return;
  lifeAdjust=lifeAdjust?.kind===kind?null:readLifeAdjustment(kind);
  render();
}
function setLifeAdjustMode(value){if(lifeAdjust){lifeAdjust.mode=value;lifeAdjust.error='';render();}}
// part is 'mode' for the choice and 'field' for its number.
function lifeAmountText(kind,part){return kind==='work'?textOf('ui.life.amount-'+part+'-work'):textOf(part==='field'?gearText('ui.life.amount-field',kind):'ui.life.amount-'+part,{good:kind});}
function lifeAdjustmentPlan(a){
  const stop=a.mode==='income'?{mode:'income',target:Number(a.income)}:a.mode==='amount'?{mode:'amount',target:Number(a.target)}:a.mode==='condition'?{mode:'condition',condition:a.condition}:{mode:'time'};
  if(!validLifeStop(a.kind,stop))return null;
  const duration=a.mode==='time'?Number(a.minutes):a.limit===''?null:Number(a.limit);
  const limit=duration===null?defaultActivityLimit(a.kind,stop,a.resourceId):duration;
  if(lifeStopMet(a.kind,stop,a.resourceId))return {stop,duration,limit:0,met:true};
  if(!Number.isSafeInteger(limit)||limit<1||!Number.isSafeInteger(s.worldMinute+limit))return null;
  return {stop,duration,limit,met:false};
}
function lifeAdjustmentEstimate(a){
  const plan=lifeAdjustmentPlan(a);
  if(!plan)return {text:textOf('ui.estimate.invalid'),zero:false,invalid:true};
  if(plan.met)return {text:textOf(plan.stop.condition==='scarce'?'ui.estimate.already-scarce':'ui.estimate.met'),zero:false,met:true};
  const {stop,limit}=plan;
  let expected=limit,result='',zero=false,short='',notice='',count=0,pay=0,available=null,target=Infinity,half=false;
  if(LIFE_PRODUCTION.includes(a.kind)){
    const q=s.playerRoad?.production??s.player.lifeProgress,d=gatherRulesEnabled()&&isGatherKind(a.kind)?gatherSelection(s,s.player,a.kind,a.resourceId):null,condition=d?believedCondition(d):null,e=roadLifeEfficiency(lifeEfficiency(s.player.stamina))*(condition==='scarce'&&d.type!=='cache'?.5:condition==='depleted'?0:1),per=lifeConfig.duration[a.kind]*100;
    const remainder=d?playerGatherProgress(a.kind,d.id):q.loc!==undefined&&q.loc!==s.player.loc?0:q[a.kind];
    available=a.kind==='work'?payableWorkSlots(s.player.loc):Infinity;
    const wage=a.kind==='work'?workWage(s.player.loc):0;
    target=stop.mode==='income'?Math.ceil(stop.target/Math.max(1,wage)):stop.mode==='amount'?stop.target:Infinity;
    const need=Math.min(target,available);
    if(Number.isFinite(need)&&need>0)expected=Math.min(limit,Math.max(1,Math.ceil((need*per-remainder)/e)));
    count=Math.max(0,Math.min(available,Math.floor((remainder+expected*e)/per)));
    zero=count===0;
    if(a.kind==='work'){
      const partial=s.v===6&&count<need?Math.floor(wage*Math.max(0,remainder+expected*e-count*per)/per):0;
      pay=count*wage+partial;result=textOf(partial?'ui.estimate.work-part':'ui.estimate.work',{n:count,pay});
      short=textOf('ui.estimate.short-work',{n:count,pay});
      if(stop.mode==='income'&&pay<stop.target)notice=textOf('ui.estimate.low-income',{gap:stop.target-pay});
    }else{
      result=textOf('ui.life.sum-gather',{good:a.kind,n:count});
      short=textOf('ui.estimate.short-gather',{good:a.kind,n:count});
      if(condition==='scarce')notice=textOf('ui.estimate.scarce');
      if(d&&d.type!=='ordinary'&&playerObservationEnabled())notice=textOf('ui.estimate.seen',{seen:lastSeenText(d)});
    }
  }else if(isCraft(a.kind)){
    // As many batches as the time, the goal and the materials in hand allow.
    const r=craftRecipe(a.kind),c=s.player.craft,done=c?.units??0,e=roadLifeEfficiency(lifeEfficiency(s.player.stamina)),batches=Number(!!c)+Math.min(...craftNeeds(a.kind).map(([g,q])=>Math.floor(goodHeld(s.player,g)/q)));
    target=stop.mode==='amount'?stop.target:Infinity;
    const need=Math.min(Math.ceil(target/r.gives),batches);
    // Complex work also ends with the rental; half tells that a piece would be left unfinished by it.
    const wanted=Math.max(1,Math.ceil((need*craftUnits(a.kind)-done)/e)),left=isComplex(a.kind)?rentLeft(s.player,a.kind):Infinity,rental=left<Math.min(limit,wanted);
    expected=Math.min(limit,left,wanted);half=rental&&(done+expected*e)%craftUnits(a.kind)>0;
    count=Math.min(need,Math.floor((done+expected*e)/craftUnits(a.kind)))*r.gives;zero=count===0;
    result=textOf(gearText('ui.life.sum-craft',a.kind),{good:a.kind,n:count});short=textOf(gearText('ui.estimate.short-gather',a.kind),{good:a.kind,n:count});
    if(rental)notice=textOf('ui.estimate.rental-ends',{left:durationText(left)});
    else if(batches*r.gives<target&&Number.isFinite(target))notice=textOf(gearText('ui.estimate.few-materials',a.kind),{n:batches*r.gives});
  }else if(stop.mode==='condition')expected=Math.min(limit,defaultActivityLimit(a.kind,stop));
  // How long the stock lasts is not known, so only the latest end is told.
  const lead=stop.condition==='scarce'?textOf('ui.estimate.until-scarce',{time:durationText(limit)}):'';
  const time=durationText(expected),ends=worldTimeLabel(s.worldMinute+expected),detail=a.kind==='work'?textOf('ui.estimate.ends-work',{time:ends,n:available}):textOf('ui.estimate.ends',{time:ends});
  const text=lead?lead+(notice?' '+notice:''):(result?textOf('ui.estimate.time-result',{time,result}):textOf('ui.estimate.time',{time}))+' '+detail+(notice?' '+notice:'');
  const warningResult=a.kind==='work'?textOf('ui.warning.income',{pay}):result;
  return {text,lead,time,result,detail,notice,zero,half,short,expected,plan,count,pay,target,warningResult};
}
function estimateLifeAdjustment(a){return lifeAdjustmentEstimate(a).text;}
function lifeEstimateMarkup(est){
  if(est.invalid||est.met)return '<span'+(est.invalid?' class="alert"':'')+'>'+esc(est.text)+'</span>';
  if(est.lead)return '<span>'+esc(est.lead)+'</span>'+(est.notice?'<span class="alert life-estimate-notice">'+esc(est.notice)+'</span>':'');
  return '<span>'+(est.result?uiMarkup('ui.estimate.time-result',{time:est.time},'result','<span'+(est.zero?' class="alert"':'')+'>'+esc(est.result)+'</span>'):uiText('ui.estimate.time',{time:est.time}))+'</span><span class="life-estimate-detail">'+esc(est.detail)+'</span>'+(est.notice?'<span class="alert life-estimate-notice">'+esc(est.notice)+'</span>':'');
}
function updateLifeAdjust(key,value){
  if(!lifeAdjust)return;
  lifeAdjust[key]=value;
  const e=document.getElementById('life-estimate'),est=lifeAdjustmentEstimate(lifeAdjust);
  if(e)e.innerHTML=lifeEstimateMarkup(est);
}
function openLifeWarning(a,est){
  const d=document.getElementById('life-warning-dialog');
  if(!d?.showModal||d.open)return false;
  const canExtend=est.half&&!rentRefusal(s.player,craftRecipe(a.kind).station);
  d._pending={adjustment:{...a},journey:s,minute:s.worldMinute};
  d.innerHTML='<div class="person-modal-heading"><div><h2 id="life-warning-title">'+uiText('ui.warning.title')+'</h2><small>'+esc(lifeName(a.kind))+'</small></div>'+btn(uiText('ui.dialog.close'),'closeLifeWarning()',false,'alt')+'</div><div class="life-warning-content"><p id="life-warning-estimate">'+uiMarkup(a.kind==='work'?'ui.warning.work':'ui.warning.gather',{time:est.time},'result','<span class="alert">'+esc(est.warningResult)+'</span>')+'</p><p>'+(est.half?uiText('ui.warning.rental',{station:craftRecipe(a.kind).station,left:durationText(rentLeft(s.player,a.kind))}):uiText(s.v===6&&a.kind==='work'?'ui.warning.work-ask':isCraft(a.kind)?'ui.warning.craft-ask':'ui.warning.gather-ask'))+'</p></div><div class="actions life-warning-actions">'+btn(uiText('ui.dialog.no'),'closeLifeWarning()',false,'alt')+btn(uiText('ui.warning.start'),'confirmLifeWarning()',false,canExtend?'alt':'')+(canExtend?btn(uiText('ui.warning.extend',{hours:CONFIG.workshop.minutes/60,cost:CONFIG.workshop.fee}),'extendLifeWarning()'):'')+'</div>';
  d.showModal();d.querySelector('.life-warning-actions button')?.focus();return true;
}
function showGatherDecision(){
  const d=document.getElementById('life-warning-dialog'),e=s?.gatherDecision;
  if(!e||!d?.showModal||d.open)return false;
  const r=resourceById(e.resourceId),name=goodName(r.kind);
  d.innerHTML='<div class="person-modal-heading"><div><h2 id="life-warning-title">'+uiText('ui.tie.title')+'</h2><small>'+esc(name+' · '+gatherTargetName(r))+'</small></div></div>'+
    '<div class="life-warning-content"><p id="life-warning-estimate">'+uiText('ui.tie.reason')+'</p><p>'+uiText('ui.tie.note')+'</p></div>'+
    '<div class="actions life-warning-actions">'+btn(uiText('ui.tie.stop'),"resolveGatherDecision('stop')",false,'alt')+btn(uiText('ui.tie.continue'),"resolveGatherDecision('continue')")+'</div>';
  d.showModal();d.querySelector('.life-warning-actions button')?.focus();return true;
}
function closeLifeWarning(){
  if(s?.gatherDecision)return false;
  const d=document.getElementById('life-warning-dialog');if(!d?.open)return false;
  delete d._pending;d.close();return true;
}
function lifeWarningBackdrop(e){
  if(e.target!==e.currentTarget)return;
  const r=e.currentTarget.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeLifeWarning();
}
function confirmLifeWarning(){const a=takeLifeWarning();return !!a&&startRememberedAdjustment(a,true);}
// More time first, then the same work; it asks again if even that is too short.
function extendLifeWarning(){const a=takeLifeWarning();return !!a&&playerRent(craftRecipe(a.kind).station)&&startRememberedAdjustment(a);}
function takeLifeWarning(){
  const d=document.getElementById('life-warning-dialog'),p=d?._pending;
  if(!d?.open||!p)return null;
  closeLifeWarning();
  return s===p.journey&&s.worldMinute===p.minute?p.adjustment:null;
}
function startRememberedAdjustment(a,warned=false){
  if(lifeActionReason(a.kind,a.resourceId))return false;
  const est=lifeAdjustmentEstimate(a),plan=est.plan;
  if(!plan||plan.met)return false;
  if((est.zero||est.half)&&!warned){openLifeWarning(a,est);return false;}
  if(!startLifeActivity(a.kind,plan.duration,plan.stop,null,'steady','passive',a.resourceId||null))return false;
  rememberLifeAdjustment(a);lifeAdjust=null;render();playLifeActivity();return true;
}
function runRememberedLifeAdjustment(kind){return startRememberedAdjustment(readLifeAdjustment(kind));}
function submitLifeAdjust(event){
  event?.preventDefault();
  const a=lifeAdjust;if(!a)return false;
  const est=lifeAdjustmentEstimate(a);
  if(est.invalid||est.met){a.error=est.text;render();return false;}
  startRememberedAdjustment(a);
  return false;
}
function resetLifeAdjustment(){
  if(!lifeAdjust||blocked())return false;
  lifeAdjust=adjustmentDefaults(lifeAdjust.kind);
  rememberLifeAdjustment(lifeAdjust);render();return true;
}
function lifeAdjustmentSummary(a){
  const plan=lifeAdjustmentPlan(a);
  if(a.mode==='time')return durationText(Number(a.minutes));
  let text=a.mode==='condition'?lifeConditionText(a.condition):a.mode==='income'?textOf('ui.life.sum-income',{income:a.income}):a.kind==='work'?textOf('ui.life.sum-work',{n:a.target}):textOf(isCraft(a.kind)?gearText('ui.life.sum-craft',a.kind):'ui.life.sum-gather',{good:a.kind,n:a.target});
  const scarce=a.mode==='condition'&&a.condition==='scarce';
  if(['amount','income'].includes(a.mode)||(scarce?!plan?.met:a.limit!==''))text+=' · '+textOf('ui.life.sum-limit',{time:plan&&!plan.met?durationText(plan.limit):textOf('duration.unknown')});
  return text;
}
function lifeAdjustmentForm(){
  if(!lifeAdjust||blocked())return '';
  const a=lifeAdjust,modes=[['time',textOf('ui.life.by-time')],...(isProduction(a.kind)?[['amount',lifeAmountText(a.kind,'mode')],...(gatherRulesEnabled()&&isGatherKind(a.kind)?[['condition',lifeConditionText('scarce')]]:[])]:a.kind==='rest'?[['condition',textOf('ui.life.by-condition')]]:a.kind==='explore'&&knownSpecialPoints().length?[['condition',lifeConditionText('points')]]:[]),...(a.kind==='work'?[['income',textOf('ui.life.by-income')]]:[])],est=lifeAdjustmentEstimate(a);
  const field=(key,label,value,required=true)=>'<label>'+label+'<input type="number" name="'+key+'" min="1" step="1" '+(required?'required':'')+' value="'+esc(value)+'" oninput="updateLifeAdjust(\''+key+'\',this.value)"></label>';
  const choices=gatherRulesEnabled()?knownGatherTargets(s,s.player,a.kind):[],selection=choices.length>1?'<label>'+uiText('ui.life.target')+'<select aria-label="'+uiText('ui.life.target')+'" onchange="updateLifeAdjust(\'resourceId\',this.value)">'+choices.map(d=>'<option value="'+esc(d.id)+'" '+(d.id===a.resourceId?'selected':'')+'>'+esc(d.type!=='ordinary'&&playerObservationEnabled()?textOf('ui.life.target-seen',{target:gatherTargetName(d),seen:lastSeenText(d)}):resourceStock(s,d.id)===0?textOf('ui.life.target-empty',{target:gatherTargetName(d)}):gatherTargetName(d))+'</option>').join('')+'</select></label>':'';
  return '<form id="life-adjust" class="life-adjust" onsubmit="return submitLifeAdjust(event)"><strong>'+uiText('ui.life.adjust-title',{activity:lifeName(a.kind)})+'</strong>'+selection+'<label>'+uiText('ui.life.stop-by')+'<select aria-label="'+uiText('ui.life.stop-by')+'" onchange="setLifeAdjustMode(this.value)">'+modes.map(([v,label])=>'<option value="'+v+'" '+(a.mode===v?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label>'+
    (a.mode==='time'?field('minutes',uiText('ui.life.minutes'),a.minutes):a.mode==='amount'?field('target',esc(lifeAmountText(a.kind,'field')),a.target):a.mode==='income'?field('income',uiText('ui.life.income'),a.income):a.kind!=='rest'?'':'<label>'+uiText('ui.life.by-condition')+'<select aria-label="'+uiText('ui.life.by-condition')+'" onchange="updateLifeAdjust(\'condition\',this.value)">'+lifeConditions.map(v=>'<option value="'+v+'" '+(a.condition===v?'selected':'')+'>'+esc(lifeConditionText(v))+'</option>').join('')+'</select></label>')+
    (a.mode==='time'?'':field('limit',uiText('ui.life.limit'),a.limit,false))+
    '<button type="submit">'+uiText('ui.life.start')+'</button><button type="button" class="alt" onclick="resetLifeAdjustment()">'+uiText('ui.life.reset')+'</button><small id="life-estimate">'+lifeEstimateMarkup(est)+'</small>'+(a.error?'<small class="alert">'+esc(a.error)+'</small>':'')+'</form>';
}
function externalEconomyPanel(){
  if(!externalEconomyEnabled()||playerOutsideTown())return '';
  const i=s.player.loc,x=s.externalEconomy.rows[i],traded=a=>a.filter((_,g)=>!materialRule(g)?.local&&!materialRule(g)?.noContract),sum=a=>a.reduce((v,k)=>v+BigInt(k),0n).toString();
  return '<details class="panel" id="external-economy"><summary>'+uiText('ui.economy.title')+'</summary><small>'+uiText('ui.economy.note')+'</small><div class="muted">'+uiText('ui.economy.industry',{income:String(x.revenue),upkeep:String(x.maintenance),unpaid:String(x.unmetMaintenance)})+'</div>'+(defenseSupportEnabled()&&i===GARRISON.loc?'<div class="muted">'+uiText('ui.economy.defense',{total:String(s.externalEconomy.defenseSupport),days:String(defenseSupportQuote().period),amount:String(defenseSupportQuote().amount)})+'</div>':'')+'<div class="muted">'+uiText('ui.economy.trade',{out:traded(x.exports).join(textOf('list.slash')),earned:sum(x.exportGold),bought:traded(x.imports).join(textOf('list.slash')),spent:sum(x.importGold)})+'</div></details>';
}
function garrisonPanel(){
  if(!garrisonEnabled()||s.player.loc!==GARRISON.loc||playerOutsideTown())return '';
  const p=s.player,c=GARRISON,q=garrisonContract(s,p),hire=q?[]:garrisonHireReasons(),shift=q?garrisonShiftReasons():[],barracks=q?garrisonBarracksReasons():[];
  return '<div class="panel"><h2>'+uiText('ui.garrison.title')+'</h2>'+(q?'<small>'+uiText('ui.garrison.status',{done:String(garrisonCount(q.mask)),pay:q.escrow,food:String(q.food),time:durationText(q.until-s.worldMinute)})+'</small><div class="actions">'+btn(uiText('ui.garrison.shift'),"runLifeActivity('garrison')",!!shift.length)+btn(uiText('ui.garrison.rest'),"runLifeActivity('barracks')",!!barracks.length)+btn(uiText('ui.garrison.leave'),'playerCancelGarrison()',blocked(),'alt')+'</div>'+groupedActionReasons([{name:textOf('ui.garrison.shift-name'),reasons:shift},{name:lifeName('barracks'),reasons:barracks}]):'<small>'+uiText('ui.garrison.offer',{used:String(s.garrisonState.contracts.length),slots:String(c.slots),attack:String(abilityScore(p,'attack')),defend:String(abilityScore(p,'defend'))})+'</small><div class="actions">'+btn(uiText('ui.garrison.apply'),'playerHireGarrison()',!!hire.length)+'</div>'+actionReasons(hire))+'</div>';
}
function securityPanel(){
  if(!securityEnabled())return '';
  const p=s.player,duties=[];
  const terms=type=>textOf('ui.security.terms',{time:durationText(SECURITY_DUTIES[type].minutes),wage:SECURITY_DUTIES[type].wage});
  const add=(name,detail,action,type,road=null)=>duties.push({name,detail,action,reasons:securityReasons(type,road)});
  if(!playerOutsideTown()){
    add(lifeName('guard'),terms('guard'),"startPlayerSecurity('guard')",'guard');
    for(const to of adj(p.loc))add(textOf('ui.security.patrol',{place:townId(to)}),textOf('ui.security.patrol-terms',{wage:SECURITY_DUTIES.patrol.wage}),"startPlayerSecurity('patrol',"+to+")",'patrol',roadBetween(p.loc,to).id);
  }else if(s.playerLocal?.placeId)add(textOf('ui.security.search'),terms('search'),"startPlayerSecurity('search')",'search');
  // A reason shared by every duty appears once; the others stay beside their own duty.
  const shared=duties.length?duties[0].reasons.filter(r=>duties.every(d=>d.reasons.includes(r))):[];
  return duties.length?'<div class="panel" id="security-duties"><h2>'+uiText('ui.security.title')+'</h2><small>'+uiText('ui.security.note')+'</small>'+actionReasons(shared)+
    duties.map(d=>'<div class="row"><div class="duty-info"><strong>'+esc(d.name)+'</strong> <small>'+esc(d.detail)+'</small>'+actionReasons(d.reasons.filter(r=>!shared.includes(r)))+'</div><button onclick="'+d.action+'" aria-label="'+uiText('ui.security.accept-label',{duty:d.name})+'" '+(d.reasons.length?'disabled':'')+'>'+uiText('ui.security.accept')+'</button></div>').join('')+'</div>':'';
}
const resourceStateNames={available:'充足',scarce:'稀少',depleted:'暫無'};
function conditionName(c){return Object.hasOwn(resourceStateNames,c)?TEXT_VARIABLES.condition.show(c):textOf('ui.seen.unknown');}
function lastSeenText(d){
  const r=s.player.placeKnowledge.resources[d.id];
  const condition=conditionName(r.condition);
  return r.observedAt===null?textOf('ui.seen.undated',{condition}):textOf('ui.seen.dated',{condition,time:worldTimeLabel(r.observedAt)});
}
function checkedPoint(id){return {id,condition:s.player.placeKnowledge.resources[id].condition};}
function checkKnownPoints(){runLifeActivity('explore',Math.max(1,knownSpecialPoints().length),{mode:'condition',condition:'points'});}
// What can never happen here is left out; what is only unavailable right now stays and says why.
function lifeActionOffered(kind){
  if(kind==='hunt'&&banditHuntEnabled()&&!banditKnownHere(s,s.player))return false;
  if(isComplex(kind)&&(playerOutsideTown()||!stationSlots(s.player.loc,craftRecipe(kind).station)))return false;
  const trip=s.playerLocal?null:playerTrip();
  if(trip?.road&&!['heal','heal-salve'].includes(kind)&&!roadLifeAllowed(trip,kind))return false;
  return !gatherRulesEnabled()||(!isGatherKind(kind)||knownGatherTargets(s,s.player,kind).length>0)&&(!s.playerLocal||localTravelAllowed(kind));
}
function lifeActionsPanel(){
  const specs=[
    ...(playerExplorationAvailable()?[['explore',lifeName('explore'),durationText(lifeConfig.duration.explore),"runRememberedLifeAdjustment('explore')"]]:[]),
    ...(playerExplorationAvailable()&&knownSpecialPoints().length?[['explore',lifeName('points'),textOf('ui.life.points-note',{time:durationText(knownSpecialPoints().length)}),'checkKnownPoints()',lifeName('points')]]:[]),
    ['food',lifeName('food'),durationText(lifeConfig.duration.food),'gather(0)'],
    ['herb',lifeName('herb'),durationText(lifeConfig.duration.herb),'gather(1)'],
    ...MATERIAL_WORK.map(k=>[k,lifeName(k),durationText(lifeConfig.duration[k]),'gather('+goodIds.indexOf(k)+')']),
    ...[...CRAFT_KINDS,...COMPLEX_KINDS].map(k=>[k,lifeName(k),durationText(lifeConfig.duration[k]),"runRememberedLifeAdjustment('"+k+"')"]),
    ['work',lifeName('work'),durationText(lifeConfig.duration.work)+' · '+textOf('ui.life.per-job',{wage:workWage(s.player.loc)}),'townWork()'],
    ['hunt',lifeName('hunt'),minuteNpcEnabled()?textOf('ui.life.prepare',{time:durationText(lifeConfig.huntMinutes)}):'暫耗 1 日','hunt()'],
    ['rest',lifeName('rest'),durationText(lifeConfig.duration.rest)+' · '+textOf('ui.life.free'),'freeRest()'],
    ['inn',lifeName('inn')+' · '+CONFIG.survival.innCost+' G',durationText(lifeConfig.duration.inn)+' · '+CONFIG.survival.innCost+' G','rest()'],
    ['wait',lifeName('wait'),durationText(lifeConfig.duration.wait),'waitHour()'],
    ['heal',lifeName('heal'),textOf('ui.life.heal-note',{n:CONFIG.survival.herbRecovery}),'heal()'],
    ...(CRAFT_GOODS?[['heal-salve',lifeName('heal-salve'),textOf('ui.life.heal-note',{n:CONFIG.survival.salveRecovery}),"heal('salve')"]]:[])
  ];
  return '<div class="panel" id="life-actions"><h2 class="life-actions-heading">'+uiText('ui.life.title')+' <small>'+dateHint(textOf('ui.life.help'),s.v===6?joinSentences(textOf('ui.life.help-text'),CRAFT_GOODS&&textOf('ui.life.help-craft'),WORKSHOP_GOODS&&textOf('ui.life.help-station')):'採集及勞作按有效時間累積，未完成進度依原條件保留。預估依目前效率與需求，未計技能／工具額外加成；體力、供需及事件會改變結果。工作需求滿足時提前停止，收入超額全付。旅館固定時長，一次付費。','life-actions')+'</small></h2><div class="life-actions-grid">'+specs.filter(([kind])=>lifeActionOffered(kind)).map(([kind,label,sub,action,plain])=>{
    const remembered=lifeAdjustable(kind)?readLifeAdjustment(kind):null,reason=lifeActionReason(kind,remembered?.resourceId),adjust=!plain&&lifeAdjustable(kind),canAdjust=!reason||!blocked()&&gatherRulesEnabled()&&isGatherKind(kind)&&knownGatherTargets(s,s.player,kind).some(d=>believedCondition(d)!=='depleted');
    let mainReason=reason,warning='',condition='';
    if(adjust&&CONFIG.minuteLife.enabled){
      const a=remembered;
      const d=gatherRulesEnabled()&&isGatherKind(kind)?gatherSelection(s,s.player,kind,a.resourceId):null;
      sub=lifeAdjustmentSummary(a)+(d&&d.type!=='ordinary'?' · '+gatherTargetName(d):'')+(kind==='work'?' · '+textOf('ui.life.per-job',{wage:workWage(s.player.loc)}):kind==='rest'?' · '+textOf('ui.life.free'):isCraft(kind)?' · '+recipeText(kind):'');
      action="runRememberedLifeAdjustment('"+kind+"')";
      if(!reason){
        const est=lifeAdjustmentEstimate(a);
        if(est.met||est.invalid)mainReason=est.text;
        else if(est.zero)warning=est.short;
        if(d&&playerObservationEnabled()&&!mainReason){
          // A remembered point shows what was seen; the guess that it has regrown is said as a guess.
          const known=believedCondition(d),seen=d.type==='ordinary'?known:s.player.placeKnowledge.resources[d.id].condition;
          if(Object.hasOwn(resourceStateNames,seen))condition=' · <span class="resource-condition'+(known==='scarce'?' alert':'')+'">'+(d.type==='ordinary'?esc(conditionName(seen)):uiText(seen===known?'ui.life.seen-last':'ui.life.seen-recovered',{condition:seen}))+'</span>';
        }
      }
    }
    return '<div class="life-action"><button class="life-main" type="button" aria-label="'+esc(label)+'" onclick="'+action+'" '+(mainReason?'disabled':'')+'><strong>'+esc(plain??lifeName(kind))+'</strong><small>'+esc(sub)+condition+'</small>'+(mainReason?'<small class="alert">'+moneyMarkup(mainReason)+'</small>':warning?'<small class="alert">'+moneyMarkup(warning)+'</small>':'')+'</button>'+
      (adjust?'<button class="alt life-adjust-button" type="button" aria-label="'+uiText('ui.life.adjust-label',{activity:lifeName(kind)})+'" aria-expanded="'+(lifeAdjust?.kind===kind)+'" onclick="toggleLifeAdjust(\''+kind+'\')" '+(canAdjust?'':'disabled')+'>'+uiText('ui.life.adjust')+'</button>':'')+'</div>';
  }).join('')+'</div>'+unfinishedCraftMarkup()+lifeAdjustmentForm()+'</div>';
}
function recipeText(kind){
  const r=craftRecipe(kind);
  return isComplex(kind)?textOf('ui.life.recipe-station',{goods:craftNeeds(kind).map(([g,qty])=>({good:goodIds[g],qty})),station:r.station}):textOf('ui.life.recipe',r);
}
function unfinishedCraftMarkup(){
  const c=s.player.craft;if(!c||s.playerActivity&&isCraft(s.playerActivity.kind))return '';
  return '<div class="row unfinished-craft"><div><strong>'+uiText('ui.life.unfinished',{good:c.kind,done:Math.floor(c.units/craftUnits(c.kind)*100)+'%'})+'</strong><small>'+(isComplex(c.kind)?uiText('ui.life.unfinished-note-station',{station:craftRecipe(c.kind).station}):uiText('ui.life.unfinished-note'))+'</small></div>'+btn(uiText('ui.life.discard'),'dropCraft()',blocked(),'alt')+'</div>';
}
function hudLocation(){if(s.playerLocal)return playerLocalLabel();const a=playerTrip();return a?textOf(s.playerRoad?'place.stopped':'place.moving',{place:roadRouteLabel(a)}):placeName(townId(s.player.loc));}
function journeyStatusMarkup(){
  const p=s.player,current=k=>k===currentTab()?'aria-current="page"':'',place=hudLocation(),time=worldTimeLabel(s.worldMinute);
  return '<header id="journey-status"><div class="stats player-hud" id="player-hud">'+
    '<button type="button" class="hud-name" data-tab="self" aria-label="'+uiText('ui.hud.view-self',{name:p.name})+'" onclick="setTab(\'self\')" '+current('self')+'>'+esc(p.name)+'</button>'+
    '<div class="hud-primary"><span class="hud-clock" aria-label="'+esc(place)+' · '+time+'"><span class="hud-location">'+esc(place)+'</span><span class="hud-time">'+esc(worldTimeLabel(s.worldMinute,'time.label-short'))+'</span></span>'+
      stat(uiText('ui.stat.hp'),p.hp+'/'+p.maxhp,'<div class="bar"><i style="width:'+p.hp/p.maxhp*100+'%"></i></div>')+stat(uiText('ui.stat.satiety'),lifePercent(p.satiety))+stat(uiText('ui.stat.stamina'),lifePercent(p.stamina))+(p.foodShortage?'<small class="alert hud-food-warning">'+uiText('ui.hud.food-short')+'</small>':'')+'</div>'+
    '<div class="hud-secondary">'+stat(uiText('ui.stat.gold'),moneyText(p.gold))+stat(uiText('ui.stat.food'),p.food)+stat(uiText('ui.stat.herb'),p.herb)+'</div>'+
    '<button type="button" class="hud-settings" data-tab="set" onclick="setTab(\'set\')" '+current('set')+'>'+uiText('ui.tab.set')+'</button></div>'+activityPanel()+'</header>';
}
function renderLifeFrame(){
  // Retain live controls and their focus while the real clock advances.
  const root=document.getElementById('journey-status');
  if(!root||renderedJourney!==s||storageError){render();return;}
  const scratch=document.createElement('div');scratch.innerHTML=journeyStatusMarkup();
  const refresh=(selector)=>{const from=scratch.querySelector(selector),to=root.querySelector(selector);if(from&&to&&to.innerHTML!==from.innerHTML)to.innerHTML=from.innerHTML;};
  refresh('.hud-primary');refresh('.activity-main');
  const roadMarker=document.getElementById('road-player-dot'),trip=playerTrip();
  if(roadMarker&&s.player){const p=actorPlacePosition(s,s.player);if(p.kind!=='place'){const [x,y]=mapPosition(p);roadMarker.setAttribute('cx',x.toFixed(1));roadMarker.setAttribute('cy',y.toFixed(1));}}
  const summary=document.getElementById('road-position-summary');if(summary&&trip)summary.textContent=roadPositionSummary(trip);
  const modeSelect=document.querySelector('select[aria-label="'+uiText('ui.road.mode')+'"]');if(trip&&modeSelect&&document.activeElement!==modeSelect)modeSelect.value=trip.road.mode;
  const from=scratch.querySelectorAll('.hud-secondary .stat'),to=root.querySelectorAll('.hud-secondary .stat');
  from.forEach((e,i)=>{if(to[i]&&to[i].innerHTML!==e.innerHTML)to[i].innerHTML=e.innerHTML;});
  const self=document.getElementById('self-summary');
  if(self){scratch.innerHTML=selfSummary();if(self.innerHTML!==scratch.innerHTML)self.innerHTML=scratch.innerHTML;}
  for(const [id,markup] of [['self-gear',selfGearMarkup],['place-intel',placeIntelMarkup],...(s.chronicle?[['diary-goals',goalsMarkup],['diary-recap',recapMarkup]]:[])]){
    const el=document.getElementById(id);if(!el||el.contains(document.activeElement))continue;
    scratch.innerHTML=markup();if(el.innerHTML!==scratch.innerHTML)el.innerHTML=scratch.innerHTML;
  }
  // Refresh observations without replacing focused controls or open date hints.
  const safe=el=>el&&!el.contains(document.activeElement)&&!el.querySelector('.date-hint-trigger[aria-expanded="true"]')&&!el.matches(':hover');
  const deliveryCache=new Map();
  for(const el of document.querySelectorAll('[data-delivery-town],[data-delivery-person]')){
    if(!el.getClientRects().length)continue;
    const key=el.dataset.deliveryTown!==undefined?'town:'+el.dataset.deliveryTown:'person:'+el.dataset.deliveryPerson;
    if(!deliveryCache.has(key)){
      const n=el.dataset.deliveryPerson!==undefined?contractActor(Number(el.dataset.deliveryPerson)):null;
      deliveryCache.set(key,n?contractDistance(n):el.dataset.deliveryTown!==undefined?deliveryDistance(Number(el.dataset.deliveryTown)):textOf('ui.distance.gone'));
    }
    const value=deliveryCache.get(key);if(el.textContent!==value)el.textContent=value;
  }
  const local=document.getElementById('local-people-body');
  scratch.innerHTML=localPeople();
  const nextLocal=scratch.querySelector('#local-people-body');
  if(safe(local)&&nextLocal&&local.innerHTML!==nextLocal.innerHTML){
    local.innerHTML=nextLocal.innerHTML;
    const title=document.querySelector('#local-people-title button'),nextTitle=scratch.querySelector('#local-people-title button');
    if(title&&nextTitle)title.innerHTML=nextTitle.innerHTML;
  }
  const world=document.getElementById('world-people');
  if(safe(world)){
    const next=worldPeopleRows(),list=world.querySelector('#world-people-list');
    scratch.innerHTML=next;if(list.innerHTML!==scratch.innerHTML)list.innerHTML=scratch.innerHTML;
  }
  const log=document.querySelector('#journey-journal .log');
  if(safe(log)&&log.scrollTop<2){
    scratch.innerHTML=journalMarkup();const nextLog=scratch.querySelector('.log');
    if(nextLog&&log.innerHTML!==nextLog.innerHTML)log.innerHTML=nextLog.innerHTML;
  }
  measureJourneyStatus();
}
// Display preferences only. They never enter the journey or its save.
const UI_PREF_KEY='wanderer_ui_pref_v1',UI_TABS=['trip','town','people','self','diary','set'];
const uiPref={tab:'trip',theme:'paper',size:'normal',lang:'zh-Hant',closed:[]};
// Each language is offered under its own name.
const UI_LANGUAGES=[['zh-Hant','中文'],['en','English']];
// A new player starts in the browser's language: Chinese for any kind of Chinese, English for the rest.
// Anyone who already has something stored by the game stays in Chinese until they choose.
function firstLanguage(){
  if(typeof window==='undefined')return 'zh-Hant';
  try{if(Object.keys(localStorage).some(k=>k.startsWith('wanderer_')))return 'zh-Hant';}catch(e){}
  const wanted=window.navigator?.languages?.[0]??window.navigator?.language??'zh';
  return /^zh\b/i.test(wanted)?'zh-Hant':'en';
}
// Collapsible page sections, open by default; uiPref.closed lists the ones the player closed.
const FOLD_SECTIONS=['market','todo','quests'];
function sectionOpen(key){return !uiPref.closed.includes(key)}
function toggleSection(key){if(!FOLD_SECTIONS.includes(key))return false;uiPref.closed=sectionOpen(key)?[...uiPref.closed,key]:uiPref.closed.filter(k=>k!==key);saveUiPreference();render();return true}
function foldSection(key,id,title,body){
  const open=sectionOpen(key);
  return '<section class="fold-section" id="'+id+'" aria-labelledby="'+id+'-title"><h3 id="'+id+'-title"><button type="button" class="local-people-toggle" aria-expanded="'+open+'" aria-controls="'+id+'-body" onclick="toggleSection(\''+key+'\')">'+title+'<span aria-hidden="true">'+esc(textOf(open?'ui.fold.collapse':'ui.fold.expand'))+'</span></button></h3><div id="'+id+'-body"'+(open?'':' hidden')+'>'+body+'</div></section>';
}
function readUiPreference(){
  let chosen=false;
  try{
    const p=JSON.parse(localStorage.getItem(UI_PREF_KEY));
    if(UI_LANGUAGES.some(([id])=>id===p?.lang)){uiPref.lang=p.lang;chosen=true;}
    if(UI_TABS.includes(p?.tab))uiPref.tab=p.tab;
    if(['paper','night'].includes(p?.theme))uiPref.theme=p.theme;
    if(['normal','large'].includes(p?.size))uiPref.size=p.size;
    if(Array.isArray(p?.closed))uiPref.closed=FOLD_SECTIONS.filter(k=>p.closed.includes(k));
  }catch(e){}
  if(!chosen){
    uiPref.lang=firstLanguage();
    // Kept at once, or the journey saved next would look like an existing player's.
    if(uiPref.lang!=='zh-Hant')saveUiPreference();
  }
}
function saveUiPreference(){try{localStorage.setItem(UI_PREF_KEY,JSON.stringify(uiPref));}catch(e){}}
// The open book shows the trip page beside another tab; narrow screens show one page.
const wideLayout=typeof window!=='undefined'&&window.matchMedia?window.matchMedia('(min-width:821px)'):null;
function fighting(){return !!s&&(!!s.battle||!!fightView?.result);}
function currentTab(){if(fighting())return fightView?.side??'fight';return uiPref.tab==='trip'&&(!wideLayout||wideLayout.matches)?'town':uiPref.tab;}
function tabVisible(k){if(fighting())return k===currentTab()||k==='lines'&&!fightView?.side||k==='fight'&&(!wideLayout||wideLayout.matches);return k===currentTab()||k==='trip'&&(!wideLayout||wideLayout.matches);}
function applyTab(){
  closeDateHints();document.querySelector('.book')?.classList.toggle('fighting',fighting()&&tabVisible('fight'));
  document.querySelectorAll('.page').forEach(e=>{e.hidden=!tabVisible(e.dataset.page);});
  document.querySelectorAll('[data-tab]').forEach(e=>{if(e.dataset.tab===currentTab())e.setAttribute('aria-current','page');else e.removeAttribute('aria-current');});
}
function setTab(k){
  // A fight keeps its own page; only the own page and the settings open beside it.
  if(fighting()){if(!['fight','self','set'].includes(k))return false;fightView.side=k==='fight'?null:k;applyTab();window.scrollTo(0,0);return true;}
  if(!UI_TABS.includes(k)||!s)return false;
  uiPref.tab=k;saveUiPreference();applyTab();window.scrollTo(0,0);return true;
}
function applyDisplay(){
  textLanguage=uiPref.lang;
  const root=document.documentElement;if(!root?.dataset)return;
  root.dataset.theme=uiPref.theme;root.dataset.size=uiPref.size;root.lang=uiPref.lang;document.title=textOf('ui.title.name');
  document.querySelectorAll('[data-pref]').forEach(e=>e.setAttribute('aria-pressed',String(uiPref[e.dataset.pref]===e.dataset.value)));
  measureJourneyStatus();
}
function setDisplay(key,value){
  if(!({theme:['paper','night'],size:['normal','large']}[key]?.includes(value)))return false;
  uiPref[key]=value;saveUiPreference();applyDisplay();return true;
}
function setLanguage(id){
  if(!UI_LANGUAGES.some(([k])=>k===id))return false;
  if(id===uiPref.lang)return true;
  uiPref.lang=id;saveUiPreference();applyDisplay();
  if(s){render();return true;}
  // The title page is drawn again: keep what was typed and which button was used.
  const field=k=>document.getElementById(k),name=field('name')?.value??'',seed=field('seed')?.value??'',open=!!field('title-advanced')?.open;
  render();
  if(field('name'))field('name').value=name;
  if(field('seed'))field('seed').value=seed;
  if(field('title-advanced'))field('title-advanced').open=open;
  document.querySelector('[data-lang="'+id+'"]')?.focus({preventScroll:true});
  return true;
}
function languageChoice(){
  return '<span class="choice" role="group" aria-label="'+uiText('ui.settings.language')+'">'+UI_LANGUAGES.map(([id,name])=>'<button type="button" data-lang="'+id+'" lang="'+id+'" aria-pressed="'+(uiPref.lang===id)+'" onclick="setLanguage(\''+id+'\')">'+name+'</button>').join('')+'</span>';
}
readUiPreference();applyDisplay();
wideLayout?.addEventListener?.('change',()=>{if(s)applyTab();});
function tabsMarkup(){
  const names={trip:'trip',town:s.playerLocal?'site':playerOutsideTown()?'road':'town',people:'people',self:'self',diary:'diary'};
  return '<nav id="page-tabs" aria-label="'+uiText('ui.tab.label')+'">'+Object.entries(names).map(([k,n])=>'<button type="button" data-tab="'+k+'" onclick="setTab(\''+k+'\')" '+(k===currentTab()?'aria-current="page"':'')+'>'+uiText('ui.tab.'+n)+'</button>').join('')+'</nav>';
}
// Life, food, stamina, money and supplies already sit in the status bar on every page.
function selfSummary(){
  const p=s.player,row=(k,v,extra='')=>'<div><span>'+esc(k)+'</span><b>'+v+extra+'</b></div>',values=rows=>'<div class="self-values">'+rows.join('')+'</div>';
  if(!CONFIG.ability.enabled)return values([row(textOf('ui.stat.rep'),p.rep),row('等級',p.level),row('經驗',p.xp+'/'+p.level*CONFIG.growth.xpPerLevel)]);
  const v=abilitiesFor(p),count=DATA.attributeNames.length,level=(name,value,gain)=>row(name,(value/10).toFixed(1),gain?' <small class="ability-gain">+'+(gain/10).toFixed(1)+'</small>':'');
  return values([row(textOf('ui.stat.rep'),p.rep)])+'<h3>'+uiText('ui.person.tab-attributes')+'</h3>'+values(attributeNames().map((n,i)=>level(n,v.attrs[i],v.gains[i])))+
    '<h3>'+uiText('ui.person.tab-skills')+'</h3>'+values(skillNames().map((n,i)=>level(n,v.skills[i],v.gains[count+i])));
}
function selfGearMarkup(){
  const g=CONFIG.equipment.enabled?gearActorView(s.player).gear:null;if(!g)return '';
  const slots=gearSlots.map(slot=>[slot,slotName(slot)]),spare=g.items.filter(i=>!Object.values(g.slots).includes(i.id));
  return '<h3>'+uiText('ui.person.tab-gear')+'</h3>'+actionReasons(blocked()?[textOf('ui.gear.view-only',{reason:blockedReason()})]:[])+slots.map(([slot,label])=>{
    const i=g.items.find(i=>i.id===g.slots[slot]),choices=gearChoices(s.player,slot).length;
    return '<div class="row self-gear-row"><div><small>'+esc(label)+'</small> '+(i?detailLink(gearName(i.type),'gear',i.id,s.player.id,'person')+' <small>'+compactGearEffect(i)+(i.durability===0?uiText('ui.gear.broken'):'')+' · '+uiText('ui.gear.durability',{now:String(i.durability),max:String(i.maxDurability)})+'</small>':'<span class="muted">'+uiText('ui.gear.not-worn')+'</span>')+'</div>'+
      (choices?'<button class="alt" onclick="openOwnGear(\''+slot+'\')" aria-label="'+uiText(i?'ui.slot.change':'ui.slot.choose',{slot:label})+'" '+(blocked()?'disabled':'')+'>'+uiText(i?'ui.gear.change':'ui.gear.choose')+'</button>':'')+'</div>';
  }).join('')+(spare.length?'<small>'+uiText('ui.gear.spare',{n:spare.length})+'</small>':'');
}
function openOwnGear(slot){
  if(blocked()||!gearChoices(s.player,slot).length)return false;
  openPerson(s.player.id);personTab(2);return openGearPicker(slot);
}
function selfPanel(){
  return '<div class="panel" id="self-panel"><h2>'+uiText('ui.tab.self')+'</h2><div id="self-summary">'+selfSummary()+'</div>'+
    '<div id="self-gear">'+selfGearMarkup()+'</div>'+
    (CONFIG.ability.enabled?'<div class="actions">'+btn(uiText('ui.self.open'),'openPerson('+s.player.id+')',!!s.battle,'player-ability-button')+'</div><small>'+uiText('ui.self.note')+'</small>':'')+'</div>';
}
const GAME_VERSION='0.4-C';
function settingsPanel(){
  const choice=(key,label,values)=>'<div class="row"><strong>'+label+'</strong><span class="choice" role="group" aria-label="'+label+'">'+values.map(([v,n])=>'<button type="button" data-pref="'+key+'" data-value="'+v+'" aria-pressed="'+(uiPref[key]===v)+'" onclick="setDisplay(\''+key+'\',\''+v+'\')">'+n+'</button>').join('')+'</span></div>';
  return '<div class="panel" id="settings-panel"><h2>'+uiText('ui.tab.set')+'</h2><h3>'+uiText('ui.settings.display')+'</h3><div class="row"><strong>'+uiText('ui.settings.language')+'</strong>'+languageChoice()+'</div>'+choice('theme',uiText('ui.settings.theme'),[['paper',uiText('ui.settings.theme-day')],['night',uiText('ui.settings.theme-night')]])+choice('size',uiText('ui.settings.size'),[['normal',uiText('ui.settings.size-normal')],['large',uiText('ui.settings.size-large')]])+
    '<h3>'+uiText('ui.settings.save')+'</h3><div class="row"><div><strong>'+uiText('ui.settings.autosave')+'</strong><br><small>'+uiText('ui.settings.autosave-note')+'</small></div><span class="'+(storageError?'alert':'muted')+'">'+uiText(storageError?'ui.settings.autosave-failed':'ui.settings.autosave-on')+'</span></div>'+
    '<div class="row"><div><strong>'+uiText('ui.settings.backup')+'</strong><br><small>'+uiText('ui.settings.backup-note')+'</small></div><div class="actions">'+btn(uiText('ui.settings.export'),'exportSave()')+btn(uiText('ui.settings.import'),'importSave()')+'</div></div>'+
    '<h3>'+uiText('ui.settings.journey')+'</h3><div class="row"><strong>'+uiText('ui.title.seed')+'</strong><span id="world-seed">'+s.seed+'</span></div><div class="row"><div><strong>'+uiText('ui.settings.restart')+'</strong><br><small>'+uiText('ui.settings.restart-note')+'</small></div>'+btn(uiText('ui.settings.restart-button'),'resetGame()',false,'danger')+'</div>'+
    '<h3>'+uiText('ui.settings.about')+'</h3><p class="muted">'+uiText('ui.settings.about-note',{version:GAME_VERSION})+'</p></div>';
}
function titleMarkup(){
  return '<div id="title-screen"><svg class="title-map" viewBox="60 0 700 430" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+mapScenery+roadProfiles.map(r=>'<path class="map-road" d="'+mapArcPath(mapRoadArc(r))+'"/>').join('')+MAP_TOWNS.map(([x,y])=>'<g transform="translate('+x+' '+y+')">'+mapTownMark+'</g>').join('')+'</svg><div class="title-language">'+languageChoice()+'</div><h1'+(textOf('ui.title.name').includes(' ')?' class="words"':'')+'>'+uiText('ui.title.name')+'</h1>'+
    '<form class="intro" onsubmit="startFromTitle();return false"><p class="title-lead">'+uiText('ui.title.lead-world')+'<br>'+uiText('ui.title.lead-you')+'</p><label>'+uiText('ui.title.your-name')+'<input id="name" maxlength="24" placeholder="'+uiText('ui.title.default-name')+'"></label>'+
    (unreadableSave===null?'':'<div class="unreadable-save" role="alert"><p>'+esc(textOf('save.unreadable'))+'</p><button type="button" class="alt" onclick="exportUnreadableSave()">'+esc(textOf('save.unreadable-export'))+'</button></div>')+
    '<div class="actions"><button type="submit" class="main">'+uiText('ui.title.start')+'</button><button type="button" onclick="importSave()">'+uiText('ui.title.import')+'</button></div>'+
    '<details id="title-advanced"><summary>'+uiText('ui.title.advanced')+'</summary><label>'+uiText('ui.title.seed')+'<input id="seed" type="number" placeholder="'+uiText('ui.title.seed-empty')+'"></label></details>'+
    '<small>'+uiText('ui.title.note-time')+'</small><small>'+(RELEASE_VERSION===6?uiText('ui.title.note-save'):'本開發版使用獨立 v:5 存檔；不讀取或遷移 v:1／v:2／v:3／v:4，原儲存鍵不變。')+'</small><small>'+uiText('ui.title.version',{version:GAME_VERSION})+'</small></form></div>';
}
function startFromTitle(){
  if(unreadableSave!==null&&!askConfirm(textOf('save.unreadable-new'),startFromTitle))return;
  unreadableSave=null;newGame(document.getElementById('name').value,document.getElementById('seed').value);
}
function pageMarkup(k,html){return '<section class="page" id="page-'+k+'" data-page="'+k+'" '+(tabVisible(k)?'':'hidden')+'>'+html+'</section>';}
function townPanel(open,active){const t=s.towns[s.player.loc];return `${playerOutsideTown()?outsidePanel(active):`<div class="panel"><h2>${esc(townName(s.player.loc))}</h2><div class="muted">${uiText('ui.goods.danger',{n:String(t.danger),max:String(CONFIG.world.dangerMax)})}</div>${askTownMarkup()}${todoMarkup(active)}${foldSection('market','town-market',uiText('ui.goods.title'),goodIds.map(goodName).map((g,i)=>`<div class="row goods-market-row"><div class="goods-market-info">${CONFIG.equipment.enabled?detailLink(g,'good',i,s.player.id,'goodsMarket')+' <small>'+goodEffect(i)+'</small>':'<strong>'+esc(g)+'</strong>'}<small class="market-values">${moneyMarkup(textOf('ui.goods.values',{own:s.player[inventory(i)],stock:t.stock[i],buy:price(s.player.loc,i),sell:salePriceFor(s.player,s.player.loc,i)}))}</small>${actionReasons(marketReasons(i))}</div><div class="actions">${btn(uiText('ui.goods.buy'),`trade(${i},true)`,blocked()||!t.stock[i]||s.player.gold<price(s.player.loc,i))}${btn(uiText('ui.goods.sell'),`trade(${i},false)`,blocked()||!s.player[inventory(i)]||t.stock[i]>=marketCap(i,s.player.loc)||(s.v===6&&!townCashAvailable(s,s.player.loc,s.player,'market',false,salePriceFor(s.player,s.player.loc,i))))}</div></div>`).join('')+publicPurchaseMarkup()+equipmentMarket())}${questBoardMarkup(open)}</div>`}`;}
// Display-only memory of the fight on screen. The save keeps the battle and its messages,
// so a reload resumes the fight; only the comparison with its start is then unknown.
let fightView=null;
// The result can stay on screen while the language changes, so its wording is made when it is drawn.
const gearPlain=i=>gearName(i.type)+' #'+i.id;
function trackFight(){
  const b=s?.battle,p=s?.player;
  if(b){
    if(fightView?.world===s&&!fightView.result&&fightView.battle===b)return false;
    fightView={world:s,battle:b,hunt:b.hunt,banditId:b.banditId??null,fresh:b.hp===b.max&&!s.battleRecord?.lines.length,minute:s.worldMinute,hp:p.hp,gold:p.gold,herb:p.herb,salve:p.salve,
      gear:(p.gear?.items??[]).map(i=>({id:i.id,type:i.type,durability:i.durability,worn:Object.values(p.gear.slots).includes(i.id)})),
      quests:s.quests.filter(q=>q.type==='hunt'&&q.status==='active'&&!q.done).map(q=>q.id),side:null,result:null};
    return true;
  }
  if(!fightView)return false;
  if(fightView.world!==s||s.dead){fightView=null;return false;}
  if(fightView.result)return false;
  const outcome=s.battleRecord?.outcome;
  if(!['victory','fled'].includes(outcome)){fightView=null;return false;}
  fightView.result=fightResult(fightView,outcome);fightView.side=null;return true;
}
function fightResult(f,outcome){
  const p=s.player,rows=[],items=p.gear?.items??[],say=(id,values)=>()=>textOf(id,values),change=(a,b)=>f.fresh?a+' → '+b:String(b);
  rows.push([say('ui.stat.hp'),say('ui.fight.of',{now:change(f.hp,p.hp),max:String(p.maxhp)})]);
  if(p.gold>f.gold){const won=(p.gold-f.gold)+' G';rows.push([say('ui.fight.gold'),()=>won]);}
  if(p.herb!==f.herb){const left=f.herb+' → '+p.herb;rows.push([say('ui.stat.herb'),()=>left]);}
  if(p.salve!==f.salve){const left=f.salve+' → '+p.salve;rows.push([()=>goodName('salve'),()=>left]);}
  for(const g of f.gear.filter(g=>g.worn)){
    const now=items.find(i=>i.id===g.id);
    if(!now)rows.push([()=>gearPlain(g),say('ui.fight.gear-lost'),true]);
    else rows.push([()=>gearPlain(g),say(now.durability?'ui.fight.gear-now':'ui.fight.gear-broken',{now:change(g.durability,now.durability),max:String(now.maxDurability)}),!now.durability]);
  }
  for(const i of items)if(!f.gear.some(g=>g.id===i.id))rows.push([say('ui.fight.gear'),()=>gearPlain(i)]);
  // Only a hunt shows the group itself; on the road the traveller cannot tell how many remain.
  const gone=f.banditId!==null&&!banditGroupById(s,f.banditId);
  if(f.hunt&&f.banditId!==null)rows.push([say('ui.fight.group'),say(outcome==='fled'?'ui.fight.group-stays':gone?'ui.fight.group-gone':'ui.fight.group-less')]);
  for(const id of f.quests){
    const q=s.quests.find(q=>q.id===id);if(!q)continue;
    if(q.done)rows.push([say('ui.fight.quest'),()=>textOf('ui.fight.quest-done',{quest:questName(q),place:townId(q.to)})]);
    else if(f.hunt&&f.banditId!==null&&q.banditId===f.banditId)rows.push([say('ui.fight.quest'),()=>textOf('ui.fight.quest-open',{quest:questName(q)})]);
  }
  return {outcome,minutes:f.fresh?s.worldMinute-f.minute:null,rows};
}
function closeFightResult(){
  if(!fightView?.result)return false;
  fightView=null;render();window.scrollTo(0,0);return true;
}
function fightStamp(text,quiet=false){return '<span class="fight-stamp'+stampSize(text)+(quiet?' quiet':'')+'" aria-hidden="true">'+stampLines(text)+'</span>';}
function fightBar(name,hp,max,cls,detail=''){
  return '<div class="fight-side"><div class="fight-name"><strong>'+esc(name)+'</strong><span>'+uiText('ui.fight.hp',{now:String(hp),max:String(max)})+'</span></div><div class="bar '+cls+'"><i style="width:'+hp/max*100+'%"></i></div>'+detail+'</div>';
}
function fightGear(){
  const g=CONFIG.equipment.enabled?gearActorView(s.player).gear:null;if(!g)return '';
  return '<small>'+['weapon','armor'].map(slot=>{const i=g.items.find(i=>i.id===g.slots[slot]);
    return i?esc(gearName(i.type))+' '+compactGearEffect(i)+' · '+uiText('ui.gear.durability',{now:String(i.durability),max:String(i.maxDurability)})+(i.durability?'':uiText('ui.gear.broken')):uiText('ui.slot.none',{slot:slotName(slot)});}).join(uiText('list.semicolon'))+'</small>';
}
function fightMarkup(){
  const b=s.battle,r=fightView?.result;
  if(r)return '<div id="fight-result"><div class="fight-head">'+fightStamp(textOf(r.outcome==='victory'?'ui.fight.stamp-won':'ui.fight.stamp-fled'),r.outcome!=='victory')+'<div><h2 tabindex="-1">'+uiText(r.outcome==='victory'?'ui.fight.won':'ui.fight.fled')+'</h2>'+(r.minutes?'<small>'+uiText('ui.fight.took',{time:durationText(r.minutes)})+'</small>':'')+'</div></div><dl>'+
    r.rows.map(([k,v,bad])=>'<div class="row"><dt>'+esc(k())+'</dt><dd'+(bad?' class="alert"':'')+'>'+esc(v())+'</dd></div>').join('')+'</dl><div class="fight-moves single"><button type="button" class="main" onclick="closeFightResult()">'+uiText('ui.fight.go-on')+'</button></div></div>';
  const p=s.player,remedy=good=>p.hp===p.maxhp?uiText('ui.life.hp-full'):p[good]<CONFIG.survival[good+'Cost']?uiText('ui.fight.no-'+good):'';
  const move=(name,action,note,reason='',cls='',call=action+'()')=>'<button type="button" class="'+cls+'" aria-label="'+name+'" aria-describedby="fight-'+action+'" onclick="'+call+'" '+(reason?'disabled':'')+'><strong>'+name+'</strong><small id="fight-'+action+'"'+(reason?' class="alert"':'')+'>'+(reason||note)+'</small></button>';
  return '<div class="fight-head">'+fightStamp(textOf(b.hunt?'ui.fight.stamp-hunt':'ui.fight.stamp-met'))+'<div><h2 tabindex="-1">'+uiText(b.hunt?'ui.fight.title-hunt':'ui.fight.title-met')+'</h2><small>'+uiText(b.hunt?'ui.fight.intro-hunt':'ui.fight.intro-met')+'</small></div></div>'+
    fightBar(textOf('ui.fight.bandits'),b.hp,b.max,'foe')+fightBar(p.name,p.hp,p.maxhp,p.hp*3<=p.maxhp?'low':'',fightGear())+
    '<div class="fight-moves'+(CRAFT_GOODS?' four':'')+'">'+move(uiText('ui.fight.attack'),'attack',uiText(p.gear?.slots.weapon!=null?'ui.fight.attack-note':'ui.fight.attack-bare'),'','main')+move(esc(lifeName('heal')),'heal',uiText('ui.fight.herb-note',{n:String(CONFIG.survival.herbRecovery),left:String(p.herb)}),remedy('herb'))+(CRAFT_GOODS?move(esc(lifeName('heal-salve')),'heal-salve',uiText('ui.fight.herb-note',{n:String(CONFIG.survival.salveRecovery),left:String(p.salve)}),remedy('salve'),'',"heal('salve')"):'')+move(uiText('ui.fight.flee'),'flee',uiText('ui.fight.flee-note'))+'</div>'+
    '<small class="fight-hint">'+esc(joinSentences(textOf(CRAFT_GOODS?'ui.fight.hint-salve':'ui.fight.hint'),minuteNpcEnabled()&&textOf('ui.fight.hint-time')))+'</small>';
}
function fightPages(){
  return pageMarkup('fight',fightMarkup())+pageMarkup('lines','<h2>'+uiText('ui.fight.lines')+'</h2>'+battleLines(s.battleRecord));
}
function fightBack(){return fighting()?'<div class="fight-back">'+btn(uiText(s.battle?'ui.fight.back':'ui.fight.back-result'),"setTab('fight')",false,'main')+'</div>':'';}
// The end of a journey takes the place of the trip controls; the other tabs stay readable.
function journeyEndMarkup(){
  return '<div class="panel" id="journey-end"><div class="fight-head">'+fightStamp(textOf('ui.end.stamp'))+'<div><h2 tabindex="-1">'+uiText('ui.end.title')+'</h2><small>'+uiText('ui.end.'+endingKind(),{time:worldTimeLabel(s.worldMinute),name:s.player.name})+'</small></div></div><small>'+uiText('ui.end.note')+'</small><div class="actions">'+
    (s.chronicle?btn(uiText('ui.diary.recap'),'openRecap()',false,'recap-link'):'')+btn(uiText('ui.end.export'),'exportSave()')+btn(uiText('ui.end.new-journey'),'resetGame()',false,'main')+'</div></div>';
}
function renderPage(){
  if(!s){if(uiPref.tab!=='trip'){uiPref.tab='trip';saveUiPreference();}app.innerHTML=titleMarkup();return;}
  const b=s.battle,open=s.quests.filter(q=>q.from===s.player.loc&&q.status==='open'&&q.until>=s.day),active=s.quests.filter(playerTownQuest);
  app.innerHTML=journeyStatusMarkup()+'<div class="book'+(fighting()?' spread'+(tabVisible('fight')?' fighting':''):'')+(s.dead?' ended':'')+'">'+(fighting()?fightPages():'')+
    (s.dead?'<div class="notice alert end-notice"><span>'+uiText('ui.end.notice')+'</span><span class="actions">'+btn(uiText('ui.end.export'),'exportSave()')+btn(uiText('ui.end.new-journey'),'resetGame()')+'</span></div>':'')+
    (storageError?'<div class="notice alert"><span>'+uiText('save.not-stored')+'</span>'+btn(uiText('save.open-settings'),"setTab('set')")+'</div>':'')+
    pageMarkup('trip',(s.dead?journeyEndMarkup():'')+'<div class="panel" id="road-navigation">'+mapHeading()+map()+mapRouteMarkup()+knownPlacesMarkup()+(s.dead?'':roadNavigationMarkup())+'</div>'+(s.dead?'':lifeActionsPanel()))+
    pageMarkup('town',townPanel(open,active)+securityPanel()+garrisonPanel()+externalEconomyPanel())+
    pageMarkup('people',(playerOutsideTown()?'':localPeople())+`<div class="panel" id="world-people"><h2>${uiText('ui.people.world-title')}</h2><small>${joinSentences(uiText('ui.people.world-note'),playerOutsideTown()?uiText(s.playerLocal?'ui.people.listed-site':'ui.people.listed-road'):'')}</small><div id="world-people-list">${worldPeopleRows()}</div></div>`+roster())+
    pageMarkup('self',fightBack()+selfPanel())+pageMarkup('diary',diaryMarkup())+pageMarkup('set',fightBack()+settingsPanel())+(fighting()?'':tabsMarkup())+'</div>'+
    `${CONFIG.ability.enabled&&!b?'<dialog id="person-dialog" aria-labelledby="person-title" onclick="personBackdrop(event)" oncancel="personCancel(event)"></dialog>':''}<dialog id="life-warning-dialog" aria-labelledby="life-warning-title" aria-describedby="life-warning-estimate" onclick="lifeWarningBackdrop(event)" oncancel="event.preventDefault();closeLifeWarning()"></dialog>`;
}
