# S4 需求方公共採購90日觀測

受測 `f289ae9640c0bf43dc0de80d1b0653abca6baff2`；HTML blob `b2a0e9bcf2ddf853e0053dc2bd85d12b34aae2d1`；固定 S3 對照 `945402a7e017f7cb05a8dbfbbf76b928d5fcf329`。五種子90日每日合法、預算、公共採購預留＝已付＋退款＋未結預留、已付＝貨款＋運費；觀測／未插樁及中途重載完整期末等價。77項S4專項及3081項既有經濟斷言通過。NPC的來源採購款於承接實際支付，交付才取得目的地貨款和運費；取消保留自籌貨物，非退回已完成的買賣。比較僅新增公共採購觀測，未將歷史未測數值視為0。商品流向為公共委託完成量，不包含普通商人自由交易或外部進出口。沿用原報價及既有五城七路；未實作信用、免本金託運或全新貿易網。正式Node/Chromium、人工試玩及長期平衡未驗收。

重現：`git show f289ae9640c0bf43dc0de80d1b0653abca6baff2:index.html > /tmp/s4.html`，`node tests/demand-procurement-reference.cjs /tmp/s4.html docs/economy-external-s3-90d.json /tmp/s4.json`，`node tests/demand-procurement.cjs 90`。

[
  {
    "day": 30,
    "baseline": {
      "urgentMinutes": 20833,
      "residentLowGoldDays": 981,
      "residentLowFoodDays": 727,
      "productionJobs": 3373,
      "serviceJobs": 930,
      "publicJobs": 88,
      "personalJobs": 137,
      "roleUrgent_商人": 12153,
      "roleUrgent_獵人": 2550,
      "roleUrgent_傭兵": 6130,
      "activeGroupDays": 371,
      "townDangerDays": 2003,
      "roadDangerDays": 1196,
      "groupsFormed": 18,
      "groupsDisbanded": 3,
      "groupLosses": 15,
      "npcEncounters": 48,
      "npcEncounterStamina": 28355,
      "npcHuntResolved": 38,
      "npcHuntSucceeded": 15,
      "banditDiscoveries": 45,
      "huntOffers": 41,
      "activity_hunt": 13680,
      "activeRoadSearches": 144,
      "activeLocalSearches": 28,
      "activeRoadDetours": 57,
      "security_guard": 205,
      "security_patrol": 23,
      "security_search": 91,
      "securityPaid": 1117,
      "securityCancelled": 1,
      "securityRefunded": 3,
      "garrison_hired": 45,
      "garrison_completed": 40,
      "garrison_missed": 0,
      "garrison_cancelled": 0,
      "garrison_shifts": 127,
      "garrison_paid": 889,
      "garrison_refundGold": 0,
      "garrison_foodConsumed": 374,
      "garrison_foodReturned": 42,
      "garrisonActive": 5,
      "garrisonHeldGold": 56,
      "garrisonHeldFood": 34,
      "garrisonCoveredUrgentMinutes": 0,
      "adjustedUrgentMinutes": 20833,
      "externalRevenue": 4342,
      "externalMaintenance": 2850,
      "externalUnmet": 0,
      "externalNet": 1050,
      "external_importGold_0": 42,
      "external_importGold_1": 549,
      "external_exportGold_0": 9,
      "external_exportGold_1": 140,
      "external_imports_0": 3,
      "external_imports_1": 39,
      "external_exports_0": 3,
      "external_exports_1": 35,
      "procurementAccepted": null,
      "procurementReservedGold": null,
      "procurementSourcePurchaseGold": null,
      "procurementCancelled": null,
      "procurementRefundGold": null,
      "procurementGoodsGold": null,
      "procurementFreightGold": null,
      "procurementUnits_0": null,
      "procurementUnits_1": null,
      "procurementHeldGold": null
    },
    "candidate": {
      "urgentMinutes": 49069,
      "residentLowGoldDays": 1024,
      "residentLowFoodDays": 728,
      "productionJobs": 3346,
      "serviceJobs": 865,
      "publicJobs": 82,
      "personalJobs": 137,
      "roleUrgent_商人": 41792,
      "roleUrgent_獵人": 0,
      "roleUrgent_傭兵": 7277,
      "activeGroupDays": 319,
      "townDangerDays": 1849,
      "roadDangerDays": 1127,
      "groupsFormed": 20,
      "groupsDisbanded": 8,
      "groupLosses": 15,
      "npcEncounters": 40,
      "npcEncounterStamina": 24000,
      "npcHuntResolved": 32,
      "npcHuntSucceeded": 15,
      "banditDiscoveries": 40,
      "huntOffers": 33,
      "activity_hunt": 11520,
      "activeRoadSearches": 124,
      "activeLocalSearches": 24,
      "activeRoadDetours": 47,
      "security_guard": 207,
      "security_patrol": 47,
      "security_search": 65,
      "securityPaid": 1163,
      "securityCancelled": 2,
      "securityRefunded": 9,
      "garrison_hired": 42,
      "garrison_completed": 38,
      "garrison_missed": 0,
      "garrison_cancelled": 0,
      "garrison_shifts": 123,
      "garrison_paid": 861,
      "garrison_refundGold": 0,
      "garrison_foodConsumed": 361,
      "garrison_foodReturned": 40,
      "garrisonActive": 4,
      "garrisonHeldGold": 21,
      "garrisonHeldFood": 19,
      "garrisonCoveredUrgentMinutes": 0,
      "adjustedUrgentMinutes": 49069,
      "externalRevenue": 4439,
      "externalMaintenance": 2850,
      "externalUnmet": 0,
      "externalNet": 931,
      "external_importGold_0": 0,
      "external_importGold_1": 765,
      "external_exportGold_0": 3,
      "external_exportGold_1": 104,
      "external_imports_0": 0,
      "external_imports_1": 55,
      "external_exports_0": 1,
      "external_exports_1": 26,
      "procurementAccepted": 84,
      "procurementReservedGold": 3433,
      "procurementSourcePurchaseGold": 655,
      "procurementCancelled": 0,
      "procurementRefundGold": 0,
      "procurementGoodsGold": 1591,
      "procurementFreightGold": 1745,
      "procurementUnits_0": 43,
      "procurementUnits_1": 78,
      "procurementHeldGold": 97
    }
  },
  {
    "day": 90,
    "baseline": {
      "urgentMinutes": 27686,
      "residentLowGoldDays": 2777,
      "residentLowFoodDays": 1969,
      "productionJobs": 10111,
      "serviceJobs": 2747,
      "publicJobs": 240,
      "personalJobs": 546,
      "roleUrgent_商人": 16850,
      "roleUrgent_獵人": 3132,
      "roleUrgent_傭兵": 7704,
      "activeGroupDays": 1049,
      "townDangerDays": 7006,
      "roadDangerDays": 4252,
      "groupsFormed": 33,
      "groupsDisbanded": 22,
      "groupLosses": 76,
      "npcEncounters": 174,
      "npcEncounterStamina": 103796,
      "npcHuntResolved": 181,
      "npcHuntSucceeded": 76,
      "banditDiscoveries": 119,
      "huntOffers": 122,
      "activity_hunt": 65692,
      "activeRoadSearches": 436,
      "activeLocalSearches": 84,
      "activeRoadDetours": 162,
      "security_guard": 709,
      "security_patrol": 156,
      "security_search": 250,
      "securityPaid": 4063,
      "securityCancelled": 6,
      "securityRefunded": 33,
      "garrison_hired": 131,
      "garrison_completed": 126,
      "garrison_missed": 0,
      "garrison_cancelled": 1,
      "garrison_shifts": 390,
      "garrison_paid": 2730,
      "garrison_refundGold": 0,
      "garrison_foodConsumed": 1160,
      "garrison_foodReturned": 131,
      "garrisonActive": 4,
      "garrisonHeldGold": 21,
      "garrisonHeldFood": 19,
      "garrisonCoveredUrgentMinutes": 0,
      "adjustedUrgentMinutes": 27686,
      "externalRevenue": 12673,
      "externalMaintenance": 8548,
      "externalUnmet": 2,
      "externalNet": 646,
      "external_importGold_0": 84,
      "external_importGold_1": 3710,
      "external_exportGold_0": 9,
      "external_exportGold_1": 306,
      "external_imports_0": 6,
      "external_imports_1": 264,
      "external_exports_0": 3,
      "external_exports_1": 76,
      "procurementAccepted": null,
      "procurementReservedGold": null,
      "procurementSourcePurchaseGold": null,
      "procurementCancelled": null,
      "procurementRefundGold": null,
      "procurementGoodsGold": null,
      "procurementFreightGold": null,
      "procurementUnits_0": null,
      "procurementUnits_1": null,
      "procurementHeldGold": null
    },
    "candidate": {
      "urgentMinutes": 75690,
      "residentLowGoldDays": 2890,
      "residentLowFoodDays": 1976,
      "productionJobs": 10228,
      "serviceJobs": 2779,
      "publicJobs": 238,
      "personalJobs": 531,
      "roleUrgent_商人": 57437,
      "roleUrgent_獵人": 3054,
      "roleUrgent_傭兵": 15199,
      "activeGroupDays": 1004,
      "townDangerDays": 6569,
      "roadDangerDays": 3957,
      "groupsFormed": 36,
      "groupsDisbanded": 25,
      "groupLosses": 68,
      "npcEncounters": 154,
      "npcEncounterStamina": 91602,
      "npcHuntResolved": 144,
      "npcHuntSucceeded": 68,
      "banditDiscoveries": 121,
      "huntOffers": 114,
      "activity_hunt": 52178,
      "activeRoadSearches": 432,
      "activeLocalSearches": 75,
      "activeRoadDetours": 160,
      "security_guard": 715,
      "security_patrol": 185,
      "security_search": 222,
      "securityPaid": 4143,
      "securityCancelled": 7,
      "securityRefunded": 33,
      "garrison_hired": 122,
      "garrison_completed": 120,
      "garrison_missed": 0,
      "garrison_cancelled": 0,
      "garrison_shifts": 362,
      "garrison_paid": 2534,
      "garrison_refundGold": 0,
      "garrison_foodConsumed": 1083,
      "garrison_foodReturned": 122,
      "garrisonActive": 2,
      "garrisonHeldGold": 28,
      "garrisonHeldFood": 15,
      "garrisonCoveredUrgentMinutes": 0,
      "adjustedUrgentMinutes": 75690,
      "externalRevenue": 12882,
      "externalMaintenance": 8307,
      "externalUnmet": 243,
      "externalNet": 1598,
      "external_importGold_0": 42,
      "external_importGold_1": 3194,
      "external_exportGold_0": 3,
      "external_exportGold_1": 256,
      "external_imports_0": 3,
      "external_imports_1": 228,
      "external_exports_0": 1,
      "external_exports_1": 64,
      "procurementAccepted": 240,
      "procurementReservedGold": 9336,
      "procurementSourcePurchaseGold": 1658,
      "procurementCancelled": 0,
      "procurementRefundGold": 0,
      "procurementGoodsGold": 4363,
      "procurementFreightGold": 4925,
      "procurementUnits_0": 104,
      "procurementUnits_1": 223,
      "procurementHeldGold": 48
    }
  }
]

