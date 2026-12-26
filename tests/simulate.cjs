'use strict';
// Deterministic, headless observation of the actual game's functions. No external dependencies.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const seeds=[1,42,12345,20261208,4294967295];
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const source=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const copy=x=>JSON.parse(JSON.stringify(x));
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sum=xs=>xs.reduce((a,b)=>a+b,0);
function engine(seed,initial){
  const app={innerHTML:''};
  const ctx=vm.createContext({document:{getElementById:()=>app},localStorage:{getItem:()=>initial?JSON.stringify(initial):null,setItem:()=>{},removeItem:()=>{}},confirm:()=>true});
  vm.runInContext(source,ctx);
  // Only presentation/persistence is suppressed in this isolated VM; game actions are unchanged.
  vm.runInContext('commit=()=>{}',ctx);
  if(!initial)ctx.newGame('模擬旅人',String(seed));
  return {ctx,s:vm.runInContext('s',ctx),config:vm.runInContext('CONFIG',ctx),data:vm.runInContext('DATA',ctx)};
}
function nextHop(ctx,from,to){
  const queue=[[from,null]],seen=new Set([from]);
  for(const [loc,first] of queue){if(loc===to)return first;for(const j of ctx.adj(loc))if(!seen.has(j)){seen.add(j);queue.push([j,first??j]);}}
  throw Error('No route');
}
function run(seed,mode,days,checkpoints){
  const {ctx,s,config:c,data}=engine(seed);
  const start=s.day, initialPlayer=copy({hp:s.player.hp,food:s.player.food,herb:s.player.herb,gold:s.player.gold,rep:s.player.rep,loc:s.player.loc});
  const counts={actions:{},npcActions:{},quests:{generated:s.qid,completed:0,cancelled:0,expired:0,accepted:0},cost:{foodBought:0,questGoodsBought:0,tradeBought:0,tradeSold:0,inn:0,foodConsumed:0,herbsUsed:0,questReward:0,combatLoot:0},encounters:0,damage:0,battleDamage:0};
  const markets=data.towns.map(()=>data.goods.map(()=>({stockMin:Infinity,stockMax:0,buyMin:Infinity,buyMax:0,emptyDays:0,fullDays:0,netRise:0,netFall:0})));
  const snapshots=[]; let cargo=null;
  function invariant(){
    for(const n of [s.player.gold,s.player.food,s.player.herb,s.player.hp,s.player.maxhp,s.day,s.player.rep,s.r,s.player.xp,s.player.level,...s.npcs.map(n=>n.gold)])assert(Number.isFinite(n),`Nonfinite at ${seed}/${mode}/${s.day}`);
    assert(s.player.gold>=0&&s.player.food>=0&&s.player.herb>=0&&s.player.hp>=0&&s.player.hp<=s.player.maxhp);
    for(const t of s.towns){assert(t.stock.every((n,g)=>Number.isInteger(n)&&n>=0&&n<=ctx.marketCap(g)));assert(Number.isInteger(t.danger)&&t.danger>=0&&t.danger<=c.world.dangerMax);}
    for(const n of s.npcs)assert(n.gold>=0&&Number.isInteger(n.loc)&&n.loc>=0&&n.loc<data.towns.length&&n.cargo.every(x=>Number.isInteger(x)&&x>=0));
    assert(ctx.valid(s),`Invalid state at ${seed}/${mode}/${s.day}`);
    assert.equal(new Set(s.quests.map(q=>q.id)).size,s.quests.length);assert(s.quests.filter(q=>q.status==='active').length<=c.quest.activeMax);
  }
  function action(fn,args=[],purpose){
    const before={day:s.day,minute:s.worldMinute,gold:s.player.gold,food:s.player.food,herb:s.player.herb,hp:s.player.hp,battle:!!s.battle,qid:s.qid};
    const previous=s.quests.filter(q=>q.status==='open'||q.status==='active').map(q=>({id:q.id,status:q.status}));
    ctx[fn](...args);counts.actions[fn]=(counts.actions[fn]||0)+1;invariant();
    counts.quests.generated+=s.qid-before.qid;
    for(const q of previous){const now=s.quests.find(x=>x.id===q.id);if(!now)throw Error('Untracked quest removal');if(now.status==='done')counts.quests.completed++;else if(now.status==='expired'){
      // Core checks disappearance before deadline; both transitions use status expired.
      if(now.type==='hunt'&&!now.done&&s.towns[now.from].danger===0)counts.quests.cancelled++;else counts.quests.expired++;
    }else if(q.status==='open'&&now.status==='active')counts.quests.accepted++;}
    if(!before.battle&&s.battle)counts.encounters++;
    const damage=Math.max(0,before.hp-s.player.hp);counts.damage+=damage;if(before.battle)counts.battleDamage+=damage;
    if(s.worldMinute>before.minute&&mode!=='world')counts.cost.foodConsumed+=Math.max(0,before.food-s.player.food);
    if(fn==='trade'){const delta=s.player.gold-before.gold;if(delta<0)counts.cost[purpose==='food'?'foodBought':purpose==='quest'?'questGoodsBought':'tradeBought']-=delta;else counts.cost.tradeSold+=delta;}
    if(fn==='rest')counts.cost.inn+=before.gold-s.player.gold;
    if(fn==='heal')counts.cost.herbsUsed+=before.herb-s.player.herb;
    if(fn==='complete')counts.cost.questReward+=s.player.gold-before.gold;
    if(fn==='attack')counts.cost.combatLoot+=s.player.gold-before.gold;
  }
  function sample(previous){
    for(let i=0;i<s.towns.length;i++)for(let g=0;g<data.goods.length;g++){
      const x=s.towns[i].stock[g],p=ctx.price(i,g),m=markets[i][g];m.stockMin=Math.min(m.stockMin,x);m.stockMax=Math.max(m.stockMax,x);m.buyMin=Math.min(m.buyMin,p);m.buyMax=Math.max(m.buyMax,p);
      if(previous){m.emptyDays+=Number(x===0);m.fullDays+=Number(x===ctx.marketCap(g));const d=x-previous[i][g];m.netRise+=Math.max(d,0);m.netFall+=Math.max(-d,0);}
    }
    if(previous)for(const n of s.npcs)counts.npcActions[n.role+':'+n.action.id]=(counts.npcActions[n.role+':'+n.action.id]||0)+1;
  }
  function snapshot(elapsed){
    return {elapsed,day:s.day,hash:hash(s),player:{gold:s.player.gold,hp:s.player.hp,food:s.player.food,herb:s.player.herb,level:s.player.level,rep:s.player.rep,dead:s.dead,loc:s.player.loc},towns:s.towns.map((t,i)=>({name:data.towns[i].n,danger:t.danger,stock:[...t.stock],buy:data.goods.map((_,g)=>ctx.price(i,g)),sell:data.goods.map((_,g)=>ctx.sellPrice(i,g)),observed:copy(markets[i])})),npcs:s.npcs.map(n=>({id:n.id,name:n.name,role:n.role,loc:n.loc,gold:n.gold,action:n.action,wins:n.wins,cargo:[...n.cargo],personalFood:n.food??0,visitorUntil:n.visitorUntil??null})),npcGold:sum(s.npcs.map(n=>n.gold)),residentGold:sum(s.npcs.filter(n=>!Object.hasOwn(n,'visitorUntil')).map(n=>n.gold)),visitorCount:s.npcs.filter(n=>Object.hasOwn(n,'visitorUntil')).length,questStatus:Object.fromEntries(['open','active','done','expired'].map(k=>[k,s.quests.filter(q=>q.status===k).length])),counts:copy(counts)};
  }
  function buy(g,qty,purpose,reserve=0){for(let i=0;i<qty;i++){if(s.player.gold<ctx.price(s.player.loc,g)+reserve||s.towns[s.player.loc].stock[g]===0)break;action('trade',[g,true],purpose);}}
  function move(to){const j=nextHop(ctx,s.player.loc,to);if(j===null)action('waitDay');else action('travel',[j]);}
  function resolveCombat(){for(let i=0;s.battle&&i<40;i++){
    if(mode==='mixed'&&s.player.hp<=14&&s.player.herb>0&&s.player.hp<s.player.maxhp)action('heal');
    else if(mode==='mixed'&&s.player.hp>=15&&s.battle.hp<=s.player.hp)action('attack');else action('flee');
  }assert(!s.battle,'Combat decision cap reached');}
  function playerDay(){
    if(s.dead)return;resolveCombat();if(s.dead)return;
    if(s.playerRoad){const at=s.worldMinute;action('continueRoadTrip');if(s.worldMinute>at||s.dead||s.battle||s.playerRoad)return;}
    // All strategies purchase food, rest when weak, and use actual travel/combat rules.
    buy(0,Math.max(0,4-s.player.food),'food');
    if(s.player.hp<=14&&s.player.gold>=c.survival.innCost){action('rest');return;}
    if(s.player.stamina<1800){action('freeRest');return;}
    // Sell cargo at its destination before doing a new job. Sale price may have changed in transit.
    if(cargo){cargo.qty=Math.min(cargo.qty,s.player.herb);if(cargo.qty===0)cargo=null;else if(s.player.loc!==cargo.to){move(cargo.to);return;}else{
      while(cargo.qty>0&&s.towns[s.player.loc].stock[1]<c.market.stockCap){action('trade',[1,false],'trade');cargo.qty--;}
      if(cargo.qty>0){action('waitDay');return;}cargo=null;
    }}
    if(mode!=='trade'){
      let q=s.quests.find(q=>q.type==='delivery'&&q.status==='active');
      if(!q){const candidate=s.quests.find(q=>q.from===s.player.loc&&q.type==='delivery'&&q.status==='open');if(candidate){const reserve=candidate.g===0?2:0,need=Math.max(0,candidate.qty+reserve-s.player[ctx.inventory(candidate.g)]);if(s.towns[s.player.loc].stock[candidate.g]>=need&&s.player.gold>=need*ctx.price(s.player.loc,candidate.g)){action('accept',[candidate.id]);q=candidate;}}}
      if(q){const reserve=q.g===0&&s.player.loc!==q.to?2:0,k=ctx.inventory(q.g);buy(q.g,Math.max(0,q.qty+reserve-s.player[k]),'quest');if(s.player.loc===q.to&&s.player[k]>=q.qty)action('complete',[q.id]);else if(s.player.loc!==q.to){move(q.to);return;}else{action('waitDay');return;}}
    }
    if(mode!=='quest'){
      // One adjacent herb route at a time, at most 3 units; keep 5G in reserve.
      const options=ctx.adj(s.player.loc).map(to=>({to,margin:ctx.salePriceFor(s.player,to,1)-ctx.price(s.player.loc,1),qty:Math.min(3,s.towns[s.player.loc].stock[1],c.market.stockCap-s.towns[to].stock[1],Math.max(0,Math.floor((s.player.gold-5)/ctx.price(s.player.loc,1))))})).filter(o=>o.margin>0&&o.qty>0).sort((a,b)=>b.margin-a.margin||a.to-b.to);
      if(options.length){const o=options[0],before=s.player.herb;buy(1,o.qty,'trade',5);if(s.player.herb>before){cargo={to:o.to,qty:s.player.herb-before};move(o.to);return;}}
    }
    // Deterministic search for another opportunity; no random policy calls consume game RNG.
    const neighbors=ctx.adj(s.player.loc);move(neighbors[(s.day-start)%neighbors.length]);
  }
  invariant();sample(null);snapshots.push(snapshot(0));
  for(let i=1;s.day-start<days&&i<=days*12;i++){
    const previous=s.towns.map(t=>[...t.stock]),before=s.day,beforeMinute=s.worldMinute;
    if(mode==='world')action('advanceWorldDay');else {playerDay();resolveCombat();}
    if(s.day>before)sample(previous);
    if(mode==='world')assert.deepEqual(copy({hp:s.player.hp,food:s.player.food,herb:s.player.herb,gold:s.player.gold,rep:s.player.rep,loc:s.player.loc}),initialPlayer);
    if(!s.dead)assert(s.worldMinute>beforeMinute&&s.day>=before&&s.day<=before+1,'Policy did not advance valid elapsed time');
    if(s.day>before&&checkpoints.includes(s.day-start)||s.dead||s.day-start>=days)snapshots.push(snapshot(s.day-start));
    if(s.dead)break;
  }
  assert(s.dead||s.day-start>=days,'Policy failed to reach observation horizon');
  return {seed,mode,requestedDays:days,elapsed:s.day-start,termination:s.dead?'playerDeath':'horizon',snapshots};
}
function verify(){
  for(const mode of ['world','trade','quest','mixed'])assert.deepEqual(copy(run(12345,mode,30,[30])),copy(run(12345,mode,30,[30])));
  const a=engine(42);for(let i=0;i<30;i++)a.ctx.advanceWorldDay();const b=engine(42,copy(a.s));assert.deepEqual(copy(a.s),copy(b.s));for(let i=0;i<60;i++){a.ctx.advanceWorldDay();b.ctx.advanceWorldDay();}assert.deepEqual(copy(a.s),copy(b.s));
  // Headless world uses exactly the same update order and RNG as a fed player.
  const w=engine(42),p=engine(42);p.s.player.food=1000;for(let i=0;i<30;i++){w.ctx.advanceWorldDay();p.ctx.tick();}for(const k of ['day','r','towns','npcs','nextCharacterId','quests','qid'])assert.deepEqual(copy(w.s[k]),copy(p.s[k]));
}
verify();
if(process.argv[2]==='--verify-only'){console.log('PASS: simulation adapter repeat, JSON resume and fed tick/world equivalence');process.exit(0);}
// Optional second argument shortens the world horizon; the default stays five years.
const worldDays=Number(process.argv[3]??1825);assert([90,365,1825].includes(worldDays),'World horizon must be 90, 365 or 1825 days');
const runs=[];for(const seed of seeds){runs.push(run(seed,'world',worldDays,[30,90,365,1825].filter(d=>d<=worldDays)));for(const mode of ['trade','quest','mixed'])runs.push(run(seed,mode,90,[30,90]));}
const report={sourceSHA256:crypto.createHash('sha256').update(html).digest('hex'),seeds,verification:'repeat each mode; JSON world resume 30+60; fed tick/world equivalence',notes:'World: fresh inert player, no active quests. Policies: simple illustrative fixed choices, not optimal. Daily end-of-day net stock rises/falls are not gross production/consumption. NPC action counts sample end-of-day labels, not unique events. Cancelled/expired classified by core disappearance-before-deadline rule. Initial generated includes starting quests.',runs};
const out=process.argv[2];if(out)fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');else console.log(JSON.stringify(report,null,2));
console.error('Simulation complete: '+runs.length+' scenarios; deterministic checks passed.');
