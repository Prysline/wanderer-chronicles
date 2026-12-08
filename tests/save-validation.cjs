'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const fixtureDir=process.argv[2]||path.join(root,'baseline/v0.1/fixtures');
const read=n=>JSON.parse(fs.readFileSync(path.join(fixtureDir,n),'utf8'));
const initial=read('seed12345_initial.json'),mid=read('seed12345_midgame.json');
const copy=x=>JSON.parse(JSON.stringify(x));
let stored=JSON.stringify(initial),writes=0,alerts=0,allow=true,chooser;
const app={innerHTML:''};
const ctx=vm.createContext({document:{getElementById:()=>app,createElement:()=>({click(){chooser=this;}})},localStorage:{getItem:()=>stored,setItem:(k,v)=>{stored=v;writes++;},removeItem:()=>{stored=null;}},confirm:()=>allow,alert:()=>alerts++});
vm.runInContext(source,ctx);
const state=()=>JSON.parse(vm.runInContext('JSON.stringify(s)',ctx));
async function imported(x){ctx.importSave();chooser.files=[{text:async()=>JSON.stringify(x)}];await chooser.onchange();}
(async()=>{
  assert.deepEqual(state(),initial);assert.equal(ctx.valid(mid),true);
  const bad=[x=>x.gold=-1,x=>x.towns[0].stock[0]=-1,x=>x.npcs=[{}],x=>x.towns[0]=null,x=>x.r=-1,x=>x.npcs[0].loc=99,x=>x.quests[0].to=99,x=>x.quests.push(copy(x.quests[0])),x=>x.log=[null],x=>x.hp=x.maxhp+1,x=>delete x.battle,x=>x.battle={hp:0,max:12,atk:2,hunt:false}];
  for(const mutate of bad){const x=copy(initial);mutate(x);assert.equal(ctx.valid(x),false);const before=stored,w=writes,a=alerts;await imported(x);assert.equal(stored,before);assert.equal(writes,w);assert.equal(alerts,a+1);assert.deepEqual(state(),initial);}
  allow=false;await imported(mid);assert.deepEqual(state(),initial);assert.equal(writes,0);
  allow=true;await imported(mid);assert.deepEqual(state(),mid);assert.deepEqual(JSON.parse(stored),mid);assert.equal(writes,1);
  const injected=copy(mid);injected.npcs[0].n='<img src=x onerror=alert(1)>';injected.npcs[0].action='<script>bad</script>';await imported(injected);assert(!app.innerHTML.includes('<img src=x onerror=alert(1)>'));assert(app.innerHTML.includes('&lt;img'));assert(app.innerHTML.includes('&lt;script&gt;bad'));
  // Naturally produced battle and dead states must remain loadable.
  ctx.newGame('測試','42');ctx.startBattle(false);assert.equal(ctx.valid(state()),true);vm.runInContext('s.hp=1;enemyTurn()',ctx);assert.equal(ctx.valid(state()),true);
  console.log('PASS: 2 original fixtures, '+bad.length+' rejected imports without state/storage changes, cancel/accept, escaped NPC strings, battle/dead saves');
})().catch(e=>{console.error(e);process.exitCode=1});
