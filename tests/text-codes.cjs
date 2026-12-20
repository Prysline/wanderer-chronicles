'use strict';
// Saved text IDs: every old wording has one ID, old saves convert safely, and the
// game plays exactly like an earlier release that still saved Chinese wording.
// Usage: node tests/text-codes.cjs [earlier.html seed ...]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const copy=x=>JSON.parse(JSON.stringify(x));
const api=['newGame','validRelease','upgradeRelease','hydrateJourney','startLifeActivity','advanceLifeActivity','startRoadContinuation','startLocalJourney','trade','attack','flee','accept','complete','toggleFollow','interruptedRemainder','parkPlayerRoad','resolveGatherDecision','startBattle','render','blocked','adj'];
function load(file,stored={}){
  const source=fs.readFileSync(file,'utf8').match(/<script>([\s\S]*?)<\/script>/)[1],app={innerHTML:''},memory=new Map(Object.entries(stored)),inputs=[];
  const g=new Function('document','localStorage','confirm','alert',source+`
if(typeof askConfirm!=='undefined'){askConfirm=()=>true;showNotice=()=>{};}playLifeActivity=()=>{};
return {${api.map(n=>`${n}:typeof ${n}==='undefined'?undefined:${n}`)},get s(){return s},set s(v){s=v},
 run(code){return eval(code)}};`)({getElementById:id=>id==='app'?app:null,querySelector:()=>null,querySelectorAll:()=>[],activeElement:null,createElement:()=>{const e={click(){}};inputs.push(e);return e}},
    {getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},()=>true,()=>{});
  return Object.assign(g,{app,memory,inputs});
}
const page=path.join(__dirname,'../index.html'),now=load(page);

// Names shown differently from the wording older saves hold.
const RENAMED={'person-02':'羅南','person-07':'賽門','visitor-03':'雷蒙','visitor-05':'莫里','visitor-08':'海柔'};
// Comparisons with an earlier release show its names, so everything else must match exactly.
function earlierNames(g){g.run("for(const [name,id] of Object.entries(SAVED_TEXT.people))TEXT_LANGUAGES['zh-Hant']['person.'+id]=name");}
// An old save shows the new name for the person, while sentences already written keep the old one.
function renaming(){
  now.newGame('改名','42');
  const w=oldWording(now.s),n=w.npcs.find(n=>n.name==='羅恩'),t='羅恩帶著糧食離開青石鎮。';
  n.followed=true;w.log.unshift({day:w.day,t,category:'world',refs:[{id:n.id,start:0,end:2}]});
  const x=now.upgradeRelease(w);assert(now.validRelease(x));assert.equal(x.npcs.find(m=>m.id===n.id).name,'person-02');
  now.s=now.hydrateJourney(x);now.render();
  assert(now.app.innerHTML.includes('羅南'));assert.equal(now.s.log[0].t,t);assert(now.run('journalText(s.log[0])').includes('羅恩'));
  const shown=Object.values(now.run('SAVED_TEXT').people).map(id=>now.run('textOf')('person.'+id));
  assert.equal(new Set(shown).size,shown.length,'names stay distinct');
}

