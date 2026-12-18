# B2 首批：個別搜索、實際據點與共同目標

> 歷史重現：此報告屬固定候選 `21c69d201f7c7dabab7503964f48e27f51745e35`。直接 `node tests/...` 指令應在 `git worktree add --detach /tmp/wanderer-history-21c69d2 21c69d201f7c7dabab7503964f48e27f51745e35` 建立的對應工作樹內執行；不得用現版 v6 啟動取代。原數據與當時驗收範圍不變。

固定 B1 父提交 `fdbfd7f38c5de4a9df370d588b8feea48738b6d4`。在顯式 `initializeBandits(s,'bandit-v3')` 候選中，沿用原有探索有效時間門檻取得當地群體 ID 的個人觀察，不公開遠距即時敵情。原 360 分鐘討伐準備限於實際據點和已觀察 ID；完成後啟動既有戰鬥，若 ID 已消失，不移轉到新群、不發戰果。NPC 以既有地方探索、道路繞路、已知通路赴據點；簡化討伐仍用原成功率與8G地方防務報酬；成功扣同一群體力量，失敗使用裝備，無支付預算不發報酬。公開委託每群最多一件未完成有效委託、引用 ID 和據點索引，玩家消滅目標才完成，其他人消滅時依既有退款取消。玩家戰利品沿用既有外部 lootIn 對帳。候選保留 v5 和 bandit-v2。首批未實作完整跨道路追蹤、委託線索呈現、B3 工作或正式介面驗收。

V8 實際核心驗證玩家實際路徑、搜索、戰鬥、中途存讀、最後戰果與不重複結算；五組30日每日合法、各城預算、中途重載期末等價；B1 五組7日回歸。測試 `node tests/bandit-hunt.cjs 30`。正式 Node／Chromium、人工試玩、NPC競爭專項與90日經濟比較尚未執行。

[
  {
    "seed": 1,
    "days": 30,
    "npcHuntMinutes": 0,
    "seenDays": 8,
    "groupDays": 61,
    "knownActors": 2,
    "huntActiveDaySnapshots": 0,
    "formed": 3,
    "disbanded": 0,
    "losses": 0,
    "npcEncounters": 18,
    "funds": [
      1656,
      927,
      110,
      2121,
      1206
    ],
    "wins": 0
  },
  {
    "seed": 42,
    "days": 30,
    "npcHuntMinutes": 0,
    "seenDays": 5,
    "groupDays": 90,
    "knownActors": 3,
    "huntActiveDaySnapshots": 0,
    "formed": 3,
    "disbanded": 0,
    "losses": 0,
    "npcEncounters": 6,
    "funds": [
      1891,
      1246,
      278,
      1725,
      1176
    ],
    "wins": 0
  },
  {
    "seed": 12345,
    "days": 30,
    "npcHuntMinutes": 0,
    "seenDays": 32,
    "groupDays": 85,
    "knownActors": 2,
    "huntActiveDaySnapshots": 0,
    "formed": 3,
    "disbanded": 0,
    "losses": 0,
    "npcEncounters": 14,
    "funds": [
      1979,
      1502,
      48,
      1982,
      937
    ],
    "wins": 0
  },
  {
    "seed": 20261208,
    "days": 30,
    "npcHuntMinutes": 0,
    "seenDays": 1,
    "groupDays": 64,
    "knownActors": 1,
    "huntActiveDaySnapshots": 0,
    "formed": 4,
    "disbanded": 1,
    "losses": 2,
    "npcEncounters": 9,
    "funds": [
      1966,
      1211,
      200,
      1958,
      983
    ],
    "wins": 2
  },
  {
    "seed": 4294967295,
    "days": 30,
    "npcHuntMinutes": 0,
    "seenDays": 0,
    "groupDays": 74,
    "knownActors": 0,
    "huntActiveDaySnapshots": 0,
    "formed": 3,
    "disbanded": 0,
    "losses": 0,
    "npcEncounters": 27,
    "funds": [
      1776,
      1313,
      264,
      1747,
      1191
    ],
    "wins": 0
  }
]
