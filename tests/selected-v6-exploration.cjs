'use strict';
// Illustrative fixed player strategy; death is a valid observation, not a balance assertion.
// Uses only current game actions and known route/resource choices; no world/config overrides.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const seeds=[1,42,12345,20261208,4294967295];
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const source=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function explorationPolicy(seed,days){
  commit=()=>{};newGame('探索生活策略',String(seed));
  const A=(x,m)=>{if(!x)throw Error(m+' at '+s.day+' / '+s.worldMinute)};
  const start=s.worldMinute,target=start+days*1440,p=s.player;
  const attempts={},counts={},visited=new Set(),discoveries=new Set();let step=0,checked=0,foodGathered=0,herbsGathered=0,workGold=0,sales=0,purchases=0,encounters=0,zeroProgress=0;
  function verify(){A(validRelease(s),'invalid save');checked++}
  function count(k){counts[k]=(counts[k]||0)+1}
  function act(kind,duration,resource=null,to=null){
    if(!startLifeActivity(kind,duration,{mode:'time'},to,'steady','passive',resource))return false;
    count(kind);playLifeActivity();const a=s.activityResult;
    if(a?.kind===kind){foodGathered+=a.food??0;herbsGathered+=a.herb??0;workGold+=a.wage??0;}return true;
  }
  function link(id){if(!startLocalJourney(id))return false;count('localTravel');playLifeActivity();return true}
  function pathHome(from){
    const q=[[from,null]],seen=new Set([from]);
    while(q.length){const [id,first]=q.shift();if(id==='town-2')return first;
      for(const x of knownLocalConnections({kind:'place',placeId:id},p.placeKnowledge.routes)){
        if(x.to.kind!=='place'||seen.has(x.to.placeId))continue;seen.add(x.to.placeId);q.push([x.to.placeId,first??x.id]);
      }
    }return null;
  }
  function gather(kind,minutes){for(const o of knownGatherTargets(s,p,kind))if(act(kind,minutes,o.id))return true;return false}
  function policy(){
    if(s.battle){encounters++;for(let i=0;s.battle&&i<40;i++)flee();A(!s.battle,'combat cap');return;}
    if(s.gatherDecision){resolveGatherDecision('stop');count('tieStop');return;}
    if(s.playerActivity){if(s.playerActivity.state==='paused')s.playerActivity.state='running';playLifeActivity();return;}
    if(p.stamina<1800||p.hp<20&&p.satiety>2400){if(act('rest',240))return;}
    if(s.playerLocal?.path){A(beginLocalMovement(),'resume path');playLifeActivity();return;}
    if(s.playerRoad){A(startRoadContinuation(),'continue road');if(s.playerActivity)playLifeActivity();return;}
    if(s.playerLocal?.placeId){
      const id=s.playerLocal.placeId;visited.add(id);
      if(p.food<3&&gather('food',240))return;
      if(p.food<2){const l=pathHome(id);if(l&&link(l))return;}
      if(p.food>=2&&playerExplorationAvailable()&&(attempts[id]??0)<3){
        attempts[id]=(attempts[id]??0)+1;if(act('explore',120))return;
      }
      const connections=knownLocalConnections(actorPlacePosition(s,p),p.placeKnowledge.routes);
      const unknown=connections.find(x=>x.to.kind==='place'&&placeById(x.to.placeId).kind!=='town'&&!p.placeKnowledge.places[x.to.placeId]?.visited);
      if(unknown&&p.food>=2&&link(unknown.id))return;
      if(p.herb<4&&p.food>=2&&gather('herb',240))return;
      const home=pathHome(id);if(home&&link(home))return;
      if(act('wait',60))return;
    }else{
      while(p.herb>1&&s.towns[p.loc].stock[1]<marketCap(1,p.loc)){const g=p.gold,h=p.herb;trade(1,false);if(p.herb===h)break;sales+=p.gold-g;count('sellHerb')}
      while(p.food<4&&s.towns[p.loc].stock[0]>0&&p.gold>=price(p.loc,0)){const g=p.gold,food=p.food;trade(0,true);if(p.food===food)break;purchases+=g-p.gold;count('buyFood')}
      if(p.food<3&&gather('food',240))return;
      if(p.food<4||p.gold<10){if(act('work',240))return;if(gather('food',240))return;}
      if(p.stamina<3000&&act('rest',240))return;
      if(p.loc!==2){
        const q=[[p.loc,null]],seen=new Set([p.loc]);let dest=null;
        while(q.length){const [i,first]=q.shift();if(i===2){dest=first;break}for(const j of adj(i))if(!seen.has(j)){seen.add(j);q.push([j,first??j])}}
        if(dest!==null&&act('travel',480,null,dest))return;
      }
      if(p.loc===2&&p.food>=3&&link('path-stream-village'))return;
      if(p.food<4&&gather('food',240))return;
      if(act('work',240)||act('wait',60))return;
    }throw Error('no policy action');
  }
  verify();
  while(s.worldMinute<target&&!s.dead&&step++<days*60){
    const before=s.worldMinute;policy();verify();
    if(s.worldMinute===before){if(++zeroProgress>8)throw Error('stalled')}else zeroProgress=0;
    for(const id of Object.keys(p.placeKnowledge.resources))if(resourceById(id)?.type!=='ordinary')discoveries.add(id);
  }
  A(s.dead||s.worldMinute>=target,'horizon');
  return {seed,requestedDays:days,day:s.day,elapsedMinutes:s.worldMinute-start,dead:s.dead,hp:p.hp,food:p.food,herb:p.herb,gold:p.gold,visited:[...visited],knownRoutes:p.placeKnowledge.routes.filter(x=>x.startsWith('path-')),discoveries:[...discoveries],counts,foodGathered,herbsGathered,workGold,sales,purchases,encounters,checked,finalState:JSON.stringify(s)};
}
function run(seed,days){
 const app={innerHTML:''};
 const ctx=vm.createContext({document:{getElementById:()=>app},localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},confirm:()=>true});
 vm.runInContext(source,ctx);
 return JSON.parse(vm.runInContext('JSON.stringify(('+explorationPolicy.toString()+')('+seed+','+days+'))',ctx));
}
assert.deepEqual(run(12345,30),run(12345,30));
const runs=seeds.map(seed=>{const {finalState,...observation}=run(seed,90);return {...observation,finalStateSHA256:crypto.createHash('sha256').update(finalState).digest('hex')};});
const report={sourceSHA256:crypto.createHash('sha256').update(html).digest('hex'),seeds,verification:'30-day full-state repeat; valid state after each policy decision; five 90-day horizons or actual death',notes:'Fixed illustrative exploration/living policy, not optimized. Known routes only; up to three active searches per site; normal encounters, needs, trade and work. Last activity can cross requested horizon. Death is recorded, not prohibited. Counts represent successful activity starts; production is reported from immediate activity results, not gross world production.',runs};
const out=process.argv[2];if(out)fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');else console.log(JSON.stringify(report,null,2));
console.log('PASS: exploration policy deterministic repeat and five 90-day observations (or actual death)');
