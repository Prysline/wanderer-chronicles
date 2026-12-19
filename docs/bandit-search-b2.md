# B2 主動搜索候選

> 歷史重現：此報告屬固定候選 `518eb527f7c661e3a545c15e7140056c7661185d`。直接 `node tests/...` 指令應在 `git worktree add --detach /tmp/wanderer-history-518eb52 518eb527f7c661e3a545c15e7140056c7661185d` 建立的對應工作樹內執行；不得用現版 v6 啟動取代。原數據與當時驗收範圍不變。

父提交 `3131c95f56edfd99868157d3e4da7436e0f55d2c`；新候選 bandit-v4 明確啟用，v3 / v2 / v5 保留。傭兵有地方危險、補給、體力、既有防務預算且無既有契約阻礙時，按已知通路安排搜索，不受普通好奇心門檻；地方／道路／入口各自兩日重試間隔。公開委託僅提供道路區域線索，不直接發現據點或隱藏通路。實際移動、搜索與討伐沿用既有時鐘；道路搜尋徒步，已訪場所可重訪；先重新搜索，確認補給足以討伐與返程，主動搜索每趟最多一次討伐後返程。仍為可逆候選，未調生成率、獎金或城鎮資金。未實作完整情報交易、委託NPC接單或 B3 工作。

V8 實際核心既有 B2 與經濟斷言、低好奇心主動搜索、實際通路發現、道路重訪、候選存檔隔離、五組30日中途重載等價、v3 五組7日等價及 v5 五組30日等價通過。正式 Node/Chromium、視覺與人工試玩未完成。重現 `node tests/bandit-search.cjs 30`。

[
  {
    "seed": 1,
    "days": 30,
    "huntActiveDaySnapshots": 0,
    "seenDays": 33,
    "groupDays": 83,
    "knownActors": 3,
    "formed": 3,
    "disbanded": 0,
    "losses": 1,
    "npcEncounters": 9,
    "funds": [
      1831,
      1036,
      130,
      1958,
      1251
    ],
    "wins": 0
  },
  {
    "seed": 42,
    "days": 30,
    "huntActiveDaySnapshots": 1,
    "seenDays": 76,
    "groupDays": 72,
    "knownActors": 7,
    "formed": 4,
    "disbanded": 2,
    "losses": 4,
    "npcEncounters": 7,
    "funds": [
      2063,
      1017,
      326,
      1780,
      1156
    ],
    "wins": 3
  },
  {
    "seed": 12345,
    "days": 30,
    "huntActiveDaySnapshots": 1,
    "seenDays": 113,
    "groupDays": 70,
    "knownActors": 4,
    "formed": 4,
    "disbanded": 1,
    "losses": 4,
    "npcEncounters": 6,
    "funds": [
      1514,
      1200,
      360,
      1790,
      1054
    ],
    "wins": 3
  },
  {
    "seed": 20261208,
    "days": 30,
    "huntActiveDaySnapshots": 4,
    "seenDays": 108,
    "groupDays": 72,
    "knownActors": 8,
    "formed": 5,
    "disbanded": 2,
    "losses": 6,
    "npcEncounters": 5,
    "funds": [
      1463,
      1169,
      350,
      1839,
      1124
    ],
    "wins": 5
  },
  {
    "seed": 4294967295,
    "days": 30,
    "huntActiveDaySnapshots": 2,
    "seenDays": 32,
    "groupDays": 57,
    "knownActors": 3,
    "formed": 5,
    "disbanded": 3,
    "losses": 4,
    "npcEncounters": 3,
    "funds": [
      1798,
      1283,
      147,
      1772,
      1242
    ],
    "wins": 2
  }
]
