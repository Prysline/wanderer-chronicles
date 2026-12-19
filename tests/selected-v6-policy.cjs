'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),source=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function selectedPolicy(seed,mode,days){
  render=()=>{};commit=()=>{};newGame('商旅策略驗收',String(seed));
  const p=s.player,start=s.worldMinute,end=start+days*1440;let route=null,checked=0,stalled=0;
  const counts={},money={bought:0,sold:0,food:0,work:0,delivery:0},bump=k=>counts[k]=(counts[k]||0)+1;
  function check(){if(!validRelease(s))throw Error('invalid '+seed+'/'+mode+'/'+s.day);checked++;}
  function act(kind,duration,to=null){
    const before=s.worldMinute,gold=p.gold;
    if(!startLifeActivity(kind,duration,{mode:'time'},to,'steady','avoid'))return false;
    playLifeActivity();bump(kind);if(kind==='work')money.work+=Math.max(0,p.gold-gold);check();
    return s.worldMinute>before||s.dead||!!s.battle||!!s.playerActivity||!!s.gatherDecision;
  }
  function tradeOne(g,buy){
    const k=inventory(g),qty=p[k],gold=p.gold;trade(g,buy);check();
    if(p[k]===qty)return false;
    if(buy)money[g===0?'food':'bought']+=gold-p.gold;else money.sold+=p.gold-gold;
    bump(buy?'buy':'sell');return true;
  }
  function nextHop(to){
    const queue=[[p.loc,null]],seen=new Set([p.loc]);
    while(queue.length){const [i,first]=queue.shift();if(i===to)return first;
      for(const j of adj(i))if(!seen.has(j)){seen.add(j);queue.push([j,first??j]);}}
    return null;
  }
  function move(to){const j=nextHop(to);return j!==null&&act('travel',480,j);}
  function step(){
    if(s.battle){if(p.hp<14&&p.herb>0)heal();else flee();bump('combat');check();return;}
    if(s.gatherDecision){resolveGatherDecision('stop');check();return;}
    if(s.playerActivity){if(s.playerActivity.state==='paused')s.playerActivity.state='running';playLifeActivity();check();return;}
    if(s.playerRoad){if(startRoadContinuation()&&s.playerActivity)playLifeActivity();check();return;}
    if(playerOutsideTown())throw Error('unexpected local place');
    for(let j=0;j<4&&p.food<4;j++)if(!tradeOne(0,true))break;
    if(p.hp<18&&p.herb>0){heal();check();}
    if(p.stamina<1800||p.hp<14&&p.satiety>2400){if(act('rest',240))return;}
    // A delivery is the commissioner's cargo, not personal food or trade stock.
    let q=s.quests.find(q=>playerTownQuest(q)&&transportQuest(q));
    if(q){
      if(q.returning||q.to===p.loc){const gold=p.gold;complete(q.id);check();money.delivery+=p.gold-gold;bump(q.returning?'return':'deliver');}
      else if(move(q.to))return;
    }
    if(route){
      route.qty=Math.min(route.qty,p.herb);
      if(route.qty&&route.to!==p.loc&&move(route.to))return;
      if(route.to===p.loc){while(route.qty&&tradeOne(1,false))route.qty--;}
      if(!route.qty)route=null;
    }
    if(p.food<3||p.gold<10){
      if(act('work',240))return;
      for(const o of knownGatherTargets(s,p,'food')){
        const before=s.worldMinute;if(startLifeActivity('food',240,{mode:'time'},null,'steady','avoid',o.id)){playLifeActivity();check();if(s.worldMinute>before||s.gatherDecision)return;}
      }
    }
    if(mode!=='trade'&&!s.quests.some(playerTownQuest)){
      for(const offer of s.quests.filter(q=>q.status==='open'&&q.from===p.loc&&q.until>=s.day&&transportQuest(q))){
        const before=p.gold;accept(offer.id);check();if(offer.status==='active'){if(p.gold!==before)throw Error('carrier paid for goods');bump('accept');if(move(offer.to))return;break;}
      }
    }
    if(mode!=='quest'&&!route){
      // Diagnostic price-aware strategy, not a claim of player/NPC omniscience.
      const opts=adj(p.loc).map(to=>({to,margin:salePriceFor(p,to,1)-price(p.loc,1),qty:Math.min(3,s.towns[p.loc].stock[1],reservedMarketCapacity(s,to,1,marketCap(1,to))-s.towns[to].stock[1],Math.floor(Math.max(0,p.gold-5)/price(p.loc,1)))})).filter(o=>o.margin>0&&o.qty>0).sort((a,b)=>b.margin-a.margin||a.to-b.to);
      if(opts.length){const o=opts[0],before=p.herb;for(let k=0;k<o.qty;k++)if(!tradeOne(1,true))break;if(p.herb>before){route={to:o.to,qty:p.herb-before};if(move(o.to))return;}}
    }
    if(p.food<4||p.gold<15){if(act('work',240))return;}
    const near=adj(p.loc);if(move(near[(s.day+seed)%near.length]))return;
    act('wait',60);
  }
  check();
  for(let i=0;s.worldMinute<end&&!s.dead&&i<days*80;i++){
    const before=s.worldMinute;step();check();stalled=s.worldMinute===before?stalled+1:0;
    if(stalled>12)throw Error('policy stalled '+seed+'/'+mode+'/'+s.day);
  }
  if(!s.dead&&s.worldMinute<end)throw Error('horizon');
  return {seed,mode,days,elapsed:s.worldMinute-start,dead:s.dead,hp:p.hp,food:p.food,gold:p.gold,checked,counts,money,final:JSON.stringify(s)};
}
function run(seed,mode,days){
 return new Function('document','localStorage','confirm','alert','seed','mode','days',source+'\n'+selectedPolicy.toString()+'\nreturn selectedPolicy(seed,mode,days);')({getElementById:()=>({innerHTML:''})},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},()=>true,()=>{},seed,mode,days);
}
const seeds=[1,42,12345,20261208,4294967295],modes=['trade','quest','mixed'],runs=[];
for(const mode of modes)assert.deepEqual(run(42,mode,30),run(42,mode,30));
for(const seed of seeds)for(const mode of modes){const {final,...result}=run(seed,mode,90);runs.push({...result,sha256:crypto.createHash('sha256').update(final).digest('hex')});console.log('PASS selected v6 policy',seed,mode,result.elapsed,result.dead,result.money);}
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify({model:'bandit-v22',sourceSHA256:crypto.createHash('sha256').update(html).digest('hex'),seeds,modes,notes:'Illustrative policies with diagnostic price knowledge; actual actions and elapsed time, death is an observation.',runs},null,2)+'\n');
