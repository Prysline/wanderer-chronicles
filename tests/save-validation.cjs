'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const old=JSON.parse(fs.readFileSync(path.join(root,'baseline/v0.1/fixtures/seed12345_initial.json'),'utf8')),copy=x=>JSON.parse(JSON.stringify(x));
const OLD='wanderer_sandbox_v1',PREVIOUS='wanderer_sandbox_v2',KEY='wanderer_sandbox_v4',original=JSON.stringify(old);
let writes=0,alerts=[],allow=true,chooser;const previous=JSON.stringify({v:2,day:1});const V3='wanderer_sandbox_v3',oldV3=JSON.stringify({v:3,worldMinute:480,day:1});const memory=new Map([[OLD,original],[PREVIOUS,previous],[V3,oldV3]]),app={innerHTML:''};
const ctx=vm.createContext({document:{getElementById:()=>app,createElement:()=>({click(){chooser=this;}})},localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>{memory.set(k,v);writes++;},removeItem:k=>memory.delete(k)},confirm:()=>allow,alert:m=>alerts.push(m)});
vm.runInContext(source,ctx);
const state=()=>JSON.parse(vm.runInContext('JSON.stringify(s)',ctx));
async function imported(x){ctx.importSave();chooser.files=[{text:async()=>JSON.stringify(x)}];await chooser.onchange();}
(async()=>{
  assert.equal(state(),null);assert.equal(memory.has(KEY),false);assert(!app.innerHTML.includes('轉換舊版存檔'));assert.equal(memory.get(PREVIOUS),previous);
  assert.equal(ctx.valid(old),false);await imported(old);assert.equal(state(),null);assert.equal(memory.has(KEY),false);assert.equal(memory.get(OLD),original);
  ctx.newGame('基準旅人','12345');const first=state();
  assert.equal(ctx.valid(first),true);assert.equal(first.v,4);assert.equal(first.worldMinute,480);const previousFull=copy(first);previousFull.v=2;delete previousFull.worldMinute;const beforeOldImport=memory.get(KEY);await imported({...first,v:3});assert.equal(memory.get(KEY),beforeOldImport);assert.equal(memory.get(V3),oldV3);assert(alerts.at(-1).includes('不支援 v:3'));await imported(previousFull);assert.equal(memory.get(KEY),beforeOldImport);assert.equal(memory.get(PREVIOUS),previous);assert(alerts.at(-1).includes('不支援 v:2'));assert.deepEqual([first.player.id,...first.npcs.map(n=>n.id)],Array.from({length:11},(_,i)=>i+1));assert.equal(first.nextCharacterId,12);
  const allocation=copy(first),priorR=allocation.r;const newCharacter=ctx.createCharacter(allocation,'同名旅人',0,0);assert.equal(newCharacter.id,12);assert.equal(allocation.nextCharacterId,13);assert.equal(allocation.r,priorR);const another=ctx.createCharacter(allocation,'同名旅人',0,0);assert.equal(another.id,13);assert.equal(allocation.nextCharacterId,14);
  ctx.trade(0,true);ctx.rest();const second=state();assert.equal(ctx.valid(second),true);
  const same=copy(second);same.npcs[1].name=same.npcs[0].name;assert(ctx.valid(same));assert.notEqual(same.npcs[0].id,same.npcs[1].id);
  const bad=[x=>delete x.worldMinute,x=>x.worldMinute=-1,x=>x.worldMinute=480.5,x=>x.day++,x=>x.v=2,x=>x.player.gold=-1,x=>x.towns[0].stock[0]=-1,x=>x.npcs=[{}],x=>x.towns[0]=null,x=>x.r=-1,x=>x.npcs[0].loc=99,x=>x.quests[0].to=99,x=>x.quests.push(copy(x.quests[0])),x=>x.log=[null],x=>x.player.hp=x.player.maxhp+1,x=>delete x.battle,x=>x.battle={hp:0,max:12,atk:2,hunt:false},x=>x.npcs[0].id=x.player.id,x=>x.npcs[0].id=x.npcs[1].id,x=>x.player.id=0,x=>x.nextCharacterId=11,x=>delete x.player,x=>x.npcs[0].name=null,x=>x.nextCharacterId=1.5,x=>x.npcs[0].food=-1,x=>x.npcs[0].food='1',x=>x.towns[0].workDay=x.day+1,x=>x.towns[0].workDay=0];
  for(const mutate of bad){const x=copy(second);mutate(x);assert.equal(ctx.valid(x),false);const before=memory.get(KEY),w=writes,a=alerts.length;await imported(x);assert.equal(memory.get(KEY),before);assert.equal(memory.get(OLD),original);assert.equal(writes,w);assert.equal(alerts.length,a+1);assert.deepEqual(state(),second);}
  const before=memory.get(KEY),w=writes;await imported(old);assert.equal(memory.get(KEY),before);assert.equal(writes,w);assert.deepEqual(state(),second);assert(alerts.at(-1).includes('不支援 v:1'));
  allow=false;await imported(first);assert.deepEqual(state(),second);assert.equal(writes,w);
  allow=true;await imported(first);assert.deepEqual(state(),first);assert.deepEqual(JSON.parse(memory.get(KEY)),first);
  await imported(second);assert.deepEqual(state(),second);assert.equal(memory.get(OLD),original);
  const injected=copy(second);injected.npcs[0].name='<img src=x onerror=alert(1)>';injected.npcs[0].action='<script>bad</script>';await imported(injected);assert(!app.innerHTML.includes('<img src=x onerror=alert(1)>'));assert(app.innerHTML.includes('&lt;img'));assert(app.innerHTML.includes('&lt;script&gt;bad'));
  ctx.newGame('測試','42');const ids=()=>[state().player.id,...state().npcs.filter(n=>!Object.hasOwn(n,'visitorUntil')).map(n=>n.id)];const originalIds=ids();ctx.travel(1);assert.deepEqual(ids(),originalIds);if(!state().battle)ctx.startBattle(false);assert.equal(ctx.valid(state()),true);vm.runInContext('s.player.hp=1;enemyTurn()',ctx);assert.equal(ctx.valid(state()),true);
  ctx.resetGame();assert.equal(memory.get(V3),oldV3);assert.equal(memory.get(OLD),original);assert.equal(memory.get(PREVIOUS),previous);assert.equal(memory.has(KEY),false);
  console.log('PASS: v4 fresh start, old v1/v2/v3 rejected without deletion, unique stable IDs, '+bad.length+' malformed v4 imports rejected, v4 roundtrip, escaped strings, battle/dead saves');
})().catch(e=>{console.error(e);process.exitCode=1});
