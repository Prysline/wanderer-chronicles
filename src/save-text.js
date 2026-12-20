// Saves written before text IDs stored Chinese wording. These lists are the wording
// as it was saved, so they stay unchanged when a name or label is reworded later.
const SAVED_TEXT={
  people:{
    '伊蓮':'person-01', '羅恩':'person-02', '米拉':'person-03', '格雷':'person-04', '菲恩':'person-05',
    '莉塔':'person-06', '賽恩':'person-07', '諾拉':'person-08', '卡洛':'person-09', '艾達':'person-10',
    '洛伊':'visitor-01', '艾琳':'visitor-02', '雷恩':'visitor-03', '露娜':'visitor-04', '莫爾':'visitor-05',
    '希拉':'visitor-06', '維克':'visitor-07', '萊娜':'visitor-08', '提歐':'visitor-09', '瑟拉':'visitor-10',
  },
  roles:{'商人':'merchant', '獵人':'hunter', '傭兵':'mercenary'},
  towns:{'青石鎮':'town-0', '白河港':'town-1', '赤松村':'town-2', '灰岩城':'town-3', '北境要塞':'town-4'},
  goods:{'糧食':'food', '藥草':'herb'},
  goals:{
    '補給':'provision', '尋找補給':'seek-provision', '尋找野外補給':'wild-provision', '等待補給機會':'await-provision', '賺取補給費':'earn-provision',
    '賺取履約補給費':'earn-contract-provision', '預備補給費':'save-provision', '補充旅費':'earn-travel', '等待聘僱機會':'await-work', '尋找機會':'seek-chance',
    '恢復體力':'recover', '出售藥草':'sell-herb', '尋找藥草資源':'seek-herb', '尋找藥草銷路':'seek-herb-market', '商貨運輸':'haul-goods',
    '尋找商機':'seek-trade', '尋找商貨銷路':'seek-goods-market', '履行個人委託':'personal-quest', '履行公共委託':'public-quest', '探索陌生場所':'explore',
    '巡邏':'patrol', '受聘道路巡邏':'hired-patrol', '受聘城鎮警戒':'hired-guard', '北境駐防':'garrison', '駐防輪休':'garrison-rest',
    '營舍休息':'barracks', '搜索地方威脅':'search-threat', '前往已發現的盜匪據點':'go-bandit-site', '清剿匪徒':'clear-bandits', '清剿已發現據點':'clear-site',
    'contract':'contract'
  },
  actions:{
    '準備出發':'ready', '初抵城鎮':'visitor-arrived', '再次抵達城鎮':'visitor-returned', '繼續原本旅程':'travel-resume', '沿野外通路移動':'local-travel',
    '抵達野外場所':'arrive-site', '返回城鎮':'return-town', '休息恢復體力':'rest', '等待／尋找機會':'wait', '城鎮工作並補給':'work',
    '採集自用糧食':'gather-food', '採集委託糧食':'gather-contract-food', '採集藥草':'gather-herb', '採集委託藥草':'gather-contract-herb', '途中採集糧食':'gather-road-food',
    '出售自有商品':'sell-own', '出售商貨':'sell-cargo', '清理滯銷商貨':'clear-stock', '尋找商機':'seek-trade', '完成個人委託':'done-personal',
    '完成公共委託':'done-public', '探索野外場所':'explore', '準備清剿匪徒':'prepare-hunt', '城鎮警戒勤務':'guard', '北境駐防守備':'garrison',
    '營舍休息':'barracks', '購買自用糧食':'buy-food', '採集並販售藥草':'gather-sell-herb', '轉往其他地區':'relocate', '清剿匪徒':'clear-bandits',
    '巡邏':'patrol',
  },
  reasons:{
    '停留在道路上':'stopped-on-road', '已抵達已知入口':'entrance-reached', '道路相遇':'road-meeting', '途中遭遇匪徒':'bandit-ambush', '原目標已不存在':'target-gone',
    '當地匪患已被其他人物清除':'bandits-cleared', '已達時間上限':'time-limit', '生命耗盡':'dead', '飢餓，無法恢復生命':'starving', '未獲聘僱':'not-hired',
    '未獲下一批聘僱':'not-rehired', '工作需求已滿足':'work-full', '共同工作需求已由其他人物完成':'work-taken', '工作需求或支付資金不足':'work-unfunded', '工具額外報酬資金不足':'bonus-unfunded',
    '生活工具已失效':'tool-broken', '財產已達上限':'gold-cap', '物資已達上限':'goods-cap', '資源已耗盡':'resource-empty', '殘留物資已取完':'cache-empty',
    '未能取得資源':'gather-failed', '資源競爭平手':'gather-tie', '採集競爭平手，選擇結束':'gather-tie-stop',
  }
};
const SAVED_ACTION_FORMS=[
  [/^前往(.+)途中（(.+)）$/,(to,goal)=>({id:'travel',to:savedCode('towns',to),goal:savedCode('goals',goal)})],
  [/^前往(.+)履行個人委託$/,to=>({id:'travel-contract',to:savedCode('towns',to)})],
  [/^運送(.+)前往(.+)$/,(good,to)=>({id:'haul',good:savedCode('goods',good),to:savedCode('towns',to)})],
  [/^抵達(.+)$/,town=>({id:'arrive',town:savedCode('towns',town)})],
  [/^出售(.+)$/,good=>({id:'sell',good:savedCode('goods',good)})]
];
function savedCode(list,text){return typeof text==='string'&&Object.hasOwn(SAVED_TEXT[list],text)?SAVED_TEXT[list][text]:undefined;}
function savedAction(text){
  const id=savedCode('actions',text);if(id)return {id};
  for(const [form,read] of SAVED_ACTION_FORMS){
    const m=form.exec(text),action=m&&read(...m.slice(1));
    if(action&&Object.values(action).every(Boolean))return action;
  }
  // Shown as it was written until the NPC next does something.
  return {id:'legacy',text};
}
// Returns a converted copy; the given save is never changed. Whole sentences in the
// journal and battle record stay as written. An unknown role is left for valid() to refuse.
function convertSaveText(x){
  if(!x||typeof x!=='object'||Array.isArray(x)||Object.hasOwn(x,'textFormat'))return x;
  const w=JSON.parse(JSON.stringify(x));
  for(const n of [...w.npcs,...(w.dormantVisitors??[])]){
    const name=savedCode('people',n.name);
    if(name)n.name=name;else if(typeof n.name==='string'){n.nameText=n.name;delete n.name;}
    n.role=savedCode('roles',n.role);
    if(typeof n.action==='string')n.action=savedAction(n.action);
    for(const [o,k] of [[n,'npcGoal'],[n.npcActivity,'goal'],[n.npcLocal?.returnRoad,'goal']])
      if(typeof o?.[k]==='string')o[k]=savedCode('goals',o[k])??'unknown';
  }
  const r=w.activityResult;
  if(r&&typeof r.reason==='string'&&r.reason){
    const reason=savedCode('reasons',r.reason);
    if(!reason)r.reasonText=r.reason;
    r.reason=reason??'';
  }
  w.textFormat=TEXT_FORMAT;
  return w;
}
