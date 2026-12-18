# B1 盜匪世界狀態候選首批

> 歷史重現：此報告屬固定候選 `c558c595e610cf458b0c8ecdaa92c7c38e2df75d`。直接 `node tests/...` 指令應在 `git worktree add --detach /tmp/wanderer-history-c558c59 c558c595e610cf458b0c8ecdaa92c7c38e2df75d` 建立的對應工作樹內執行；不得用現版 v6 啟動取代。原數據與當時驗收範圍不變。

固定父提交 `98134bfdd467a0094e5c5c0479de408898f3709a`，保留 S2 與 v5；僅測試入口明確啟用 `initializeBandits(s)`，存檔驗證須明確傳入 `valid(s,6,'bandit-v1')`。正式 v5 啟動與儲存不變。

三個既有場所：洞穴深處（road-0-1）、河岸（road-1-3）、廢棄礦坑（road-3-4）。每處至多一群；初始 50% 形成力量2，每日空據點形成14%、存續群成長14%、力量上限5、損失後兩日不成長、消失七日後才可重新形成；強度非人數。獨立確定性亂數；城鎮及道路威脅由相關群體力量合計、上限5推導。不宣稱參數最終平衡。舊 NPC 城鎮清剿與玩家討伐為過渡介接，沒有實際搜索或前往據點；玩家道路遭遇綁定群體，NPC 避免同時清除已進入玩家戰鬥的群體。NPC 道路遭遇、精細路段活動、完整共同目標與委託及基礎治安工作仍未實作。

本批在 V8 以正式核心執行既有經濟斷言及五種子30日每日合法性／中途重載、v5 五種子30日完整狀態對照。未執行正式 Node／Chromium CI、90日經濟對照或人工試玩。測試入口 `node tests/bandit-world.cjs 30`。

- {"seed":1,"days":30,"townDangerDays":22,"roadDangerDays":11,"activeGroupDays":9,"peakGroups":1,"formed":6,"disbanded":5,"losses":7,"finalFunds":[1914,1205,82,2034,1061]}
- {"seed":42,"days":30,"townDangerDays":24,"roadDangerDays":12,"activeGroupDays":12,"peakGroups":1,"formed":6,"disbanded":5,"losses":8,"finalFunds":[1729,1329,347,1748,1184]}
- {"seed":12345,"days":30,"townDangerDays":42,"roadDangerDays":21,"activeGroupDays":17,"peakGroups":2,"formed":5,"disbanded":5,"losses":9,"finalFunds":[1778,1438,238,1789,974]}
- {"seed":20261208,"days":30,"townDangerDays":126,"roadDangerDays":63,"activeGroupDays":37,"peakGroups":3,"formed":7,"disbanded":4,"losses":9,"finalFunds":[2053,982,213,1896,1073]}
- {"seed":4294967295,"days":30,"townDangerDays":32,"roadDangerDays":16,"activeGroupDays":16,"peakGroups":2,"formed":8,"disbanded":7,"losses":8,"finalFunds":[1968,1214,249,1633,1047]}
