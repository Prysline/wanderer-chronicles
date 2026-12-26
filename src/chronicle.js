// Journey goals, tallies and surveys. They only observe the world: no rewards, no random draws.
// The field is optional in v:6, so a save from before it existed stays valid and starts counting on load.
const JOURNEY_GOALS=[
  {id:'afar',stamp:'遠行',name:'第一次抵達其他城鎮',need:1,value:w=>visitedTowns(w).length-1},
  {id:'towns',stamp:'五城',name:'走遍五城',need:5,value:w=>visitedTowns(w).length},
  {id:'savings',stamp:'積蓄',name:'持有 200 G',need:200,value:w=>w.player.gold,unit:'money'},
  {id:'trust',stamp:'信用',name:'完成 3 件委託',need:3,value:w=>w.chronicle.counts.quests},
  {id:'work',stamp:'零工',name:'第一次打零工',need:1,value:w=>w.chronicle.counts.works},
  {id:'duty',stamp:'勤務',name:'第一次完成治安勤務或駐防',need:1,value:w=>w.chronicle.counts.duties},
  {id:'victory',stamp:'除匪',name:'第一次擊敗匪徒',need:1,value:w=>w.chronicle.counts.won},
  {id:'wild',stamp:'入野',name:'第一次走進野外場所',need:1,value:w=>visitedSites(w).length},
  {id:'find',stamp:'尋得',name:'第一次主動探索有發現',need:1,value:w=>w.chronicle.counts.finds},
  {id:'month',stamp:'滿月',name:'活過 30 日',need:30,value:w=>w.day-1,unit:'days'}
];
const CHRONICLE_COUNTS=['won','fled','quests','works','duties','explorations','finds'],SURVEY_RECENT=5;
function visitedPlaces(w){return Object.entries(w.player.placeKnowledge?.places??{}).filter(([,p])=>p.visited).map(([id])=>placeById(id));}
function visitedTowns(w){return visitedPlaces(w).filter(p=>p.kind==='town');}
function visitedSites(w){return visitedPlaces(w).filter(p=>p.kind!=='town');}
// Day 0 marks a goal already met when an older save was first opened.
function ensureChronicle(w){
  if(w.v!==6||w.chronicle)return w;
  w.chronicle={since:w.worldMinute,stamps:{},counts:Object.fromEntries(CHRONICLE_COUNTS.map(k=>[k,0])),surveys:{}};
  if(!chronicleComplete(w))for(const g of JOURNEY_GOALS)if(g.value(w)>=g.need)w.chronicle.stamps[g.id]=0;
  return w;
}
function chronicleComplete(w){return w.chronicle.since===minuteAt(CONFIG.start.day,8);}
function countChronicle(key){
  const c=s.chronicle?.counts;if(c&&c[key]<Number.MAX_SAFE_INTEGER)c[key]++;
}
// A stamp stays for the whole journey, even if the money is spent afterwards.
function stampGoals(){
  if(!s?.chronicle)return;
  for(const g of JOURNEY_GOALS)if(!Object.hasOwn(s.chronicle.stamps,g.id)&&g.value(s)>=g.need){
    s.chronicle.stamps[g.id]=s.day;log('journal.stamp',{stamp:g.id,goal:g.id});
  }
}
function recordSurvey(a){
  if(!s.chronicle||a.kind!=='explore'||a.endMinute<=a.startMinute||a.stop?.condition==='points'&&!a.discoveries)return;
  const scope=positionScope(actorPlacePosition(s,s.player));if(!scope)return;
  const row=s.chronicle.surveys[scope]??={count:0,recent:[]};
  row.count++;row.recent=[{at:a.endMinute,minutes:a.endMinute-a.startMinute,found:a.discoveries??0},...row.recent].slice(0,SURVEY_RECENT);
  countChronicle('explorations');if(a.discoveries)countChronicle('finds');
}
function validChronicle(w){
  if(!Object.hasOwn(w,'chronicle'))return true;
  const c=w.chronicle,obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v),int=(v,a,b=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
  if(w.v!==6||!obj(c)||Object.keys(c).length!==4||!int(c.since,minuteAt(CONFIG.start.day,8),w.worldMinute)||!obj(c.stamps)||!obj(c.counts)||!obj(c.surveys))return false;
  if(Object.keys(c.counts).length!==CHRONICLE_COUNTS.length||!CHRONICLE_COUNTS.every(k=>int(c.counts[k],0))||c.counts.finds>c.counts.explorations)return false;
  if(!Object.entries(c.stamps).every(([id,day])=>JOURNEY_GOALS.some(g=>g.id===id)&&int(day,0,w.day)&&(day>0?day>=worldDayAt(c.since):!chronicleComplete(w))))return false;
  let total=0;
  for(const [scope,row] of Object.entries(c.surveys)){
    if(!(roadById(scope)||placeById(scope)&&placeById(scope).kind!=='town')||!obj(row)||Object.keys(row).length!==2||!int(row.count,1)||!Array.isArray(row.recent)||row.recent.length!==Math.min(row.count,SURVEY_RECENT))return false;
    let last=w.worldMinute;
    for(const e of row.recent){
      if(!obj(e)||Object.keys(e).length!==3||!int(e.at,c.since,last)||!int(e.minutes,1,e.at)||!int(e.found,0))return false;
      last=e.at;
    }
    total+=row.count;
  }
  return total===c.counts.explorations;
}
