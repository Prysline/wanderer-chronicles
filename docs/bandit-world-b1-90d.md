# B1 五組90日固定觀測

受測程式 `c558c595e610cf458b0c8ecdaa92c7c38e2df75d`，HTML blob `acc4a5d47dcca540fe7dc3b6fd5352ac9a75d1b5`。S2 固定對照 `98134bf`。使用原 S2 觀測器及 B1 統計，五種子90日每日合法、預算不變量及觀測／未插樁狀態完全一致。玩家道路目標、分段、戰鬥重載、單次戰果、消失後無第二次損失亦經 V8 實際核心驗證。候選僅測試入口啟用，無正式 Node／Chromium CI、人工試玩或完整玩家策略驗收。NPC 路遇、真正搜索和共同目標留待後續；赤松無直接候選據點，屬首批空間配置限制。群體指標僅 B1 有意義，不把 S2 數值空缺當成零威脅。

重現：`git show c558c595e610cf458b0c8ecdaa92c7c38e2df75d:index.html > /tmp/b1.html`，`node tests/bandit-world-reference.cjs /tmp/b1.html docs/economy-town-budget-90d.json /tmp/b1.json`，`node tests/bandit-world.cjs 30`。

[
  {
    "day": 30,
    "baseline": {
      "urgentMinutes": 34776,
      "residentLowGoldDays": 1129,
      "residentLowFoodDays": 733,
      "productionJobs": 2880,
      "serviceJobs": 1056,
      "publicJobs": 100,
      "personalJobs": 137,
      "roleUrgent_商人": 16246,
      "roleUrgent_獵人": 4609,
      "roleUrgent_傭兵": 13921,
      "activeGroupDays": null,
      "townDangerDays": null,
      "roadDangerDays": null,
      "groupsFormed": null,
      "groupsDisbanded": null,
      "groupLosses": null
    },
    "candidate": {
      "urgentMinutes": 53022,
      "residentLowGoldDays": 1155,
      "residentLowFoodDays": 779,
      "productionJobs": 2982,
      "serviceJobs": 1095,
      "publicJobs": 103,
      "personalJobs": 140,
      "roleUrgent_商人": 24350,
      "roleUrgent_獵人": 2052,
      "roleUrgent_傭兵": 26620,
      "activeGroupDays": 91,
      "townDangerDays": 246,
      "roadDangerDays": 123,
      "groupsFormed": 32,
      "groupsDisbanded": 26,
      "groupLosses": 41
    }
  },
  {
    "day": 90,
    "baseline": {
      "urgentMinutes": 64135,
      "residentLowGoldDays": 3287,
      "residentLowFoodDays": 2004,
      "productionJobs": 8784,
      "serviceJobs": 3489,
      "publicJobs": 248,
      "personalJobs": 521,
      "roleUrgent_商人": 28879,
      "roleUrgent_獵人": 11224,
      "roleUrgent_傭兵": 24032,
      "activeGroupDays": null,
      "townDangerDays": null,
      "roadDangerDays": null,
      "groupsFormed": null,
      "groupsDisbanded": null,
      "groupLosses": null
    },
    "candidate": {
      "urgentMinutes": 84704,
      "residentLowGoldDays": 3319,
      "residentLowFoodDays": 2021,
      "productionJobs": 8402,
      "serviceJobs": 3550,
      "publicJobs": 255,
      "personalJobs": 579,
      "roleUrgent_商人": 40793,
      "roleUrgent_獵人": 8317,
      "roleUrgent_傭兵": 35594,
      "activeGroupDays": 229,
      "townDangerDays": 680,
      "roadDangerDays": 340,
      "groupsFormed": 77,
      "groupsDisbanded": 75,
      "groupLosses": 105
    }
  }
]
