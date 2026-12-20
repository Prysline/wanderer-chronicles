'use strict';
// Reuse the original test suite and snapshots without changing either. Only project the candidate state to v:1.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'baseline/v0.1');
const original=fs.readFileSync(path.join(dir,'tests/baseline.cjs'),'utf8');
const start=original.indexOf('function engine('),end=original.indexOf('const fresh=',start);
assert(start>=0&&end>start);
const bridge=`function engine(initial=null){
  const mem=new Map(),app={innerHTML:''};
  const ctx=vm.createContext({document:{getElementById:()=>app},localStorage:{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)},confirm:()=>true});
  vm.runInContext(source,ctx);
  // Five people were renamed later; show the original names for this comparison.
  vm.runInContext("for(const [name,id] of Object.entries(SAVED_TEXT.people))TEXT_LANGUAGES['zh-Hant']['person.'+id]=name",ctx);
  // Two journal sentences gained the commission's name and health was called stamina; show the original wording.
  vm.runInContext("Object.assign(TEXT_LANGUAGES['zh-Hant'],{'journal.quest-cancelled':'當地匪患已由其他冒險者清除，討伐委託取消。','journal.quest-expired':'委託逾期，聲望 −{rep}。','journal.quest-done':'完成委託，+{reward} G，聲望 +{rep}。','journal.herb-healed':'使用藥草，恢復體力。','battle.herb-healed':'使用藥草，恢復體力。','battle.hurt':'匪徒反擊，體力 −{damage}。'})",ctx);
  // Test-only isolate original gameplay; visitors, life and ability rules intentionally change outcomes.
  vm.runInContext('CONFIG.minuteLife.enabled=false;CONFIG.start.food=4;CONFIG.survival.herbRecovery=12;if(CONFIG.visitor)CONFIG.visitor.maxActive=0;if(CONFIG.life)CONFIG.life.enabled=false;if(CONFIG.ability)CONFIG.ability.enabled=false;if(CONFIG.equipment)CONFIG.equipment.enabled=false;if(CONFIG.personTrade)CONFIG.personTrade.enabled=false;if(CONFIG.personQuest)CONFIG.personQuest.enabled=false;if(CONFIG.quest)CONFIG.quest.longDistance=false;if(CONFIG.journal)CONFIG.journal.categorized=false',ctx);
  vm.runInContext("function projectV1(x){   const p=x.player;   return {v:1,r:x.r,seed:x.seed,day:x.day,loc:p.loc,hp:p.hp,maxhp:p.maxhp,gold:p.gold,food:p.food,herb:p.herb,xp:p.xp,level:p.level,rep:p.rep,name:p.name,towns:x.towns,npcs:x.npcs.map(n=>({n:personText(n),role:roleText(n),loc:n.loc,gold:n.gold,bold:n.bold,cargo:n.cargo,wins:n.wins,action:n.action.id==='work'?'城鎮工作並補給':actionText(n.action)})),quests:x.quests,qid:x.qid,log:x.log.map(e=>({day:e.day,t:messageText(e)})),battle:x.battle,dead:x.dead}; }",ctx);
  vm.runInContext("function fixtureV5(x){const {v,name,loc,gold,hp,maxhp,food,herb,xp,level,rep,npcs,...world}=JSON.parse(JSON.stringify(x));return initializePlaceState(attachWorldClock(convertSaveText({...world,v:5,worldMinute:minuteAt(world.day,8),player:{id:1,name,loc,gold,hp,maxhp,food,herb,xp,level,rep,...initialPlayerLife(loc)},npcs:npcs.map(({n,...other},i)=>({...other,id:i+2,name:n})),nextCharacterId:npcs.length+2})));}",ctx);
  if(initial){ctx.fixture=initial;vm.runInContext('s=fixtureV5(fixture);save();render()',ctx);}
  const translate=code=>code.replace(/\\bs\\.(loc|hp|maxhp|gold|food|herb|xp|level|rep|name)\\b/g,'s.player.$1').replace(/\\bs\\[(?=inventory\\()/g,'s.player[').replace(/JSON\\.stringify\\(s\\)/g,'JSON.stringify(projectV1(s))').replace(/\\bvalid\\(x\\)/g,'valid(fixtureV5(x))');
  return {run:code=>vm.runInContext(translate(code),ctx),state:()=>JSON.parse(vm.runInContext('JSON.stringify(projectV1(s))',ctx)),mem,app};
}
`;
let harness=original.slice(0,start)+bridge+original.slice(end);
harness=harness.replace("path.join(dir,'candidate-results.json')","path.join(dir,'../../acceptance-results/candidate-results.json')");
assert(harness.includes("../../acceptance-results/candidate-results.json"));
fs.mkdirSync(path.join(root,'acceptance-results'),{recursive:true});
// Force candidate mode; never allow the original script to regenerate the baseline.
const candidate=path.resolve(process.argv[2]||path.join(root,'index.html'));
const scopedProcess={argv:[process.argv[0],process.argv[1],candidate],version:process.version,exitCode:0};
vm.runInNewContext(harness,{require,__dirname:path.join(dir,'tests'),process:scopedProcess,console},{filename:'v5-baseline-adapter'});
assert.equal(scopedProcess.exitCode,1,'Expected only the recorded D difference');
const a=JSON.parse(fs.readFileSync(path.join(dir,'baseline.json'),'utf8'));
const b=JSON.parse(fs.readFileSync(path.join(root,'acceptance-results/candidate-results.json'),'utf8'));
const row=a.results.find(x=>x.name==='存檔驗證接受非法負庫存、負金額與缺欄位 NPC');
assert.deepEqual(row.detail,[true,true,true]);row.detail=[false,false,false];
assert.deepEqual(b.results,a.results);assert.deepEqual(b.traces,a.traces);
assert.equal(b.results.filter(x=>x.status==='PASS').length,15);
console.log('PASS: visitors, life and ability rules disabled for legacy isolation; v5 projection preserves 15 original tests and all traces, only D difference');
