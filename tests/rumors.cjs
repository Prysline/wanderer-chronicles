'use strict';
// Rumors: what is told, in which order, how long it lasts, and that nothing distant leaks.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1],app={innerHTML:''};
new Function('document','localStorage','confirm','alert','assert',source+`
askConfirm=()=>true;save=()=>{};
const copy=x=>JSON.parse(JSON.stringify(x)),H=60,D=1440,find=(k,t)=>s.rumors.find(r=>r.kind===k&&r.target===t);
const told=n=>s.log.filter(e=>e.m.startsWith('journal.rumor-')).slice(0,n).map(e=>e.m);
function fresh(seed='42'){newGame('聽聞',seed);CONFIG.visitor.maxActive=0;s.player.food=90;s.rumors=s.rumors.filter(r=>r.source==='own');return s.player;}
// A person beside the player who remembers only what the test gives them.
function teller(role='hunter'){
  const n=s.npcs.find(n=>n.role===role);delete n.npcActivity;delete n.npcLocal;n.loc=s.player.loc;n.food=40;n.satiety=6000;n.stamina=6000;
  delete n.banditSeen;delete n.marketKnowledge;n.placeKnowledge=initialPlaceKnowledge({...s,worldMinute:0},n.loc);n.placeKnowledge.resources={};
  startNpcActivity(n,'wait','unknown',20000);return n;
}
const pass=minutes=>{advancePlayerTime(minutes,'wait');commit();assert(validRelease(copy(s)));};

// Morning news: prices of neighbours come eight hours later, and only of neighbours.
{
  const p=fresh(),near=adj(0),far=towns.map((_,i)=>i).filter(i=>i&&!near.includes(i));
  assert(near.length&&far.length);assert.equal(s.publicNews.length,1);assert(validRelease(copy(s)));
  assert(!townNews().some(c=>c.kind==='market'));
  pass(8*H);assert.deepEqual(townNews().filter(c=>c.kind==='market').map(c=>c.target).sort(),near.map(townId).sort());
  pass(8*H);assert.equal(s.worldMinute%D,0);assert.equal(s.publicNews.length,2);
  const x=townNews().find(c=>c.kind==='market');assert.equal(x.at,s.publicNews[1].at,'yesterday until the news arrives');
  pass(8*H);assert.equal(townNews().find(c=>c.kind==='market').at,s.publicNews[0].at);
  // Prices shown are the ones of that morning.
  const i=near[0],stock=s.publicNews[0].stocks[i];s.towns[i].stock=goodIds.map(()=>0);
  assert.deepEqual(townNews().find(c=>c.target===townId(i)).value,goodIds.map((good,g)=>({good,price:stock[g]?price(i,g,stock[g]):null})));
}
// Changing everything far away changes neither the answer nor the page.
{
  fresh();pass(2*D);const before=JSON.stringify(townNews());rumorReply=null;render();const shown=rumorsMarkup();
  const keep=copy(s);
  s.banditState.groups=[];for(const t of s.towns.slice(1))t.stock=goodIds.map(()=>1);for(const id of Object.keys(s.placeState.stocks))s.placeState.stocks[id]=0;
  assert.equal(JSON.stringify(townNews()),before);assert.equal(rumorsMarkup(),shown);
  for(const n of keep.npcs){const m=s.npcs.find(x=>x.id===n.id),was=JSON.stringify(personNews(m));s.towns.forEach(t=>t.stock=goodIds.map(()=>5));assert.equal(JSON.stringify(personNews(m)),was);}
}
// Asking in town: two at most, bandits first, then places, and never the same news twice.
{
  const p=fresh();s.publicNews[0].roads=['road-0-1'];const dice=s.r,at=s.worldMinute,hp=p.hp;
  const order=townNews().map(c=>RUMOR_ORDER.indexOf(c.kind));assert.deepEqual(order,[...order].sort());assert.equal(s.r,dice,'no random draw');
  assert(askTown());assert.equal(s.worldMinute,at+30);assert.deepEqual(told(2),['journal.rumor-place-town','journal.rumor-road-bandits']);
  assert(rumorReplyMarkup().includes('盜匪')||rumorReply.entries.length===2);assert(app.innerHTML.includes('rumor-reply'));
  const r=find('road','road-0-1');assert.deepEqual([r.value,r.source,r.at],[true,'town-0',at]);
  const w=p.placeKnowledge.places.woodland;assert.deepEqual(w,{located:true,visited:false,observedAt:null});assert(!p.placeKnowledge.routes.includes('path-woodland-entry'));
  let rounds=0;while(townNews().length){const n=s.rumors.length+s.log.length;assert(askTown());assert(++rounds<9);}
  const count=s.rumors.length,log=s.log.length;assert(askTown());assert.equal(told(1)[0],'journal.rumor-none-town');assert.equal(s.rumors.length,count);assert(validRelease(copy(s)));
  // A quiet road is worth telling only to someone who heard of bandits there, once.
  s.publicNews=[{...copy(s.publicNews[0]),at:s.worldMinute,roads:[]},s.publicNews[0]];
  const quiet=townNews().filter(c=>c.kind==='road');assert.deepEqual(quiet.map(c=>[c.target,c.value]),[['road-0-1',false]]);
  askTown();assert(told(2).includes('journal.rumor-road-quiet'));assert(!townNews().some(c=>c.kind==='road'));
}
// Talking: one thing the person saw, with their name; what they heard from others is left out.
{
  const p=fresh(),n=teller('merchant'),at=s.worldMinute;
  const seen=(i,at,more={})=>({at,stock:goodIds.map((_,g)=>g?0:30),cash:9,bids:goodIds.map(()=>[]),incoming:goodIds.map(()=>0),...more});
  n.placeKnowledge.places['cave-inner']={located:true,visited:true,observedAt:100};n.placeKnowledge.places.cave={located:true,visited:true,observedAt:90};
  n.banditSeen={'cave-inner':{id:s.banditState.groups[0]?.id??1,observedAt:100}};
  n.marketKnowledge={3:seen(3,200),2:seen(2,300,{observer:s.npcs.find(x=>x!==n).id})};n.placeKnowledge.places['town-3']={located:true,visited:true,observedAt:200};
  n.placeKnowledge.resources={'cache-cave-inner':{observedAt:100,condition:'scarce'},'road-0-1:food':{observedAt:50,condition:'depleted'}};
  assert(validRelease(copy(s)));
  const want=[['site','cave-inner'],['place','cave'],['market','town-3'],['resource','cache-cave-inner'],['resource','road-0-1:food']],ids=['site-bandits','place-person','market-person','point-scarce','resource-depleted-person','none-person'];
  // Standing in town, the merchant also knows this market, which the player can see for themselves.
  for(const [i,m] of ids.entries()){
    const t=s.worldMinute;assert(talkTo(n.id),m);assert.equal(s.worldMinute,t+10);assert.equal(told(1)[0],'journal.rumor-'+m);
    if(want[i]){const r=find(...want[i]);assert(r,m);assert.deepEqual(r.source,{...personValue(n),role:'merchant'});}
    assert(validRelease(copy(s)));
  }
  assert(p.placeKnowledge.places['cave-inner'].located&&!p.placeKnowledge.places['cave-inner'].visited);assert(!p.placeKnowledge.resources['cache-cave-inner'],'a special find still has to be found');
  const all=s.log.map(messageText).join()+rumorsMarkup();assert(!/#\\d|undefined|null|NaN|\\{/.test(all.replace(/&#\\d+;/g,'')),all);assert(all.includes('缺貨'));
  // The person may leave for good; the rumor keeps the name.
  s.npcs=s.npcs.filter(x=>x!==n);assert(rumorsMarkup().includes(personText(n)));
  // Nobody can be asked from elsewhere, during an activity or from far away.
  const other=s.npcs.find(x=>!personPair(x,p));assert(!talkTo(other.id));assert(!talkTo(99999));
}
// Own sightings win when newer, and news is dropped ten days after it was seen.
{
  const p=fresh(),n=teller();s.worldMinute+=0;
  n.placeKnowledge.places.woodland=n.placeKnowledge.places['cave-inner']={located:true,visited:true,observedAt:0};
  p.placeKnowledge.places.woodland={located:true,visited:false,observedAt:null};p.placeKnowledge.places['cave-inner']={located:true,visited:false,observedAt:null};
  n.placeKnowledge.resources={'woodland:herb':{observedAt:60,condition:'available'}};n.banditSeen={'cave-inner':{id:null,observedAt:60}};
  assert(talkTo(n.id));assert.equal(told(1)[0],'journal.rumor-site-empty');assert(talkTo(n.id));assert.equal(find('resource','woodland:herb').value,'available');
  p.placeKnowledge.resources['woodland:herb']={observedAt:60,condition:'scarce'};refreshRumors();assert(!find('resource','woodland:herb'),'seen with own eyes');
  assert(!personNews(n).some(c=>c.target==='woodland:herb'));
  s.worldMinute=60+10*D-1;refreshRumors();assert(find('site','cave-inner'));
  s.worldMinute++;assert(!personNews(n).some(c=>c.kind==='site'));refreshRumors();assert(!find('site','cave-inner'));
  hearRumor({kind:'place',target:'cave',value:true,at:0},'town-0');refreshRumors();assert(find('place','cave'),'a place is remembered');
  observePlace(s,p,'cave');refreshRumors();assert(!find('place','cave'));
}
// The market in front of the player is their own sighting and never told as news.
{
  const p=fresh();const own=find('market','town-0');assert.equal(own.source,'own');const was=own.value[0].price;
  for(let i=0;i<4;i++)trade(0,true);assert.equal(find('market','town-0').value[0].price,price(0,0));
  const n=teller('merchant');n.marketKnowledge={0:{at:s.worldMinute,stock:goodIds.map(()=>1),cash:1,bids:goodIds.map(()=>[]),incoming:goodIds.map(()=>0)}};assert(!personNews(n).some(c=>c.kind==='market'));
}
// Rumors never reach the gathering rules, and asking on the road uses up a hired carriage's stop.
{
  const p=fresh(),n=teller();s.player.gold=500;assert(startLifeActivity('travel',480,{mode:'time'},1,'carriage'));advanceLifeActivity(60);if(s.battle){s.battle=null;}
  if(s.playerActivity)parkPlayerRoad();assert(s.playerRoad?.carriage);
  const a=actorPosition(s,p);n.npcActivity=undefined;delete n.npcActivity;s.roadContacts=undefined;delete s.roadContacts;
  const pair=personPair;personPair=(x,y)=>x===n&&y===p;const left=s.playerRoad.carriage.shortStopMinutes;
  assert(talkTo(n.id));assert.equal(s.playerRoad.carriage.shortStopMinutes,left+10);
  s.playerRoad.carriage.shortStopMinutes=ROAD_SHORT_STOP-5;assert(!canTalk(n)&&!talkTo(n.id));assert(talkButton(n).includes('disabled'));personPair=pair;assert(!askTown(),'only in a town');
}
// Hunger still counts: the talk is finished, the journey may end.
{
  const p=fresh();p.food=0;p.satiety=0;p.hp=1;p.starvationMinutes=lifeConfig.starvationInterval-1;assert(askTown());assert(s.dead);assert(validRelease(copy(s)));assert(!askTown());
}
// Older saves gain both fields on load and nothing else; malformed ones are refused.
{
  fresh();pass(D);askTown();const now=copy(s),old=copy(now);delete old.rumors;delete old.publicNews;
  assert(validRelease(old));const opened=hydrateJourney(copy(old)),{rumors,publicNews,...rest}=copy(opened);
  assert.deepEqual(rest,old);assert.deepEqual(rumors,[]);assert.equal(publicNews.length,1);assert.equal(publicNews[0].at,old.worldMinute);assert(validRelease(copy(opened)));
  s=opened;commit();assert(askTown());
  const x=now.rumors.find(r=>r.source!=='own'),bad=f=>{const w=copy(now);f(w,w.rumors.find(r=>r.source!=='own'));assert(!validRelease(w),String(f));};
  assert(x);bad(w=>w.rumors={});bad(w=>w.rumors.push(copy(w.rumors[0])));bad((w,r)=>r.kind='person');bad((w,r)=>r.at=r.heard+1);bad((w,r)=>r.heard=w.worldMinute+1);bad((w,r)=>r.source='own');
  bad((w,r)=>r.source='woodland');bad((w,r)=>r.source={id:999999,name:'person-01',role:'hunter'});bad((w,r)=>r.extra=1);bad((w,r)=>r.value='yes');bad(w=>w.publicNews=[]);
  bad(w=>w.publicNews[0].roads=['road-9']);bad(w=>w.publicNews.reverse());bad(w=>w.publicNews[0].resources={});bad(w=>w.publicNews[0].stocks.pop());
}
// A long, talkative life keeps the save valid and the list bounded.
{
  let heard=0;
  for(const seed of ['1','42','7']){
    fresh(seed);
    for(let day=0;day<25&&!s.dead;day++){
      s.player.food=20;askTown();askTown();for(const n of s.npcs.filter(n=>canTalk(n)))if(s.npcs.includes(n)&&canTalk(n))talkTo(n.id);
      heard+=s.rumors.length;advancePlayerTime(D-s.worldMinute%D,'wait');commit();assert(validRelease(copy(s)),seed+' '+day);
      if(day%5===0){const id=adj(s.player.loc)[0];s.player.loc=id;observePlace(s,s.player,townId(id));reconcileLifeProgress();commit();}
    }
    assert(s.rumors.length<60);
  }
  assert(heard>100);
}
console.log('PASS: rumors come from morning news and personal memory, in order, dated, bounded and without leaks');
`)({getElementById:id=>id==='app'?app:null,querySelector:()=>null,querySelectorAll:()=>[],activeElement:null},{getItem:()=>null,setItem(){},removeItem(){}},()=>true,()=>{},assert);