function tables(){
  const {SAVED_TEXT:old,TEXT_MESSAGES:ids,TEXT_LANGUAGES:lang}=now.run('({SAVED_TEXT,TEXT_MESSAGES,TEXT_LANGUAGES})');
  const zh=lang['zh-Hant'],groups={people:'person',roles:'role',goals:'goal',actions:'action',reasons:'reason'};
  for(const [list,group] of Object.entries(groups)){
    const codes=Object.values(old[list]);assert.equal(new Set(codes).size,codes.length,list);
    for(const [text,code] of Object.entries(old[list])){
      assert(Object.hasOwn(ids,group+'.'+code),code);
      // The saved wording for town work was already shown differently.
      if(code!=='contract')assert.equal(zh[group+'.'+code],code==='work'&&group==='action'?'打零工並補給':RENAMED[code]??text);
    }
  }
  const action=t=>now.run('savedAction')(t);
  assert.deepEqual(action('前往白河港途中（尋找補給）'),{id:'travel',to:'town-1',goal:'seek-provision'});
  assert.deepEqual(action('前往北境要塞履行個人委託'),{id:'travel-contract',to:'town-4'});
  assert.deepEqual(action('抵達青石鎮'),{id:'arrive',town:'town-0'});assert.deepEqual(action('抵達野外場所'),{id:'arrive-site'});
  assert.deepEqual(action('運送藥草前往赤松村'),{id:'haul',good:'herb',to:'town-2'});assert.deepEqual(action('出售藥草'),{id:'sell',good:'herb'});
  for(const t of ['前往某地途中（巡邏）','前往白河港途中（不明）','抵達某地','constructor',''])assert.deepEqual(action(t),{id:'legacy',text:t});
  const show=a=>now.run('actionText')(a);
  for(const t of ['前往白河港途中（尋找補給）','前往北境要塞履行個人委託','抵達青石鎮','運送藥草前往赤松村','出售糧食','沒有對照的行動'])assert.equal(show(action(t)),t);
}
// Back to the wording an older release saved; only used to build test saves.
function oldWording(w){
  const t=now.run('SAVED_TEXT'),back=(list,code)=>Object.keys(t[list]).find(k=>t[list][k]===code);
  const x=copy(w);delete x.textFormat;
  for(const n of [...x.npcs,...(x.dormantVisitors??[])]){
    n.name=back('people',n.name);n.role=back('roles',n.role);n.action=back('actions',n.action.id)??now.run('actionText')(n.action);
    n.npcGoal=back('goals',n.npcGoal);if(n.npcActivity)n.npcActivity.goal=back('goals',n.npcActivity.goal);
    if(n.npcLocal?.returnRoad)n.npcLocal.returnRoad.goal=back('goals',n.npcLocal.returnRoad.goal);
  }
  if(x.activityResult?.reason)x.activityResult.reason=back('reasons',x.activityResult.reason);
  return x;
}
function conversion(){
  now.newGame('舊檔','42');now.startLifeActivity('food',120);now.advanceLifeActivity(120);
  const current=copy(now.s),old=oldWording(current),before=JSON.stringify(old);
  const convert=x=>now.upgradeRelease(x);
  assert(!now.validRelease(old),'unconverted save');assert.deepEqual(convert(old),current);assert.equal(JSON.stringify(old),before,'input untouched');
  assert.equal(convert(current),current,'already converted');
  const odd=copy(old);odd.npcs[0].action='做著從未見過的事';odd.npcs[0].npcGoal='沒有對照的目標';odd.npcs[0].name='外地人';odd.activityResult.reason='沒有對照的原因';
  const kept=convert(odd);assert(now.validRelease(kept));
  assert.deepEqual(kept.npcs[0].action,{id:'legacy',text:'做著從未見過的事'});assert.equal(kept.npcs[0].npcGoal,'unknown');
  assert.equal(kept.npcs[0].nameText,'外地人');assert(!Object.hasOwn(kept.npcs[0],'name'));
  assert.equal(kept.activityResult.reasonText,'沒有對照的原因');assert.equal(now.run('resultReasonText')(kept.activityResult),'沒有對照的原因');
  now.s=now.hydrateJourney(kept);now.render();assert(now.app.innerHTML.includes('沒有對照的原因'));
  // An unreadable save leaves both the running journey and the stored file alone.
  for(const change of [x=>x.npcs[0].role='國王',x=>delete x.npcs[0].role,x=>x.npcs[0].action=3,x=>x.npcs[0].npcGoal=null]){
    const x=copy(old);change(x);assert(!now.validRelease(convert(x)));
  }
  for(const change of [x=>x.textFormat=2,x=>x.npcs[0].name='伊蓮',x=>x.npcs[0].nameText='兩個名字',x=>x.npcs[0].role='商人',x=>x.npcs[0].action='巡邏',
    x=>x.npcs[0].action={id:'nothing'},x=>x.npcs[0].action={id:'arrive'},x=>x.npcs[0].action={id:'arrive',town:'town-9'},x=>x.npcs[0].action={id:'rest',extra:1},
    x=>x.npcs[0].action={id:'travel',to:'town-1',goal:'x'},x=>x.npcs[0].npcGoal='巡邏',x=>x.activityResult.reason='未知',x=>x.activityResult={...x.activityResult,reason:'time-limit',reasonText:'兩個原因'}]){
    const x=copy(current);change(x);assert(!now.validRelease(x),String(change));
  }
}

