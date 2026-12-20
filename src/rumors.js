// Rumors: what the player has only heard about. They come from what a person remembers
// seeing, or from each morning's public news, never from the present state of a distant place.
// They stay apart from the player's own sightings, so gathering rules never read them.
// Both fields are optional in v:6: a save from before they existed starts collecting on load.
const RUMOR_ORDER=['road','site','place','market','resource'],PUBLIC_SITES=['woodland','stream','riverbank','abandoned-mine'];
function rumorsEnabled(w=s){return w?.v===6&&!!w.rumors;}
function rumorLife(){return CONFIG.rumor.days*MINUTES_PER_DAY;}
// Places everybody in a town knows about: on a path from the town itself or from a road that meets it.
function publicSites(town){
  const near=e=>e.kind==='place'?e.placeId===townId(town):[roadById(e.roadId).a,roadById(e.roadId).b].includes(town);
  return PUBLIC_SITES.filter(id=>localLinks.some(l=>l.a.placeId===id&&near(l.b)||l.b.placeId===id&&near(l.a)));
}
function publicResources(town){return resourceDefinitions.filter(d=>d.type==='ordinary'&&[townId(town),...publicSites(town)].includes(d.scope));}
function publicSnapshot(w){
  const ids=new Set(towns.flatMap((_,i)=>publicResources(i).map(d=>d.id)));
  return {at:w.worldMinute,stocks:w.towns.map(t=>t.stock.slice()),resources:Object.fromEntries([...ids].map(id=>[id,resourceCondition(w,id)])),
    roads:[...new Set((w.banditState?.groups??[]).flatMap(g=>BANDIT_SITES[g.site].roads))].sort()};
}
function ensureRumors(w){
  if(w.v===6){w.rumors??=[];w.publicNews??=[publicSnapshot(w)];}
  return w;
}
function recordPublicNews(){if(rumorsEnabled())s.publicNews=[publicSnapshot(s),...s.publicNews].slice(0,2);}
// A neighbouring town's news arrives some hours later; until then people repeat the day before.
function publicNewsAt(town){return s.publicNews.find(x=>town===s.player.loc||s.worldMinute-x.at>=CONFIG.rumor.neighborDelay);}
function rumorPrices(town,stock){return goodIds.map((good,g)=>({good,price:stock[g]?price(town,g,stock[g]):null}));}
function rumorOf(kind,target){return s.rumors.find(r=>r.kind===kind&&r.target===target);}
function rumorScope(r){return r.kind==='resource'?resourceById(r.target).scope:r.target;}
// The latest time the player saw this with their own eyes.
function ownSighting(kind,target){
  const p=s.player;
  return (kind==='resource'?p.placeKnowledge.resources[target]?.observedAt:kind==='site'?p.banditSeen?.[target]?.observedAt:null)??-1;
}
function rumorIsNews(c){
  const old=rumorOf(c.kind,c.target),places=s.player.placeKnowledge.places;
  if(c.kind==='place')return !places[c.target]?.located&&!old;
  if(s.worldMinute-c.at>=rumorLife()||c.at<=ownSighting(c.kind,c.target)||old&&c.at<=old.at)return false;
  if(c.kind==='road')return c.value||old?.value===true;
  if(c.kind==='market')return c.target!==townId(s.player.loc)||playerOutsideTown();
  const scope=rumorScope(c);
  return c.kind==='site'||!!roadById(scope)||!!places[scope]?.located;
}
// Bandits first, then unknown places, prices and resources; newer sightings first. Never a random draw.
function sortedNews(list){
  return list.filter(rumorIsNews).sort((a,b)=>RUMOR_ORDER.indexOf(a.kind)-RUMOR_ORDER.indexOf(b.kind)||b.at-a.at||(a.target<b.target?-1:1));
}
function townNews(){
  const here=s.player.loc,list=[],news=publicNewsAt(here);
  for(const r of roadProfiles)if([r.a,r.b].includes(here)&&BANDIT_SITES.some(b=>b.roads.includes(r.id)))list.push({kind:'road',target:r.id,value:news.roads.includes(r.id),at:news.at});
  for(const id of publicSites(here))list.push({kind:'place',target:id,value:true,at:news.at});
  for(const i of [here,...adj(here)]){
    const x=publicNewsAt(i);if(!x)continue;
    if(i!==here)list.push({kind:'market',target:townId(i),value:rumorPrices(i,x.stocks[i]),at:x.at});
    for(const d of publicResources(i))if(!list.some(c=>c.target===d.id))list.push({kind:'resource',target:d.id,value:x.resources[d.id],at:x.at});
  }
  return sortedNews(list);
}
// Only what this person saw; a merchant's report from another merchant is left out.
function personNews(n){
  const list=[],k=n.placeKnowledge;
  for(const [target,seen] of Object.entries(n.banditSeen??{}))list.push({kind:'site',target,value:seen.id!==null,at:seen.observedAt});
  for(const [target,p] of Object.entries(k.places))if(p.visited&&placeById(target).kind!=='town')list.push({kind:'place',target,value:true,at:p.observedAt});
  if(n.role==='merchant')for(const [i,o] of Object.entries(n.marketKnowledge??{}))if(o.observer===undefined)list.push({kind:'market',target:townId(i),value:rumorPrices(+i,o.stock),at:o.at});
  for(const [target,r] of Object.entries(k.resources))if(r.observedAt!==null)list.push({kind:'resource',target,value:r.condition,at:r.observedAt});
  return sortedNews(list);
}
function keepRumor(c,source){
  s.rumors=[{kind:c.kind,target:c.target,value:c.value,at:c.at,heard:s.worldMinute,source},...s.rumors.filter(r=>r.kind!==c.kind||r.target!==c.target)];
}
// A place named in a rumor is marked on the map, without any way to it.
function hearRumor(c,source,n=null){
  const places=s.player.placeKnowledge.places,scope=rumorScope(c);
  if(placeById(scope)&&!places[scope]?.located)places[scope]={located:true,visited:false,observedAt:null};
  keepRumor(c,source);
  const day=worldDayAt(c.at),who=n?{role:n.role,who:n}:{},d=c.kind==='resource'?resourceById(c.target):null,road=c.kind==='road'?roadById(c.target):null;
  if(road)log('journal.rumor-road-'+(c.value?'bandits':'quiet'),{a:townId(road.a),b:townId(road.b),day},'player');
  else if(c.kind==='site')log('journal.rumor-site-'+(c.value?'bandits':'empty'),{...who,place:c.target,day},'player');
  else if(c.kind==='place')log(n?'journal.rumor-place-person':'journal.rumor-place-town',{...who,place:c.target},'player');
  else if(c.kind==='market')log(n?'journal.rumor-market-person':'journal.rumor-market-town',{...who,place:c.target,prices:c.value,day},'player');
  else if(d.type==='ordinary')log('journal.rumor-resource-'+c.value+(n?'-person':'-town'),{...who,place:d.scope,good:d.kind,day},'player');
  else log('journal.rumor-point',{...who,place:d.scope,points:[{id:d.id,condition:c.value}],day},'player');
}
// People say it first, then the time passes; it cannot be called off halfway.
let rumorReply=null;
function finishAsking(entries,minutes,id=null){
  releaseRoadContacts();
  advancePlayerTime(minutes,'rumor');
  const stop=s.playerRoad?.carriage;if(stop)stop.shortStopMinutes+=minutes;
  rumorReply={world:s,minute:s.worldMinute,id,entries};commit();return true;
}
function askTown(){
  if(!rumorsEnabled()||townBlocked())return false;
  const news=townNews().slice(0,CONFIG.rumor.townLimit),entries=[];
  for(const c of news){hearRumor(c,townId(s.player.loc));entries.push(s.log[0]);}
  if(!news.length){log('journal.rumor-none-town');entries.push(s.log[0]);}
  return finishAsking(entries,CONFIG.rumor.townMinutes);
}
// Talking uses up a hired carriage's stop like any other activity on the road.
function carriageWaits(minutes){const c=s.playerRoad?.carriage;return !c||c.shortStopMinutes+minutes<=ROAD_SHORT_STOP;}
function canTalk(n){return rumorsEnabled()&&!blocked()&&personPair(n,s.player)&&carriageWaits(CONFIG.rumor.personMinutes);}
function talkTo(id){
  const n=s?.npcs.find(n=>n.id===id);if(!n||!canTalk(n))return false;
  const news=personNews(n).slice(0,CONFIG.rumor.personLimit);
  for(const c of news)hearRumor(c,{...personValue(n),role:n.role},n);
  if(!news.length)log('journal.rumor-none-person',{who:n},'player');
  return finishAsking([s.log[0]],CONFIG.rumor.personMinutes,id);
}
// The player's own newer sighting replaces what they heard, and old news is dropped.
function refreshRumors(){
  if(!rumorsEnabled()||s.dead)return;
  if(!playerOutsideTown()){
    const i=s.player.loc;
    keepRumor({kind:'market',target:townId(i),value:rumorPrices(i,s.towns[i].stock),at:s.worldMinute},'own');
  }
  s.rumors=s.rumors.filter(r=>r.kind==='place'?!s.player.placeKnowledge.places[r.target].visited:s.worldMinute-r.at<rumorLife()&&r.at>ownSighting(r.kind,r.target));
}
function validRumors(w){
  const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v),int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b,size=(v,n)=>Object.keys(v).length===n;
  const condition=v=>['depleted','scarce','available'].includes(v),town=id=>placeById(id)?.kind==='town',site=id=>!!placeById(id)&&!town(id);
  const source=(r,v)=>v==='own'?r.kind==='market':typeof v==='string'?town(v):obj(v)&&size(v,3)&&hasText('role',v.role)&&v.id!==w.player.id&&validPersonValue({id:v.id,...(Object.hasOwn(v,'nameText')?{nameText:v.nameText}:{name:v.name})},w);
  const content={market:r=>town(r.target)&&TEXT_VARIABLES.prices.valid(r.value),road:r=>BANDIT_SITES.some(b=>b.roads.includes(r.target))&&typeof r.value==='boolean',
    site:r=>BANDIT_SITES.some(b=>b.placeId===r.target)&&typeof r.value==='boolean',place:r=>site(r.target)&&r.value===true,resource:r=>resourceExists(w,r.target)&&condition(r.value)};
  if(Object.hasOwn(w,'rumors')){
    if(w.v!==6||!Array.isArray(w.rumors)||new Set(w.rumors.map(r=>r?.kind+' '+r?.target)).size!==w.rumors.length)return false;
    if(!w.rumors.every(r=>obj(r)&&size(r,6)&&Object.hasOwn(content,r.kind)&&typeof r.target==='string'&&content[r.kind](r)&&int(r.heard,0,w.worldMinute)&&int(r.at,0,r.heard)&&source(r,r.source)))return false;
    if(!w.rumors.every(r=>!site(rumorScope(r))||w.player.placeKnowledge.places[rumorScope(r)]?.located))return false;
  }
  if(!Object.hasOwn(w,'publicNews'))return true;
  const news=w.publicNews,ids=Object.keys(publicSnapshot(w).resources);
  return w.v===6&&Array.isArray(news)&&int(news.length,1,2)&&news.every((x,i)=>obj(x)&&size(x,4)&&int(x.at,0,i?news[i-1].at-1:w.worldMinute)&&
    Array.isArray(x.stocks)&&x.stocks.length===towns.length&&x.stocks.every(t=>Array.isArray(t)&&t.length===goods.length&&t.every(v=>int(v,0,Number.MAX_SAFE_INTEGER)))&&
    obj(x.resources)&&size(x.resources,ids.length)&&ids.every(id=>condition(x.resources[id]))&&
    Array.isArray(x.roads)&&new Set(x.roads).size===x.roads.length&&x.roads.every(id=>BANDIT_SITES.some(b=>b.roads.includes(id))));
}
