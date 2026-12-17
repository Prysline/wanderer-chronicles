# B1 v2 五組90日觀測

受測 `2cea722bace6d8bd93187e3a2a014adebdd9fa67`，HTML blob `907d132f2ab8b0f677213da39abb89bb0a602ee9`；固定 S2 對照 `98134bf`。保留 v1 歷史資料。V8 原 S2 觀測器五組90日每日合法、各城預算不變量及觀測／未插樁完整期末狀態一致；既有經濟核心 3081 項斷言（不含外層返回斷言）。七日任意切分另作檢查，結果見下表 JSON；未將任意切分未等價視為通過。正式 Node/Chromium、人工試玩未執行。NPC 遭遇僅避險體力成本，不含戰鬥或貨物損失。重現：`git show 2cea722bace6d8bd93187e3a2a014adebdd9fa67:index.html > /tmp/b1-v2.html`，`node tests/bandit-world-v2-reference.cjs /tmp/b1-v2.html docs/economy-town-budget-90d.json /tmp/b1-v2.json`。

{
  "totals": [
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
        "groupLosses": null,
        "npcEncounters": null,
        "npcEncounterStamina": null
      },
      "candidate": {
        "urgentMinutes": 47461,
        "residentLowGoldDays": 1138,
        "residentLowFoodDays": 736,
        "productionJobs": 2935,
        "serviceJobs": 1203,
        "publicJobs": 101,
        "personalJobs": 132,
        "roleUrgent_商人": 14675,
        "roleUrgent_獵人": 3941,
        "roleUrgent_傭兵": 28845,
        "activeGroupDays": 102,
        "townDangerDays": 357,
        "roadDangerDays": 187,
        "groupsFormed": 28,
        "groupsDisbanded": 25,
        "groupLosses": 41,
        "npcEncounters": 4,
        "npcEncounterStamina": 2400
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
        "groupLosses": null,
        "npcEncounters": null,
        "npcEncounterStamina": null
      },
      "candidate": {
        "urgentMinutes": 87384,
        "residentLowGoldDays": 3415,
        "residentLowFoodDays": 2027,
        "productionJobs": 8398,
        "serviceJobs": 3677,
        "publicJobs": 243,
        "personalJobs": 548,
        "roleUrgent_商人": 29644,
        "roleUrgent_獵人": 14658,
        "roleUrgent_傭兵": 43082,
        "activeGroupDays": 271,
        "townDangerDays": 821,
        "roadDangerDays": 429,
        "groupsFormed": 78,
        "groupsDisbanded": 77,
        "groupLosses": 106,
        "npcEncounters": 15,
        "npcEncounterStamina": 8122
      }
    }
  ],
  "splitResults": [
    {
      "seed": 1,
      "S2": true,
      "B1": true
    },
    {
      "seed": 42,
      "S2": true,
      "B1": true
    },
    {
      "seed": 12345,
      "S2": true,
      "B1": true
    },
    {
      "seed": 20261208,
      "S2": true,
      "B1": true
    },
    {
      "seed": 4294967295,
      "S2": true,
      "B1": true
    }
  ]
}
