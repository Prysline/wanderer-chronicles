
'use strict';
// Only the explicit legacy regression fixture changes this release switch.
const RELEASE_VERSION=6;
const RELEASE_MODEL='world-v30';
const KEY='wanderer_sandbox_v'+RELEASE_VERSION;
// Every world model, oldest first. A new release adds its model at the end. The number orders
// them: bandit-v13 and v14 were never used, and v18 to v21 tried rules that later models only
// partly kept, so those rules still name their models.
const WORLD_MODELS=['bandit-v2','bandit-v3','bandit-v4','bandit-v5','bandit-v6','bandit-v7','bandit-v8','bandit-v9','bandit-v10','bandit-v11','bandit-v12','bandit-v15','bandit-v16','bandit-v17','bandit-v18','bandit-v19','bandit-v20','bandit-v21','bandit-v22','bandit-v23','bandit-v24','world-v25','world-v26','world-v27','world-v28','world-v29','world-v30'];
function modelNumber(model){return Number(model.slice(model.lastIndexOf('-v')+2));}
// True for a known model that is first or comes after it.
function modelSince(model,first){return WORLD_MODELS.includes(model)&&modelNumber(model)>=modelNumber(first);}
// The model a journey was made with. From world-v25 it is kept at the top of the save; older
// bandit- models stay inside banditState, where tests replay them.
function worldModelOf(w){return w?.worldModel??w?.banditState?.model;}
function validModelPlace(w,model){return model.startsWith('world-')?w.worldModel===model&&!Object.hasOwn(w.banditState??{},'model'):!Object.hasOwn(w,'worldModel')&&w.banditState?.model===model;}
function setWorldModel(w,model){if(model.startsWith('world-')){delete w.banditState.model;w.worldModel=model;}else{delete w.worldModel;w.banditState.model=model;}}
// Iron and fur came with bandit-v24 (later models keep them). Earlier models, and the legacy v:5 fixture, keep two goods.
const MATERIAL_GOODS=RELEASE_VERSION===6&&modelSince(RELEASE_MODEL,'bandit-v24');
// Wood, cutting it and mining iron came with world-v28.
const WOOD_GOODS=RELEASE_VERSION===6&&modelSince(RELEASE_MODEL,'world-v28');
// Salve, barrels and simple crafting came with world-v29.
const CRAFT_GOODS=RELEASE_VERSION===6&&modelSince(RELEASE_MODEL,'world-v29');
// Rented places, iron pots and gear made by the player came with world-v30.
const WORKSHOP_GOODS=RELEASE_VERSION===6&&modelSince(RELEASE_MODEL,'world-v30');
// Hourly material work. Each is an activity of its own, named after the good it brings: never
// town work, so nobody goes shopping for a work tool because of it.
const MATERIAL_WORK=WOOD_GOODS?['wood','iron']:[];
// 既有平衡參數維持原值；visitor 為原型設定。保留容量已確認，重逢間隔及機率為可調整的 C 首版預設。
const CONFIG = {
  start: { day: 1, loc: 0, hp: 30, gold: 60, food: 6, herb: 1, xp: 0, level: 1, rep: 0 },
  market: { foodStock: [8,20], herbStock: [5,15], stockTarget: 12, priceStockStep: 3, buyMin: 2, buyMax: 25, sellMin: 1, spread: 2, stockCap: 30, cheapBaseMax: 7, cheapProduction: 2, normalProduction: 1, consumption: [0,2] },
  world: { initialDanger: [1,4], dangerMax: 5, dangerRiseChance: .14, dangerRise: 1, travelEncounterPerDanger: .08 },
  survival: { dailyFood: 1, hungerDamage: 4, innCost: 5, herbCost: 1, herbRecovery: 3, salveCost: 1, salveRecovery: 8 },
  // Minute-life prototype. The disabled mode is only for the immutable original baseline adapter.
  minuteLife: {enabled:true,npcEnabled:true,scale:6000,mealAt:2400,mealGain:2400,hungerPerMinute:5,starvationInterval:360,starvationDamage:1,
    staminaRate:{garrison:-5,barracks:10,guard:-5,wait:-2,explore:-4,food:-4,herb:-4,...(WOOD_GOODS?{wood:-5,iron:-5}:{}),...(CRAFT_GOODS?{salve:-5,barrel:-5}:{}),...(WORKSHOP_GOODS?{pot:-5,huntingKnife:-5,herbKnife:-5,workTool:-5,sword:-5,armor:-5}:{}),work:-5,travel:-4,hunt:-5,rest:8,inn:12},
    duration:{garrison:240,barracks:120,guard:120,wait:60,explore:120,food:120,herb:240,...(WOOD_GOODS?{wood:60,iron:60}:{}),...(CRAFT_GOODS?{salve:120,barrel:120}:{}),...(WORKSHOP_GOODS?{pot:120,huntingKnife:180,herbKnife:180,workTool:180,sword:360,armor:360}:{}),work:120,rest:120,inn:720,travel:480,localTravel:60,hunt:360},practiceUnits:24000,workDemand:36,serviceJobs:2,npcReserve:6,npcBuyBelow:3,npcRestBelow:1800,npcRestTarget:4800,roadMinutes:480,huntMinutes:360,foodStock:[16,40],foodTarget:24,foodPriceStep:6,foodCap:60,foodCheapProduction:4,foodProduction:2,foodConsumption:[0,4]},
  // Regional economy for the selected v:6 model; legacy v:5 is test-only.
  // Size indices are relative modelling assumptions, not canonical population counts.
  // Seven days of liquidity: historical 200 G/day food spending, 186 G/day work income
  // across the five towns, rounded up from the five-seed five-year gross observations.
  regionalEconomy:{size:[100,125,75,150,100],liquidityDays:7,worldFoodSpending:201,worldWorkIncome:186,
    // Reversible S2 profile indices (not population, wealth or flow measurements).
    wealth:[100,110,90,115,100],liquidity:[100,115,90,110,100],
    industry:['agriculture','commerce','resources','consumption','supply'],
    defense:[100,100,75,100,150]
  },
  // S3 reversible daily outside-region capacity; NOT confirmed lore or final balance.
  // National contribution per authorized garrison cycle, not a balance target.
  // From world-v26 the ten rations of a cycle are paid at 89 G: the five towns' mean food base
  // price (7.8 G) plus about 1.1 G freight each. Earlier models used the reference town's price.
  defenseSupport:{periodDays:3,rationReferenceTown:2,rationPay:89},
  externalEconomy:{
    revenue:[6,10,5,8,6],maintenance:[3,5,2,5,4],
    imports:[[0,1,0,0,0,0,0,0],[1,1,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[1,1,0,0,0,0,0,0],[2,1,0,0,0,0,0,0]],
    exports:[[2,0,0,0,0,0,0,0],[1,1,0,1,0,0,0,0],[1,2,0,0,0,0,0,0],[0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0]]
  },
  // Goods used up by gear, wood that towns burn, and crafted goods that towns use. target, cap, priceStep and production follow the same regional scale
  // as other goods; opening is the stock each town starts with, also when an older save is converted.
  materials:{
    iron:{target:12,cap:30,priceStep:3,production:[0,0,0,1,0],opening:[24,30,18,36,24]},
    fur:{target:3,cap:8,priceStep:1,production:[0,0,1,0,0],opening:[4,6,6,6,4]},
    // Each town uses one piece every useEvery days, without a random draw; running out has no penalty.
    // local: no town delivery contracts, and merchants do not carry it between towns.
    wood:{target:6,cap:15,priceStep:2,production:[0,0,1,1,0],opening:[6,8,5,9,6],useEvery:[3,3,3,2,10],local:true},
    // noContract: merchants may carry it, but there are no town delivery contracts.
    salve:{target:3,cap:8,priceStep:1,production:[0,0,0,0,0],opening:[3,4,3,5,3],useEvery:[10,10,10,10,10],noContract:true},
    barrel:{target:3,cap:8,priceStep:1,production:[0,0,0,0,0],opening:[3,4,3,5,3],useEvery:[10,10,10,10,10],noContract:true},
    pot:{target:3,cap:8,priceStep:1,production:[0,0,0,0,0],opening:[3,4,3,5,3],useEvery:[10,10,10,10,10],noContract:true}
  },
  // Cutting wood and mining. An NPC plans tripUnits pieces for one trip outside town. A work tool
  // brings toolBonus more after every four effective hours, as knives do for food and herbs.
  materialWork:{tripUnits:8,toolBonus:1},
  // What one batch takes and gives; the time is in minuteLife.duration. A merchant plans up to merchantBatches at once.
  craft:{merchantBatches:4,recipes:{salve:{from:'herb',need:3,gives:2},barrel:{from:'wood',need:2,gives:1}}},
  // Places to rent, by town, and what each piece made there takes. A rental costs fee G for minutes, and
  // no more than maxMinutes may be left. NPCs plan up to npcBatches pots at once. Times are in minuteLife.duration.
  workshop:{fee:4,minutes:240,maxMinutes:720,npcBatches:4,stations:{forge:[1,0,0,2,0],bench:[0,0,1,0,0]},recipes:{
    pot:{station:'forge',needs:{iron:1,wood:1},gives:1},huntingKnife:{station:'forge',needs:{iron:1},gives:1},herbKnife:{station:'forge',needs:{iron:1},gives:1},
    workTool:{station:'forge',needs:{iron:1},gives:1},sword:{station:'forge',needs:{iron:2},gives:1},armor:{station:'bench',needs:{fur:2},gives:1}}},
  // One piece per repair or new item. The repair price includes it: bringing one takes off its local
  // price, at most half the repair, and a town without any charges shortagePercent. A market that
  // needs new gear but has no material is stocked only every other restock.
  gearMaterial:{shortagePercent:150,types:{armor:'fur',sword:'iron',huntingKnife:'iron',herbKnife:'iron',workTool:'iron'}},
  // Materials that come along while gathering food: fur in the woodland, by percent for each harvest,
  // and the iron lying beside the food left in the mine, for each piece of that food.
  foundMaterial:{fur:{resource:'woodland:food',percent:10,knifePercent:20},iron:{resource:'cache-mine',qty:2}},
  // v0.4-C reversible initial resource / discovery parameters.
  placeExploration: {
    townFood:[8,2],townHerb:[4,1],road:[6,1],wildFood:[24,6],wildHerb:[12,3],townWood:[8,1],wildWood:[24,4],mineIron:[16,1],specialHerb:[8,2],
    activeMinutes:60,passiveMinutes:120,travelUnits:120,activeChance:.25,passiveChance:.10,
    visibleLinks:['path-woodland-entry','path-woodland-stream','path-stream-village','path-cave-inner','path-riverbank-entry'],
    hiddenRange:120,perceptionMin:.5,perceptionMax:1.5,
    npcCuriosityScore:70,npcCuriosityFood:4,npcCuriosityStamina:3600
  },
  quest: { activeMax: 3, deliveryQty: 2, deliveryBonus: [9,15], deliveryDays: 7, longDistance: true, extraRoadReward: 5, extraRoadDays: 1, huntMinDanger: 2, huntBaseReward: 15, huntRewardPerDanger: 5, huntDays: 6, completeRep: 2, completeXp: 8, expiryRepLoss: 1, historyDays: 8 },
  combat: { enemyBaseHp: 12, enemyHpPerDanger: 3, enemyBaseAtk: 2, enemyDamageMin: 1, playerDamage: [3,6], loot: [6,14], victoryXp: 10, dangerReduction: 1, fleeChance: .65 },
  growth: { xpPerLevel: 20, hpPerLevel: 5 },
  npc: { initialGold: [25,70], initialBold: [20,90], tradeQty: 2, sellStockBelow: 26, seekChance: .4, hunterIncome: 2, mercBoldDivisor: 140, mercIncome: 8, patrolMoveChance: .5 },
  // From world-v27 a new visitor arrives with these rations, so guests do not empty the town the player is in.
  visitor: { rations: 3, maxActive: 4, stayDays: 3, maxRetained: 20, reunionDays: 2, reunionChance: .25 },
  // D prototype: abstract town consumption is separate from named characters.
  life: { enabled: true, npcReserve: 3, gatherFood: 2, gatherHerb: 1, workStockLimit: 18, workOutput: 2, workWageExtra: 3, herbCombatChance: 1, herbLaborChance: .8, herbOtherChance: .4 },
  // D second batch: tenths of a point; reversible prototype parameters.
  ability: { enabled:true, start:200, cap:1000, npcJitter:25, primaryBias:80, secondaryBias:50, skillBias:250,
    dailyUses:2, skillGain:12, primaryGain:4, secondaryGain:2, weights:[5,3,2],
    attackStep:180, attackMax:3, defenseStep:230, defenseMax:2,
    gatherStep:150, gatherMax:1, herbBonusStep:150, herbBonusPeriod:4, tradeStep:150, tradeMax:1, wageStep:250, wageMax:2,
    mercScale:2400, mercMin:.85, mercMax:1.25 },
  // D third batch: reversible equipment prototype values; no final balance claim.
  equipment: { enabled:true, maxDurability:100, repairLoss:10, stockPerType:2, restockDays:4,
    dropChance:.20, mercChancePerPoint:.03, npcRepairAt:25, npcReserveFood:2 },
  // v0.3-A: direct trade only; prototype demand duration, quantities and price adjustments.
  personTrade: { enabled:true, herbNeedDays:1, surplusFood:1, reserveFood:2 },
  // Personal procurement contracts: reversible first prototype, one unit or gear item.
  personQuest: { enabled:true, days:4, laborBonus:1, playerMax:3 },
  // Asking around in town and talking to one person; initial trial values.
  rumor:{townMinutes:30,personMinutes:10,townLimit:2,personLimit:1,days:10,neighborDelay:480},
  // Gear made to order; initial trial values. The fee is the work part of the new price; material per
  // type follows gearMaterial. Ready after `days` day changes, kept `keepDays` days, then put up for sale.
  customOrder:{keepDays:10,maxOpen:3,types:{sword:{qty:2,fee:13,days:3},armor:{qty:2,fee:16,days:3},huntingKnife:{qty:1,fee:8,days:2},herbKnife:{qty:1,fee:10,days:2},workTool:{qty:1,fee:8,days:2}}},
  journal: { maxEntries: 70, categorized:true, battleMax:70 }
};
// 靜態內容定義（非動態遊戲狀態）。索引順序維持 v0.1。
const DATA = {
  towns: [{n:'青石鎮',x:92,y:108,food:5,herb:12,iron:7,fur:8,wood:4,salve:20,barrel:10,pot:20},{n:'白河港',x:280,y:57,food:8,herb:7,iron:7,fur:9,wood:5,salve:13,barrel:12,pot:21},{n:'赤松村',x:280,y:174,food:4,herb:5,iron:7,fur:5,wood:3,salve:10,barrel:8,pot:20},{n:'灰岩城',x:470,y:110,food:10,herb:15,iron:4,fur:9,wood:7,salve:24,barrel:16,pot:20},{n:'北境要塞',x:465,y:25,food:12,herb:12,iron:8,fur:9,wood:5,salve:20,barrel:14,pot:24}],
  roads: [[0,1],[0,2],[1,2],[1,3],[2,3],[3,4],[1,4]],
  // v0.4-C 初始場所配置；距離以遊戲單位表示，非地圖像素。
  placeSites:[
    {id:'woodland',name:'林地',parent:null},
    {id:'stream',name:'溪流',parent:null},
    {id:'riverbank',name:'河岸',parent:null},
    {id:'cave',name:'洞穴',parent:null},
    {id:'cave-inner',name:'洞穴深處',parent:'cave'},
    {id:'abandoned-mine',name:'廢棄礦坑',parent:null}
  ],
  // 通路與地理包含分開；中間入口不改動既有道路長度。
  placeLinks:[
    {id:'path-woodland-entry',a:{road:'road-0-1',at:240},b:{place:'woodland'},length:40},
    {id:'path-woodland-stream',a:{place:'woodland'},b:{place:'stream'},length:60},
    {id:'path-stream-village',a:{place:'stream'},b:{place:'town-2'},length:100},
    {id:'path-woodland-cave',a:{place:'woodland'},b:{place:'cave'},length:60},
    {id:'path-cave-inner',a:{place:'cave'},b:{place:'cave-inner'},length:15},
    {id:'path-riverbank-entry',a:{road:'road-1-3',at:240},b:{place:'riverbank'},length:30},
    {id:'path-mine-entry',a:{road:'road-3-4',at:240},b:{place:'abandoned-mine'},length:60}
  ],
  // Natural resources are separate from city market production.
  townGather:[['food'],['food'],['food','herb'],[],[]].map((kinds,i)=>WOOD_GOODS&&i!==3?[...kinds,'wood']:kinds),
  roadGather:{
    'road-0-1':['food','herb'],'road-0-2':['food','herb'],'road-1-2':['food'],
    'road-1-3':['food'],'road-2-3':['herb'],'road-3-4':[],'road-1-4':['herb']
  },
  siteGather:{woodland:['food','herb',...(WOOD_GOODS?['wood']:[])],stream:['food'],riverbank:['food'],...(WOOD_GOODS?{'abandoned-mine':['iron']}:{})},
  finiteCaches:[
    {id:'cache-cave-inner',placeId:'cave-inner',kind:'herb',capacity:1},
    {id:'cache-mine',placeId:'abandoned-mine',kind:'food',capacity:2}
  ],
  goods: ['糧食','藥草',...(MATERIAL_GOODS?['鐵料','毛皮']:[]),...(WOOD_GOODS?['木材']:[]),...(CRAFT_GOODS?['傷藥','木桶']:[]),...(WORKSHOP_GOODS?['鐵鍋']:[])],
  roles: ['merchant','hunter','mercenary'],
  names: ['person-01','person-02','person-03','person-04','person-05','person-06','person-07','person-08','person-09','person-10'],
  attributeNames:['力量','敏捷','耐力','智識','感知','魅力'],
  skillNames:['近戰','防禦','採集','交易','勞作'],
  // [skill, primary attribute, secondary attribute]
  abilityActions:{attack:[0,0,1],defend:[1,2,1],food:[2,4,2],herb:[2,4,3],trade:[3,5,3],work:[4,0,2],wood:[2,0,2],iron:[2,0,2],salve:[4,1,3],barrel:[4,1,3],pot:[4,1,3],huntingKnife:[4,1,3],herbKnife:[4,1,3],workTool:[4,1,3],sword:[4,1,3],armor:[4,1,3]},
  abilityRoles:{'merchant':[3,3,5],'hunter':[2,4,2],'mercenary':[0,0,2]},
  consumableInfo: [{sub:'食物',description:'旅途中維持日常生活的基本食物。'},{sub:'藥品',description:'可用於簡易療傷的常見植物。'},
    {sub:'材料',description:'用來維修和製作短劍、獵刀、採藥刀與勞作工具，也能做成鐵鍋。'},{sub:'材料',description:'用來維修和製作皮甲。'},{sub:'材料',description:'城鎮用木材當燃料，也能做成木桶與鐵鍋。'},
    {sub:'藥品',description:'用藥草製成的藥膏，療效比直接使用藥草好。'},{sub:'日用品',description:'城鎮日常使用的木桶，可以製作來販售。'},{sub:'日用品',description:'城鎮日常使用的鐵鍋，可以租用鍛造爐製作來販售。'}],
  stations:{forge:'鍛造爐',bench:'皮革台'},
  equipmentTypes: {
    sword:{name:'短劍',description:'構造簡單、便於攜帶的防身短劍。',slot:'weapon',action:'attack',bonus:2,price:32,wear:4},
    armor:{name:'皮甲',description:'以皮革製成的輕便護甲，提供基礎防護。',slot:'armor',action:'defend',bonus:1,price:40,wear:4},
    huntingKnife:{name:'獵刀',description:'適合處理野外食材的刀具。',slot:'tool',action:'food',bonus:1,price:20,wear:8},
    herbKnife:{name:'採藥刀',description:'適合切取植物根莖與葉片的小刀。',slot:'tool',action:'herb',bonus:1,price:24,wear:8},
    workTool:{name:'勞作工具',description:'供城鎮日常勞動使用的基本工具。',slot:'tool',action:'work',bonus:2,price:20,wear:8}
  },
  visitorNames: ['visitor-01','visitor-02','visitor-03','visitor-04','visitor-05','visitor-06','visitor-07','visitor-08','visitor-09','visitor-10']
};
const {towns,roads,goods,roles,names}=DATA;
