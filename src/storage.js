function downloadSave(text,name){let u=URL.createObjectURL(new Blob([text],{type:'application/json'}));let a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function exportSave(){if(s)downloadSave(JSON.stringify(s,null,2),'wanderer-save.json')}
// The stored save exactly as found, while this version cannot continue it; null when there is none.
let unreadableSave=null;
function exportUnreadableSave(){if(unreadableSave!==null)downloadSave(unreadableSave,'wanderer-save-original.json')}
// Release storage is isolated by version AND the selected model; older saves are untouched.
function valid(x,version=5,securityModel='legacy'){
  const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const integer=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  const town=v=>integer(v,0,towns.length-1), good=v=>integer(v,0,goods.length-1);
  const uint=v=>integer(v,0,0xffffffff), text=v=>typeof v==='string';
  if(!obj(x)||x.v!==version||x.textFormat!==TEXT_FORMAT||![5,6].includes(version)||!validWorldClock(x)||!obj(x.player)||!Array.isArray(x.npcs)||!x.npcs.every(obj)||!integer(x.nextCharacterId,1))return false;
  if(Object.hasOwn(x,'dormantVisitors')&&!Array.isArray(x.dormantVisitors))return false;
  const dormant=dormantVisitors(x);
  if(dormant.length>CONFIG.visitor.maxRetained||!dormant.every(obj))return false;
  const ids=[x.player.id,...x.npcs.map(n=>n.id),...dormant.map(n=>n.id)];
  if(!ids.every(i=>integer(i,1,x.nextCharacterId-1))||new Set(ids).size!==ids.length)return false;
  const p=x.player;
  if(![p,...x.npcs,...dormant].every(n=>validAbility(n,x)&&validRoadPractice(n))||!dormant.every(n=>!n.ability||n.ability.day<=n.visitorUntil))return false;
  if(!text(p.name)||!town(p.loc)||!integer(x.day,1)||!uint(x.seed)||!uint(x.r)||!integer(p.maxhp,1)||!integer(p.hp,0,p.maxhp)||!integer(p.level,1)||!integer(p.xp)||!Number.isSafeInteger(p.rep)||!integer(x.qid)||!['gold',...goodIds].every(k=>integer(p[k]))||typeof x.dead!=='boolean'||x.dead!==(p.hp===0))return false;
  if(!Array.isArray(x.towns)||x.towns.length!==towns.length||!x.towns.every((t,i)=>obj(t)&&Array.isArray(t.stock)&&t.stock.length===goods.length&&t.stock.every((v,g)=>integer(v,0,marketCap(g,i,x)))&&integer(t.danger,0,CONFIG.world.dangerMax)&&(!Object.hasOwn(t,'workDay')||integer(t.workDay,1,x.day))&&(!Object.hasOwn(t,'serviceWork')||obj(t.serviceWork)&&Object.keys(t.serviceWork).length===2&&integer(t.serviceWork.day,1,x.day)&&integer(t.serviceWork.used,1,regionalServiceJobs(i,x)))))return false;
  const npc=n=>obj(n)&&validPersonText(n)&&roles.includes(n.role)&&town(n.loc)&&integer(n.gold)&&integer(n.bold,0,100)&&Array.isArray(n.cargo)&&n.cargo.length===goods.length&&n.cargo.every(v=>integer(v))&&integer(n.wins)&&validAction(n.action)&&(!Object.hasOwn(n,'followed')||n.followed===true)&&(!Object.hasOwn(n,'food')||integer(n.food));
  if(x.npcs.filter(n=>!isVisitor(n)).length!==names.length||x.npcs.filter(isVisitor).length>CONFIG.visitor.maxActive||!x.npcs.every(n=>npc(n)&&(!isVisitor(n)||integer(n.visitorUntil,contractHeldIn(x,n.id)?1:x.day+(x.dead?0:1),x.day+CONFIG.visitor.stayDays))))return false;
  if(!dormant.every(n=>npc(n)&&n.followed===true&&isVisitor(n)&&integer(n.visitorUntil,1,x.day))||retainedCount(x)>CONFIG.visitor.maxRetained)return false;
  if(!Array.isArray(x.quests)||!x.quests.every(q=>obj(q)&&integer(q.id,1,x.qid)&&town(q.from)&&town(q.to)&&integer(q.reward)&&integer(q.until,1)&&['open','active','done','expired','abandoned'].includes(q.status)&&(q.type==='delivery'?good(q.g)&&integer(q.qty,1)&&(CONFIG.quest.longDistance?q.from!==q.to&&Number.isFinite(roadDistance(q.from,q.to)):adj(q.from).includes(q.to)):q.type==='hunt'&&q.from===q.to&&typeof q.done==='boolean')))return false;
  if(x.quests.some(q=>Object.hasOwn(q,'procurement')&&(version!==6||q.procurement!==true||q.type!=='delivery')))return false;
  if(new Set(x.quests.map(q=>q.id)).size!==x.quests.length||x.quests.filter(playerTownQuest).length>CONFIG.quest.activeMax||!validNpcPublicDeliveries(x)||!validPublicDeliveryTerms(x))return false;
  if(!Array.isArray(x.log)||!x.log.every(e=>obj(e)&&integer(e.day,1,x.day)&&(Object.hasOwn(e,'m')?!Object.hasOwn(e,'t'):text(e.t))))return false;
  if(x.battle!==null&&(!obj(x.battle)||x.dead||!integer(x.battle.max,1)||!integer(x.battle.hp,1,x.battle.max)||!integer(x.battle.atk,1)||typeof x.battle.hunt!=='boolean'))return false;
  if(x.battle&&Object.hasOwn(x.battle,'district')&&(!town(x.battle.district)||x.battle.hunt||!x.playerRoad?.risk?.triggered||x.playerRoad.risk.district!==x.battle.district))return false;
  if(x.battle&&x.playerRoad&&!Object.hasOwn(x.battle,'district'))return false;
  if(version===6&&(!validEconomyState(x)||!x.quests.every(q=>q.status==='active'?(transportQuest(q,x)&&q.returning?q.escrow===0:q.escrow===q.reward&&q.reward>0):postedOffer(q,x)||(q.escrow??0)===0)||!validPostedOffers(x)))return false;
  if(!validWorkActivityLinks(x)||!validBanditState(x,securityModel))return false;
  return validPlaceState(x)&&validGatherDecision(x)&&validNpcLife(x)&&validPlayerLife(p,x)&&validPlayerActivity(x)&&validJournal(x)&&validChronicle(x)&&validRumors(x)&&validPersonTrade(x)&&Equipment.valid(x)&&validPersonQuests(x)&&validRoadContacts(x)&&validCustomOrders(x)&&validRentals(x);
}

function validRelease(x){return valid(x,RELEASE_VERSION,RELEASE_VERSION===6?RELEASE_MODEL:'legacy');}
// Models each release continues. bandit-v22 journeys get the reserved offer rule: offers already
// on a board keep their old terms until the next daily refresh. Both get iron and fur in v24.
// From world-v25 on, releases continue none: during development, older saves are kept unread and a new journey starts.
const UPGRADES={'bandit-v23':['bandit-v22'],'bandit-v24':['bandit-v22','bandit-v23']};
// Adds the places for iron and fur to a save that has two goods. Any other count is not such a save.
function addMaterials(w){
  const added=goodIds.slice(2),zero=()=>added.map(()=>0),opening=i=>added.map(k=>CONFIG.materials[k].opening[i]);
  const extend=(list,more)=>{if(!Array.isArray(list)||list.length!==2)throw Error('goods in an older save');list.push(...more);};
  for(const k of added){if(Object.hasOwn(w.player,k))throw Error('goods in an older save');w.player[k]=0;}
  w.towns.forEach((t,i)=>extend(t.stock,opening(i)));
  for(const n of [...w.npcs,...(w.dormantVisitors??[])]){
    extend(n.cargo,zero());
    if(n.cargoCosts)extend(n.cargoCosts,added.map(()=>[]));
    // What a merchant last saw elsewhere: the stock each town is given now, so nobody rushes to fill a gap.
    for(const [i,o] of Object.entries(n.marketKnowledge??{})){extend(o.stock,opening(i));extend(o.bids,added.map(()=>[]));if(o.incoming)extend(o.incoming,zero());}
  }
  for(const row of w.externalEconomy.rows)for(const k of ['imports','exports','importGold','exportGold'])extend(row[k],added.map(()=>'0'));
  for(const news of w.publicNews??[])news.stocks.forEach((stock,i)=>extend(stock,opening(i)));
}
// Works on a copy. A save that does not pass every check is returned as it was, and the
// stored save is only replaced by the next save().
function upgradeRelease(x){
  x=convertSaveText(x);
  const model=worldModelOf(x);
  if(RELEASE_VERSION!==6||!UPGRADES[RELEASE_MODEL]?.includes(model))return x;
  try{
    const w=JSON.parse(JSON.stringify(x));if(MATERIAL_GOODS)addMaterials(w);
    if(!valid(w,RELEASE_VERSION,model))return x;
    setWorldModel(w,RELEASE_MODEL);return validRelease(w)?w:x;
  }catch(e){return x;}
}
function installJourney(x){let previous=s;s=hydrateJourney(x);try{render()}catch(e){s=previous;render();throw e}unreadableSave=null;save();render()}
function importSave(){let f=document.createElement('input');f.type='file';f.accept='.json,application/json';f.onchange=async()=>{try{let x=JSON.parse(await f.files[0].text());if(x&&Number.isInteger(x.v)&&x.v>=1&&x.v<RELEASE_VERSION){showNotice(textOf('save.unsupported',{version:x.v}));return}x=upgradeRelease(x);if(!validRelease(x))throw Error();if((s||unreadableSave!==null)&&!askConfirm(textOf(s?'save.replace':'save.unreadable-import'),()=>installJourney(x)))return;installJourney(x)}catch(e){showNotice(textOf('save.invalid'))}};f.click()}
function resetGame(){if(askConfirm(textOf('save.reset'))){s=null;try{localStorage.removeItem(KEY)}catch(e){}render()}}
try{let x=JSON.parse(localStorage.getItem(KEY));x=upgradeRelease(x);if(validRelease(x))s=hydrateJourney(x)}catch(e){}
try{if(!s)unreadableSave=localStorage.getItem(KEY)}catch(e){}
render();