// The two ways a player actually brings an old save in: opening the page and choosing a file.
async function opening(old){
  const key='wanderer_sandbox_v6',raw=JSON.stringify(old),seen=g=>{
    assert(g.s,'journey opened');assert(now.validRelease(copy(g.s)));assert.equal(g.s.textFormat,1);assert(g.app.innerHTML.includes(old.player.name));
  };
  const opened=load(page,{[key]:raw});seen(opened);
  opened.run('save()');assert.equal(JSON.parse(opened.memory.get(key)).textFormat,1);
  const imported=load(page),pick=async text=>{imported.run('importSave()');const input=imported.inputs.at(-1);input.files=[{text:async()=>text}];await input.onchange();};
  await pick(raw);seen(imported);assert.equal(JSON.parse(imported.memory.get(key)).textFormat,1);
  const kept=imported.memory.get(key),broken=copy(old);broken.npcs[0].role='國王';
  for(const text of [JSON.stringify(broken),'{"v":6}','{"v":6,"npcs":[null]}','{bad']){
    await pick(text);assert.equal(imported.memory.get(key),kept,'refused file changes nothing');
    const refused=load(page,{[key]:text});assert.equal(refused.s,null);assert.equal(refused.memory.get(key),text,'unreadable save stays stored');
  }
}