## 地方流量

[
  {
    "name": "青石鎮",
    "baselineFunds": [
      3399,
      3147,
      3061,
      3063,
      3381
    ],
    "funds": [
      2621,
      2775,
      2630,
      2638,
      2588
    ],
    "sourcePurchase": 12,
    "paid": 3119,
    "received": [
      41,
      86
    ],
    "shipped": [
      3,
      0
    ]
  },
  {
    "name": "白河港",
    "baselineFunds": [
      1511,
      1389,
      1707,
      1718,
      1152
    ],
    "funds": [
      2260,
      2220,
      2579,
      2416,
      2705
    ],
    "sourcePurchase": 850,
    "paid": 305,
    "received": [
      5,
      10
    ],
    "shipped": [
      52,
      81
    ]
  },
  {
    "name": "赤松村",
    "baselineFunds": [
      350,
      561,
      47,
      59,
      236
    ],
    "funds": [
      1200,
      1089,
      1253,
      1072,
      1102
    ],
    "sourcePurchase": 649,
    "paid": 111,
    "received": [
      3,
      1
    ],
    "shipped": [
      38,
      139
    ]
  },
  {
    "name": "灰岩城",
    "baselineFunds": [
      1933,
      1921,
      1927,
      1718,
      2087
    ],
    "funds": [
      2001,
      2087,
      1784,
      1611,
      1991
    ],
    "sourcePurchase": 41,
    "paid": 912,
    "received": [
      7,
      26
    ],
    "shipped": [
      3,
      1
    ]
  },
  {
    "name": "北境要塞",
    "baselineFunds": [
      1149,
      906,
      975,
      1240,
      1460
    ],
    "funds": [
      39,
      15,
      25,
      21,
      2
    ],
    "sourcePurchase": 106,
    "paid": 4841,
    "received": [
      48,
      100
    ],
    "shipped": [
      8,
      2
    ]
  }
]

