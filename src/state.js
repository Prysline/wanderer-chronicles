// 動態狀態與既有存檔欄位。
let s=null,storageError=false;const app=document.getElementById('app');
function esc(x){return String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}function rng(){s.r=(Math.imul(s.r,1664525)+1013904223)>>>0;return s.r/4294967296}function rand(a,b){return a+Math.floor(rng()*(b-a+1))}function clamp(v,a,b){return Math.max(a,Math.min(b,v))}function adj(i){return roads.filter(r=>r.includes(i)).map(r=>r[0]===i?r[1]:r[0])}function save(){try{localStorage.setItem(KEY,JSON.stringify(s));storageError=false}catch(e){storageError=true}}function commit(){if(s)reconcileLifeProgress();save();render()}
// One character-ID namespace per world; allocation never consumes game RNG.
function createCharacter(world,name,loc,gold,extra={}){
  const id=world.nextCharacterId;
  if(!Number.isSafeInteger(id)||id<1||id>=Number.MAX_SAFE_INTEGER)throw Error('角色 ID 已用盡');
  world.nextCharacterId++;
  return {...extra,id,name,loc,gold};
}
function newGame(name,seed){let v=Number(seed);s=attachWorldClock({v:3,r:Number.isFinite(v)&&seed!==''?v>>>0:(Date.now()>>>0),seed:0,worldMinute:minuteAt(CONFIG.start.day,8),player:null,towns:[],npcs:[],nextCharacterId:1,quests:[],qid:0,log:[],battle:null,dead:false});s.player=createCharacter(s,name.trim()||'無名旅人',CONFIG.start.loc,CONFIG.start.gold,{hp:CONFIG.start.hp,maxhp:CONFIG.start.hp,food:CONFIG.start.food,herb:CONFIG.start.herb,xp:CONFIG.start.xp,level:CONFIG.start.level,rep:CONFIG.start.rep,...initialPlayerLife(CONFIG.start.loc)});s.seed=s.r;s.towns=towns.map(()=>({stock:[rand(...CONFIG.market.foodStock),rand(...CONFIG.market.herbStock)],danger:rand(...CONFIG.world.initialDanger)}));s.npcs=names.map((n,i)=>createCharacter(s,n,rand(0,towns.length-1),rand(...CONFIG.npc.initialGold),{role:roles[i%roles.length],bold:rand(...CONFIG.npc.initialBold),cargo:[0,0],wins:0,action:'準備出發'}));for(let i=0;i<towns.length;i++)makeQuests(i);if(CONFIG.equipment.enabled)Equipment.initialize(s);log('你帶著少量旅費抵達青石鎮。往後的人生由你決定。');commit()}
function price(i,g,stock=s.towns[i].stock[g]){let base=g===0?towns[i].food:towns[i].herb;return clamp(base+Math.floor((CONFIG.market.stockTarget-stock)/CONFIG.market.priceStockStep),CONFIG.market.buyMin,CONFIG.market.buyMax)}function sellPrice(i,g){return Math.max(CONFIG.market.sellMin,price(i,g)-CONFIG.market.spread)}function inventory(g){return g===0?'food':'herb'}
function makeQuests(i){let t=s.towns[i];if(!s.quests.some(q=>q.from===i&&['open','active'].includes(q.status)&&q.type==='delivery')){let targets=CONFIG.quest.longDistance?towns.map((_,j)=>j).filter(j=>j!==i&&Number.isFinite(roadDistance(i,j))):adj(i);if(targets.length){let to=targets[rand(0,targets.length-1)],extra=roadDistance(i,to)-1;let g=s.towns[to].stock[0]<s.towns[to].stock[1]?0:1;s.quests.push({id:++s.qid,type:'delivery',from:i,to,g,qty:CONFIG.quest.deliveryQty,reward:price(to,g)*CONFIG.quest.deliveryQty+rand(...CONFIG.quest.deliveryBonus)+extra*CONFIG.quest.extraRoadReward,until:s.day+CONFIG.quest.deliveryDays+extra*CONFIG.quest.extraRoadDays,status:'open'})}}if(t.danger>=CONFIG.quest.huntMinDanger&&!s.quests.some(q=>q.from===i&&['open','active'].includes(q.status)&&q.type==='hunt'))s.quests.push({id:++s.qid,type:'hunt',from:i,to:i,reward:CONFIG.quest.huntBaseReward+t.danger*CONFIG.quest.huntRewardPerDanger,until:s.day+CONFIG.quest.huntDays,status:'open',done:false})}
// All elapsed time goes through the absolute minute clock. The old actions
// still consume 24 hours until their individual activity conversion.
function advanceWorldTime(minutes,onBoundary=updateWorld){
  return advanceMinuteClock(s.worldMinute,minutes,(_from,to)=>{s.worldMinute=to},()=>onBoundary());
}
function settleLegacyDay(){if(s.player.food>0)s.player.food-=CONFIG.survival.dailyFood;else{s.player.hp=Math.max(0,s.player.hp-CONFIG.survival.hungerDamage);log('缺少糧食，體力 −'+CONFIG.survival.hungerDamage+'。','player',true)}if(!s.player.hp){s.dead=true;log('你倒在旅途中，旅程結束。','player',true);return false}updateWorld()}
function tick(kind='wait'){if(CONFIG.minuteLife.enabled)advancePlayerTime(MINUTES_PER_DAY,kind);else advanceWorldTime(MINUTES_PER_DAY,settleLegacyDay)}
// 測試入口：只推進世界，不消耗玩家資源、不儲存或渲染。正常玩法仍由 tick() 控制。
function advanceWorldDay(){advanceWorldTime(MINUTES_PER_DAY);reconcileLifeProgress()}