// The only Chinese left in a save is whole journal sentences and the player's own name.
function savedChinese(w){
  const x=copy(w);delete x.log;delete x.battleRecord;delete x.player.name;
  return JSON.stringify(x).match(/[\u4e00-\u9fff]+/g);
}
function play(games,seed,steps,seen,check){
  let dice=(seed^0x5bd1e995)>>>0;
  const roll=n=>{dice=(Math.imul(dice,1664525)+1013904223)>>>0;return Math.floor(dice/4294967296*n)};
  const both=f=>games.forEach(f),lead=games[0];
  const start=()=>both(g=>{g.newGame('對照',String(seed));g.s.player.food=seed%2?20:2;g.render()});
  start();
  for(let step=0;step<steps;step++){
    if(lead.s.dead){seen.add('dead');start();}
    const pick=roll(100),a=roll(1000),s=lead.s;
    if(s.battle){seen.add('battle');both(g=>pick<80?g.attack():g.flee());}
    else if(s.gatherDecision)both(g=>g.resolveGatherDecision(pick<50?'stop':'continue'));
    else if(s.playerActivity){both(g=>{g.s.playerActivity.state='running';if(pick<8&&g.s.playerActivity.kind==='travel')g.parkPlayerRoad();else g.advanceLifeActivity(1+a%240)});}
    else if(s.playerRoad)both(g=>pick<25?g.startLifeActivity(['food','herb','explore','wait'][a%4],60):g.startRoadContinuation());
    else if(pick<10)both(g=>g.trade(a%2,a%3>0));
    else if(pick<14&&s.npcs.some(n=>n.visitorUntil))both(g=>g.toggleFollow(g.s.npcs.filter(n=>n.visitorUntil)[0].id));
    else if(pick<22)both(g=>{const q=g.s.quests.filter(q=>q.status==='open'&&q.from===g.s.player.loc)[0];if(q)g.accept(q.id)});
    else if(pick<26)both(g=>g.startBattle(false));
    else if(pick<46&&!s.playerLocal)both(g=>{const to=g.adj(g.s.player.loc);g.startLifeActivity('travel',480,{mode:'time'},to[a%to.length],['steady','stopgo'][a%2],['passive','active','avoid'][a%12?2:a%2])});
    else if(pick<52)both(g=>{const l=g.run("localLinks.map(l=>l.id)");g.startLocalJourney(l[a%l.length])});
    else both(g=>{const k=['food','herb','work','rest','explore','wait','inn'][a%7];g.startLifeActivity(k,k==='inn'?720:60+a%180)});
    both(g=>g.render());check(step);
  }
}
function note(mine,seen){
  for(const n of mine.npcs)seen.add('action.'+n.action.id).add('goal.'+n.npcGoal);
  if(mine.activityResult?.reason)seen.add('reason.'+mine.activityResult.reason);
  for(const k of ['dormantVisitors','roadContacts','playerLocal','battle'])if(mine[k])seen.add(k);
}
const people=g=>[g.s.player,...g.s.npcs,...(g.s.dormantVisitors??[])].map(n=>g.run('n=>personInfoMarkup(n)')(n)).join('\n');
// Buttons worded differently since the earlier release are put back to its wording, so everything else must match exactly.
// Where turning back costs more than the traveller has, only this release disables the button and says why.
function earlierButtons(html,seen){
  const swap=(pattern,text,name)=>{html=html.replace(pattern,(...m)=>{seen.add('button.'+name);return typeof text==='function'?text(...m):text.replace(/\$(\d)/g,(_,i)=>m[i]);});};
  swap(/(<button[^>]*onclick="if\(turnRoadTrip\(\)\)continueRoadTrip\(\)"[^>]*?) ?disabled([^>]*>[^<]*<\/button><\/div>)<div class="action-reason">回頭前往[^<]*：車資不足<\/div>/g,(_,a,b)=>a+' '+b,'fare-short');
  swap(/(onclick="continueRoadTrip\(\)"[^>]*>)繼續前往[^<]+/g,'$1繼續旅行','road');
  swap(/(onclick="continueLocalJourney\(\)"[^>]*>)繼續前往[^<]+/g,'$1繼續移動','path');
  swap(/onclick="if\((turnRoadTrip|turnLocalJourney)\(\)\)continue(?:RoadTrip|LocalJourney)\(\)"([^>]*>)回頭前往[^<]+/g,'onclick="$1()"$2原路折返','back');
  swap(/上次暫無，可能已恢復/g,'上次稀少','remembered');
  return html;
}
// Same rules: every step must give the same save and the same page.
function compare(old,seed,steps,seen){
  play([old,now],seed,steps,seen,step=>{
    // The earlier release's save, converted, is exactly this release's save.
    const converted=now.upgradeRelease(copy(old.s)),mine=copy(now.s);
    assert.deepEqual(converted,mine,`seed ${seed} step ${step}`);
    assert.equal(earlierButtons(now.app.innerHTML,seen),old.app.innerHTML,`page, seed ${seed} step ${step}`);
    assert(!/"legacy"|"unknown"|nameText|reasonText/.test(JSON.stringify(mine)));assert.equal(savedChinese(mine),null);
    if(step%10===0)assert(now.validRelease(mine)&&old.validRelease(copy(old.s)));
    if(step%10===5)assert.equal(people(now),people(old),'people');
    note(mine,seen);
    if(step%40===39){// Continue from the converted save, as a returning player would.
      now.s=now.hydrateJourney(converted);old.s=old.hydrateJourney(copy(old.s));
    }
  });
}
// Older rules: each of its saves converts without loss and can be continued.
async function continueSaves(old,seed,steps,seen){
  const opened=[];
  let saves=0,next=0,continued=0;
  play([old],seed,steps,seen,step=>{
    if(step%8)return;
    const was=copy(old.s),x=now.upgradeRelease(was);assert.equal(now.validRelease(x),old.validRelease(copy(was)),`seed ${seed} step ${step}`);if(!now.validRelease(x))return;note(x,seen);saves++;
    const back=oldWording(x);back.banditState.model=was.banditState.model;assert.deepEqual(back,was);
    // Whole days may only be skipped while the traveller is not busy.
    if(step%200===0)opened.push(was);
    if(step<next||was.playerActivity||was.battle||was.dead)return;
    next=step+200;continued++;
    now.s=now.hydrateJourney(x);now.render();
    for(let day=0;day<30;day++)now.run('advanceWorldDay()');
    assert(now.validRelease(copy(now.s)));
  });
  assert(continued>1);for(const was of opened)await opening(was);return saves;
}
(async()=>{
tables();conversion();renaming();now.newGame('舊旅人','42');await opening(oldWording(now.s));console.log('PASS: wording table, old-save conversion, unknown wording and malformed text IDs');
const [file,...seeds]=process.argv.slice(2);
if(file){
  earlierNames(now);
  const seen=new Set(),old=load(file),same=old.run('RELEASE_MODEL')===now.run('RELEASE_MODEL');
  for(const seed of (seeds.length?seeds:['42']).map(Number)){
    if(same){compare(old,seed,900,seen);console.log('PASS: same saves and pages as the earlier release, seed '+seed);}
    else console.log('PASS: '+await continueSaves(old,seed,900,seen)+' saves from older rules converted and continued, seed '+seed);
  }
  console.log('Covered: '+[...seen].sort().join(' '));
}
})().catch(e=>{console.error(e);process.exit(1)});