## 已交付路線（糧／藥）

[
  {
    "from": "青石鎮",
    "to": "白河港",
    "units": [
      1,
      0
    ]
  },
  {
    "from": "青石鎮",
    "to": "北境要塞",
    "units": [
      2,
      0
    ]
  },
  {
    "from": "白河港",
    "to": "青石鎮",
    "units": [
      12,
      26
    ]
  },
  {
    "from": "白河港",
    "to": "赤松村",
    "units": [
      3,
      1
    ]
  },
  {
    "from": "白河港",
    "to": "灰岩城",
    "units": [
      4,
      3
    ]
  },
  {
    "from": "白河港",
    "to": "北境要塞",
    "units": [
      33,
      51
    ]
  },
  {
    "from": "赤松村",
    "to": "青石鎮",
    "units": [
      23,
      60
    ]
  },
  {
    "from": "赤松村",
    "to": "白河港",
    "units": [
      3,
      9
    ]
  },
  {
    "from": "赤松村",
    "to": "灰岩城",
    "units": [
      2,
      22
    ]
  },
  {
    "from": "赤松村",
    "to": "北境要塞",
    "units": [
      10,
      48
    ]
  },
  {
    "from": "灰岩城",
    "to": "北境要塞",
    "units": [
      3,
      1
    ]
  },
  {
    "from": "北境要塞",
    "to": "青石鎮",
    "units": [
      6,
      0
    ]
  },
  {
    "from": "北境要塞",
    "to": "白河港",
    "units": [
      1,
      1
    ]
  },
  {
    "from": "北境要塞",
    "to": "灰岩城",
    "units": [
      1,
      1
    ]
  }
]
