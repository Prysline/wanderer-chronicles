'use strict';
// D-stage policy experiment, not a new game rule. Uses real prices and actions.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const file=process.argv[2]||path.join(__dirname,'../index.html');
const source=fs.readFileSync(file,'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const seeds=[1,42,12345,20261208,4294967295];
function run(seed){
  const ctx=vm.createContext({document:{getElementById:()=>({innerHTML:''})},localStorage:{getItem:()=>null,setItem:()=>{}},confirm:()=>true});vm.runInContext(source,ctx);vm.runInContext('commit=()=>{}',ctx);ctx.newGame('商旅測試',String(seed));const s=vm.runInContext('s',ctx),player=s.player||s,c=vm.runInContext('CONFIG',ctx);
  const m={tradeBuy:0,tradeSell:0,foodBuy:0,inn:0,encounters:0,days:0};
  const act=(f,...args)=>ctx[f](...args);
  const sale=(i,g)=>typeof ctx.salePriceFor==='function'?ctx.salePriceFor(player,i,g):ctx.sellPrice(i,g);
  const buy=(g,n,kind)=>{for(let j=0;j<n;j++){const cost=ctx.price(player.loc,g);if(player.gold<cost||s.towns[player.loc].stock[g]===0)break;act('trade',g,true);m[kind]+=cost;}};
  // Quote through actual price functions; restore the hypothetical stocks before acting.
  function quote(from,to,g,maxQty,available){
    const a=s.towns[from],b=s.towns[to],startA=a.stock[g],startB=b.stock[g];let cost=0,rev=0,best=null;
    try{for(let q=1;q<=Math.min(maxQty,startA,(ctx.marketCap?ctx.marketCap(g):c.market.stockCap)-startB);q++){
      cost+=ctx.price(from,g);if(cost>available)break;a.stock[g]--;rev+=sale(to,g);b.stock[g]++;
      const profit=rev-cost-ctx.price(from,0);if(profit>0&&(!best||profit>best.profit))best={to,g,q,profit};
    }}finally{a.stock[g]=startA;b.stock[g]=startB;}return best;
  }
  function plans(from,available){return ctx.adj(from).flatMap(to=>[0,1].map(g=>quote(from,to,g,12,available))).filter(Boolean).sort((a,b)=>b.profit-a.profit||a.to-b.to||a.g-b.g);}
  function resolve(){for(let i=0;s.battle&&i<40;i++){if(player.hp<=14&&player.herb>0)act('heal');else act('flee');}assert(!s.battle);}
  function sellSurplus(g){let reserve=g===0?3:1,k=ctx.inventory(g);while(player[k]>reserve&&s.towns[player.loc].stock[g]<(ctx.marketCap?ctx.marketCap(g):c.market.stockCap)){const price=sale(player.loc,g);act('trade',g,false);m.tradeSell+=price;}}
  for(let i=0;i<1080&&s.day<91&&!s.dead;i++){
    const day=s.day,minute=s.worldMinute;resolve();if(s.dead)break;
    if(s.playerRoad){act('continueRoadTrip');if(s.battle){m.encounters++;resolve();}
      if(s.worldMinute>minute||s.dead){assert(ctx.valid(s),'Produced invalid roadside save');m.days=s.day-1;continue;}}
    // Buy enough food for a route, only carry surplus for resale. Avoid selling the last healing herb.
    buy(0,Math.max(0,3-player.food),'foodBuy');
    if(player.hp<=14&&player.gold>=c.survival.innCost){act('rest');m.inn+=c.survival.innCost;}
    else if(player.stamina!==undefined&&player.stamina<1800)act('freeRest');
    else{
      sellSurplus(0);sellSurplus(1);
      const plan=plans(player.loc,Math.max(0,player.gold-5))[0];
      if(plan){buy(plan.g,plan.q,'tradeBuy');act('travel',plan.to);}
      else{
        const candidates=ctx.adj(player.loc).map(to=>({to,profit:plans(to,Math.max(0,player.gold-5))[0]?.profit||0,food:ctx.price(to,0)})).sort((a,b)=>b.profit-a.profit||a.food-b.food||a.to-b.to);
        // If no profitable adjacent route is visible, look for one nearby or seek cheaper food.
        if(candidates[0].profit>0||candidates[0].food<ctx.price(player.loc,0))act('travel',candidates[0].to);else act('waitDay');
      }
    }
    if(s.battle){m.encounters++;resolve();}
    assert(s.dead||(minute===undefined?s.day===day+1:s.worldMinute>minute&&s.day>=day&&s.day<=day+1));assert(ctx.valid(s),'Produced invalid save');m.days=s.day-1;
  }
  assert(s.dead||s.day>=91,'Trade policy did not reach observation horizon');
  return {seed,days:s.day-1,dead:s.dead,gold:player.gold,food:player.food,herb:player.herb,...m};
}
const result=seeds.map(run);console.log(JSON.stringify(result,null,2));
