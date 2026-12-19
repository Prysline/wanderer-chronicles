# B3-1 短期治安勤務候選

> 歷史重現：此報告屬固定候選 `40b9e8397c4ef3fbfeb5d22d56c9ac1c0eced955`。直接 `node tests/...` 指令應在 `git worktree add --detach /tmp/wanderer-history-40b9e83 40b9e8397c4ef3fbfeb5d22d56c9ac1c0eced955` 建立的對應工作樹內執行；不得用現版 v6 啟動取代。原數據與當時驗收範圍不變。

父提交 `bf91e5445878226bdbca9fcc9d07ec6cabbedc53`。bandit-v5 顯式隔離。警戒120分鐘3G、各城依防衛係數四捨五入每日1／2班；道路巡邏完整徒步一段6G，每道路每日1班；有地方威脅的實際場所搜索120分鐘4G，每城每日1班。玩家與傭兵共用有限名額及民生保留額外資金，先預留款，完成才支付，中斷、死亡或訪客離開退款；不重複扣款。跨午夜未完成仍占名額。已完成警戒／巡邏使鄰接道路／指定道路當日遇襲概率係數為0.9／0.75，不疊加、不降低群體力量、不生成敵人。NPC主動搜索實際探索可受聘，無預算仍可依舊規則自行搜索。北境多日駐防、食宿與契約留B3-2；不變地圖或既有報酬。數值為可逆初值。

V8 專項、五組30日每日合法／預算／中途重載等價、v4五組7日回歸。正式 Node/Chromium、玩家策略、90日經濟觀測待補。重現 `node tests/security-duty.cjs 30`。

[
  {
    "seed": 1,
    "days": 30,
    "security": {
      "guard": 40,
      "patrol": 3,
      "search": 26,
      "paid": 242,
      "refunds": 0
    },
    "groups": 2,
    "formed": 3,
    "disbanded": 1,
    "losses": 5,
    "npcEncounters": 16,
    "funds": [
      1401,
      1150,
      512,
      1766,
      1100
    ]
  },
  {
    "seed": 42,
    "days": 30,
    "security": {
      "guard": 57,
      "patrol": 18,
      "search": 22,
      "paid": 367,
      "refunds": 0
    },
    "groups": 3,
    "formed": 5,
    "disbanded": 2,
    "losses": 5,
    "npcEncounters": 7,
    "funds": [
      1618,
      1427,
      169,
      1828,
      1174
    ]
  },
  {
    "seed": 12345,
    "days": 30,
    "security": {
      "guard": 54,
      "patrol": 1,
      "search": 32,
      "paid": 296,
      "refunds": 0
    },
    "groups": 3,
    "formed": 4,
    "disbanded": 1,
    "losses": 5,
    "npcEncounters": 9,
    "funds": [
      1501,
      1282,
      574,
      1736,
      1029
    ]
  },
  {
    "seed": 20261208,
    "days": 30,
    "security": {
      "guard": 40,
      "patrol": 0,
      "search": 25,
      "paid": 220,
      "refunds": 0
    },
    "groups": 3,
    "formed": 4,
    "disbanded": 1,
    "losses": 2,
    "npcEncounters": 13,
    "funds": [
      1776,
      1193,
      373,
      1788,
      1009
    ]
  },
  {
    "seed": 4294967295,
    "days": 30,
    "security": {
      "guard": 27,
      "patrol": 2,
      "search": 16,
      "paid": 157,
      "refunds": 3
    },
    "groups": 3,
    "formed": 3,
    "disbanded": 0,
    "losses": 4,
    "npcEncounters": 8,
    "funds": [
      1621,
      1217,
      407,
      1900,
      1016
    ]
  }
]
