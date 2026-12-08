'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const fixtureDir=process.argv[2]||path.join(root,'baseline/v0.1/fixtures');
const read=n=>JSON.parse(fs.readFileSync(path.join(fixtureDir,n),'utf8'));
const initial=read('seed12345_initial.json'),mid=read('seed12345_midgame.json'),copy=x=>JSON.parse(JSON.stringify(x));
const OLD='wanderer_sandbox_v1',KEY='wanderer_sandbox_v2';
const original=JSON.stringify(initial);let writes=0,alerts=0,allow=true,chooser;
const memory=new Map([[OLD,original]]),app={innerHTML:''};
const ctx=vm.createContext({document:{getElementById:()=>app,createElement:()=>({click(){chooser=this;}})},localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>{memory.set(k,v);writes++;},removeItem:k=>memory.delete(k)},confirm:()=>allow,alert:()=>alerts++});
vm.runInContext(source,ctx);
const state=()=>JSON.parse(vm.runInContext('JSON.stringify(s)',ctx)),project=x=>copy(ctx.projectV1(x)),migrate=x=>copy(ctx.migrateV1(x));
async function imported(x){ctx.importSave();chooser.files=[{text:async()=>JSON.stringify(x)}];await chooser.onchange();}
(async()=>{
  assert.equal(state(),null);assert.equal(memory.has(KEY),false);assert(app.innerHTML.includes('轉換舊版存檔'));
  allow=false;ctx.convertLegacySave();assert.equal(state(),null);assert.equal(writes,0);
  allow=true;ctx.convertLegacySave();const first=migrate(initial),second=migrate(mid);
  assert.deepEqual(state(),first);assert.equal(memory.get(OLD),original);assert.equal(writes,1);
  assert.deepEqual(project(first),initial);assert.deepEqual(project(second),mid);
  assert.deepEqual([first.player.id,...first.npcs.map(n=>n.id)],Array.from({length:11},(_,i)=>i+1));assert.equal(first.nextCharacterId,12);
  assert.deepEqual(migrate(initial),first);assert.equal(JSON.stringify(initial),original);
  const allocation=copy(first),priorR=allocation.r;const newCharacter=ctx.createCharacter(allocation,'同名旅人',0,0);assert.equal(newCharacter.id,12);assert.equal(allocation.nextCharacterId,13);assert.equal(allocation.r,priorR);const another=ctx.createCharacter(allocation,'同名旅人',0,0);assert.equal(another.id,13);assert.equal(allocation.nextCharacterId,14);
  const same=copy(mid);same.npcs[1].n=same.npcs[0].n;const converted=migrate(same);assert.equal(converted.npcs[0].name,converted.npcs[1].name);assert.notEqual(converted.npcs[0].id,converted.npcs[1].id);
  const bad=[x=>x.gold=-1,x=>x.towns[0].stock[0]=-1,x=>x.npcs=[{}],x=>x.towns[0]=null,x=>x.r=-1,x=>x.npcs[0].loc=99,x=>x.quests[0].to=99,x=>x.quests.push(copy(x.quests[0])),x=>x.log=[null],x=>x.hp=x.maxhp+1,x=>delete x.battle,x=>x.battle={hp:0,max:12,atk:2,hunt:false}];
  const badV2=[x=>x.player.gold=-1,x=>x.npcs[0].id=x.player.id,x=>x.npcs[0].id=x.npcs[1].id,x=>x.player.id=0,x=>x.nextCharacterId=11,x=>delete x.player,x=>x.npcs[0].name=null,x=>x.nextCharacterId=1.5];
  for(const [base,mutations,validator] of [[initial,bad,ctx.validV1],[first,badV2,ctx.valid]]){
    for(const mutate of mutations){const x=copy(base);mutate(x);assert.equal(validator(x),false);const before=memory.get(KEY),w=writes,a=alerts;await imported(x);assert.equal(memory.get(KEY),before);assert.equal(memory.get(OLD),original);assert.equal(writes,w);assert.equal(alerts,a+1);assert.deepEqual(state(),first);}
  }
  allow=false;await imported(mid);assert.deepEqual(state(),first);assert.equal(writes,1);
  allow=true;await imported(mid);assert.deepEqual(state(),second);assert.deepEqual(JSON.parse(memory.get(KEY)),second);assert.equal(memory.get(OLD),original);
  await imported(first);assert.deepEqual(state(),first);
  const injected=copy(second);injected.npcs[0].name='<img src=x onerror=alert(1)>';injected.npcs[0].action='<script>bad</script>';await imported(injected);assert(!app.innerHTML.includes('<img src=x onerror=alert(1)>'));assert(app.innerHTML.includes('&lt;img'));assert(app.innerHTML.includes('&lt;script&gt;bad'));
  ctx.newGame('測試','42');const ids=()=>[state().player.id,...state().npcs.map(n=>n.id)];const originalIds=ids();ctx.travel(1);assert.deepEqual(ids(),originalIds);if(!state().battle)ctx.startBattle(false);assert.equal(ctx.valid(state()),true);vm.runInContext('s.player.hp=1;enemyTurn()',ctx);assert.equal(ctx.valid(state()),true);
  ctx.resetGame();assert.equal(memory.get(OLD),original);assert.equal(memory.has(KEY),false);
  console.log('PASS: v1 local migration cancel/confirm and original bytes preserved, 2 fixtures, unique stable IDs, '+(bad.length+badV2.length)+' rejected imports, v2 roundtrip, escaped strings, battle/dead saves');
})().catch(e=>{console.error(e);process.exitCode=1});
