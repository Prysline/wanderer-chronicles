# 版本變更紀錄

以下條目保存各次變更當時的實作與受測範圍，並非即時進度表。舊候選 CI 的「未執行 Pages」不代表後續發布驗收未完成；正式部署與結案證據見對應 PR／Actions，現行測試及操作見 README／AGENTS。v0.1.1 A–D 與 v0.2 A–D 為不同開發階段。

## 2026-12-10｜v0.2-D 首批生活需求最小原型
- 新增採集糧食、採集藥草及城鎮工作，各推進一日；採集糧食先取得再消耗當日口糧。城鎮工作依糧食庫存需求及每日共用名額限制，領取抽象城鎮勞動報酬並增加實際市集糧食。保留原交易、委託、戰鬥及玩家休息、治療、糧食消耗。無職業鎖定或新增需求條。
- 活動 NPC 自用糧食獨立於商貨，每日消耗；缺糧時購買，買不到時工作並補給或採集，已有口糧則繼續原職業。保留原自然生產及抽象人口消耗，個體消耗及工作／採集產出另計；不新增 NPC 飢餓死亡。離開帶走自用口糧、休眠凍結、重逢延續。可逆原型參數見 CONFIG。
- 延續 v:2 與 `wanderer_sandbox_v2`；NPC（含休眠）可選 `food` 缺省 0，城鎮可選 `workDay` 缺省未使用，驗證非負整數口糧及工作日範圍。合法 A／B／C 可載入，不改原狀態，D 降版不受支援。測試 fixture 由固定 C 版 `e40cad4d86a6483ce993805d48b65d8e787bc8c2` 實際核心生成，含活動及休眠訪客，非實際玩家存檔。
- [完整候選 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48517579176) 成功：受測 commit `3ae9df778cc34b926e1514d8317d1b43f3a4573e`、遊戲 blob `07f04f88c410eeb2660f65edfd08757aa13cc4a6`。原版隔離回歸明確關閉訪客與生活規則，15 組原版測試及 traces 保留（僅歷史 v0.1.1-D 預期差異）；23 個非法 v:2 匯入拒絕、人物生命週期、原版基準、生活專項、20 個長期情境及貿易觀測、生成一致性與真實離線 Chromium 通過。瀏覽器涵蓋採集、工作、NPC 口糧、重載／匯入實際 C 格式合成存檔、原有戰鬥彈窗及其他操作。
- 五種子各 365 日世界觀測：9,125 城鎮日中糧食空庫存 212、滿庫存 628、五城同日均空 0、NPC 工作 3,238 城鎮日。固定 seed 1 採集維生 90 日存活、期末糧食 94；工作與補給混合 90 日存活、50 次工作、期末 358 G。數據是固定策略觀測，不代表所有玩法、經濟平衡或主觀體驗均通過。未獨立驗證實際玩家存檔、人工試玩或 Pages 發布。[PR #12](https://github.com/Prysline/wanderer-chronicles/pull/12)。

- 試玩回饋修正：常駐 NPC、訪客及人物名冊使用固定操作欄，財產與自用糧食移至近況下方，長文字可換行，避免窄欄關注按鈕擠壓資訊。只修改 UI、CSS、生成檔及瀏覽器測例，不改核心、數值或存檔。[更新後完整候選 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48560505323) 成功，受測 `5944e104df46b8bf14c77e3ea10bfc6881c04e03`、遊戲 blob `971d01d8f13055e3c552f39c743d8bec8e219598`；1280／701／390／320 px 實際 Chromium 欄位檢查、長姓名與大額資產、關注切換及既有完整驗收均通過。使用者修正版實際排版及玩法體感未確認。

- 試玩回饋新增委託倒數：當地與進行中委託顯示剩餘天數，剩一日與今日截止醒目顯示，截止當日有效、隔日逾期，原結算不變。[委託倒數候選 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48562352564) 通過（bedac9d）。
- 活動 NPC 新增藥草消費：每日原行動後依清剿／採集或工作／其他活動分別以 100%／80%／40% 原型機率判定需求，按市價購入並即用一份，有口糧或保留一份口糧預算才可支付；缺貨、資金不足、無需求不消耗。記錄實際購買，不覆蓋原行動。休眠及抵達日不消耗；無新健康、傷勢或存檔欄位，玩家治療與委託規則不變；世界亂數及經濟結果預期改變。
- [最終完整候選 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48563514086) 成功：受測 `bcadff88d9898902be1e5cd6f6a74f4e97e84bf9`、遊戲 blob `0ffb74ec6f21c1469f7f07a303c7f76d19d280f4`。單檔生成、15 組原版隔離回歸及 traces、23 非法 v:2 匯入拒絕、人物生命週期、生活循環與藥草預算／實際價格／庫存結算、20 長期情境、貿易觀測、原版基準與真實 Chromium 全數通過；包含委託倒數及截止日、戰鬥彈窗、生活行動、C 格式合成存檔、四種寬度人物排版及關注切換。
- 最終候選五種子各 365 日觀測（9,125 城鎮日）：藥草滿庫存由修改前 6,097 降至 3,788（66.8%→41.5%），空庫存 7→18，NPC 消耗 1,773 份；糧食滿庫存 628→902、空庫存 212→114，兩商品均無五城同日全空，NPC 工作 2,788 城鎮日。固定 seed 1 採集策略 90 日存活、期末糧食 94；工作混合策略 90 日存活、53 次工作、347 G。前述初版數據保留為歷史觀測；仍有藥草飽和，不代表最終平衡。實際玩家存檔及完整玩法體感未獨立驗證；本次候選不含 Pages 發布驗收。

## 2026-12-10｜共用戰鬥彈窗（v0.2-C 介面微調）
- 移動遇襲與主動討伐共用置中小視窗，依既有 `battle.hunt` 區分標題及提示；顯示雙方體力，保留攻擊、藥草、逃跑，戰鬥結束自動消失，重載或匯入戰鬥中存檔恢復對應彈窗。只改 UI、CSS、生成 HTML 及瀏覽器驗收，不改世界／戰鬥運算、機率、數值、亂數或 v:2 存檔及儲存鍵；無新依賴。
- [核心候選 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48478530086) 成功：受測 commit `96119bc97e9ab79c60f657d248a27417a82c3531`、遊戲 blob `23b8a5b5217bfb3a0251a4b6f8a800566da57aa7`；生成一致性、原版隔離回歸、存檔、人物生命週期及原版基準保護通過。真實離線 Chromium 驗證兩種情境的提示、攻擊、逃跑、重載／匯入、勝利及彈窗消失，另驗證討伐藥草及移動遇襲手機視窗置中。以 main `d12d6ab680beb5643f0df0e84e5ca82e07a71ada` 實際核心作隔離 V8 比對，18 固定種子情境（11 場戰鬥）完整狀態一致。純介面變更採 core-only，本次未重新執行 full 專屬長期經濟模擬、Pages 發布驗收、實際玩家存檔或人工試玩。[PR #11](https://github.com/Prysline/wanderer-chronicles/pull/11)。

## 2026-12-10｜原始碼拆分與單檔生成（v0.2-C 行為不變）
- 將 HTML 外殼、CSS、設定與資料、共用狀態、人物生命週期、世界及玩家運算、UI、存檔與啟動拆分至 `src/`。採無第三方依賴的 `build.cjs`，保留原 classic script 順序，確定性生成根目錄 `index.html`；固定 LF，`--check` 不覆寫產物且拒絕缺失／過期檔案。維持單一 HTML 離線及 Pages 交付。
- 重構基準 `942048e52ad7e7d8d500c7999cafb97be2c9b9de`；重構後遊戲 blob 仍為 `4c3b5e9cd38e2e9da03664ea1a08e4afabf13817`，整份發布 HTML 逐位元組相同。無遊戲規則、數值、UI、亂數順序或 v:2 存檔行為改變。既有相容方向及本機儲存鍵不變。
- 候選與發布 CI 加入生成產物檢查，監控來源、建置腳本及相關換行設定；證據沿用與 scope 判斷同步，原測試仍使用正式生成 HTML。新增實際 Node 建置測試與來源／建置變更 scope 測例。
- [完整候選 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48393447455) 成功：受測 commit `babf65c7c1904b47b5abf91009019b0a04db1b78`；生成一致性、缺失／過期拒絕、重建、CI scope、15 組原版隔離回歸及 traces（僅既有 D 差異）、存檔、人物關注／休眠／重逢／容量、五種子各 365 日生命週期、20 個世界／玩家策略情境、貿易觀測及真實離線 Chromium 均通過，原版基準不變。未另執行實際玩家存檔或人工試玩；此 run 不含 Pages 發布驗收。[PR #10](https://github.com/Prysline/wanderer-chronicles/pull/10)。

## 2026-12-10｜v0.2-C 人物關注、休眠與重逢原型
- 增加常駐人物與當地訪客的關注／解除關注、人物名冊。沿用 10 名常駐 NPC、4 名活動訪客設定上限、3 日活動期限；活動及休眠保留訪客合計上限 20 名，常駐不占名額。滿額拒絕新增訪客關注，解除休眠人物關注前確認永久移除，不自動淘汰。關注不推進遊戲時間、消耗亂數或改變人物行程。
- 關注訪客到期轉休眠，保存唯一 ID、既有財產／貨物、性格、戰鬥成果及離開近況，不補算背景活動；在原有訪客補入流程以時間、道路距離判定重逢資格，共用活動名額，恢復原身份及資產。可調整原型預設：離開 2 日加最短道路距離、合格熟面孔 25% 抽選、重逢沿用 3 日期限。不新增自動保留、其他玩法或調整既有經濟數值。
- 延續 v:2，新增可選 NPC `followed` 與世界 `dormantVisitors` 欄位，無需 A／B 存檔遷移；沿用 `wanderer_sandbox_v2`。C 降版續玩不受支援，舊版可能接受但不理解新增狀態，須先匯出備份。v:1 仍拒絕、不刪原鍵。新增跨活動／休眠 ID 唯一性、保留容量及休眠狀態驗證。
- [完整候選 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48378634501)：受測 commit `af268b88ba492312f34d7f78d44152e25e71dff2`、遊戲 blob `4c3b5e9cd38e2e9da03664ea1a08e4afabf13817`。15 組原版隔離回歸與全部 traces（僅 D 預期差異）、存檔安全、關注／凍結／重逢資格與身份資產延續、容量／移除／非法 C 狀態、可重現續玩、五種子各 365 日訪客測試（未關注時峰值 3 名）、20 個世界／玩家策略情境及當版／A 貿易觀測、真實 Chromium 離線驗收均通過；瀏覽器涵蓋關注、休眠名冊、匯出／讀檔／重啟、解除關注確認及原有玩法。完整模擬不主動關注人物；重逢的核心驗證不代表自然遊玩頻率已驗證。原版基準不變。此 run 未執行 Pages 發布驗收或人工試玩，未取得實際玩家 JSON。[PR #9](https://github.com/Prysline/wanderer-chronicles/pull/9)、[受測 artifacts](https://github.com/Prysline/wanderer-chronicles/actions/runs/48378634501/artifacts/16323791345)。

## 2026-12-09｜CI 驗收範圍分流（v0.2-B 遊戲不變）
- PR 預設 full，核對完整 diff 確認不影響世界／經濟／NPC 運算時才由最新相關 commit 的理由與 Git trailer `CI-Scope: core-only` 選擇核心驗收。新相關提交無 trailer 恢復 full；模擬器、貿易觀測或原版基準變更強制 full；手動候選始終 full。兩種範圍皆保留核心、存檔、訪客、原版基準保護與真實離線瀏覽器，只有 full 加入長期模擬與貿易觀測。相同相關檔案及 scope 才能沿用相應成功證據，無須另維護 PR 標籤。一般文件不觸發的條件限於 CI 監控路徑之外。AGENTS／README 同步；發布 job 不變。
- [候選 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48259847818)：受測 commit `746f70522a3ac74428dd409c6ef41494e8843bc2`，遊戲 blob `902cb4b92fee02a5bba9011c65a182b5245a9f9d`。實際 PR 選 core，範圍選擇測例（含預設 full、文件沿用、新相關提交恢復 full、模擬／基準強制 full、缺少基準）、部署等待測例、原版隔離回歸、存檔、訪客、原版基準比對及 Chromium 離線驗收均通過。長期模擬按 scope 跳過；此 run 未執行 full 長期模擬或 Pages 發布 job，不宣稱本輪重新驗收這兩項。首次 workflow 提交因 shell 字串逸出造成 YAML 損壞，已在同 PR 修正，未影響 main。遊戲、既有功能測試、模擬工具與原版基準不變。[PR #7](https://github.com/Prysline/wanderer-chronicles/pull/7)。

## 2026-12-09｜CI 維護（v0.2-B 遊戲不變）
- Release validation 改為 PR 相關變更觸發候選驗收；同 PR 僅文件變更且已具相同相關檔案的成功證據時沿用。main 相關變更觸發發布驗收，有限等待對應 commit 的 Pages 成功部署，才執行 HTML 一致性及線上 Chromium，不重跑長期模擬。CI 監控路徑以外的一般文件 PR 不觸發；保留手動備援，無排程、自動修復或每階段硬編碼觸發。候選驗收範圍後由上方 CI 分流紀錄調整。AGENTS 與 README 同步操作及範例。
- [PR 事件 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48139692486)：受測 commit `46abc95dec295d0f0cc95279f9f5eadaf9be18ef`、遊戲 blob `902cb4b92fee02a5bba9011c65a182b5245a9f9d`。部署等待助手的模擬成功／失敗／未完成／不同提交／缺少部署案例通過，既有原版隔離回歸、存檔、訪客、20 個模擬情境與真實 Chromium 離線驗收通過。此 run 未執行 main 發布 job；不將模擬 API 測例視為線上部署驗收。遊戲、既有測試及原版基準不變。[PR #6](https://github.com/Prysline/wanderer-chronicles/pull/6)。

## 2026-12-09｜v0.2-B 城鎮臨時訪客原型
- 保留 10 名常駐 NPC 及既有平衡參數；新增可變活動訪客、共用 ID 與期限。時間推進後所在城鎮無訪客時生成一名，原型設定停留 3 日、全世界同時最多 4 名；抵達當日不行動、到期日結算前離開。沿用現有 NPC 交易、採集、巡邏、移動及討伐，已完成世界影響不撤銷。外地旅費、空貨物抵達，退出攜走剩餘資產；不新增玩家直接交易、關注、休眠、重逢或生活需求。新參數與資源模型屬原型驗證方案。
- v:2 增量欄位 visitorUntil；A 的 v:2 可直接載入，不提供轉換流程。A 不接受含活動訪客的 B 存檔；v:1 仍拒絕、不刪舊鍵。UI 顯示所在城鎮訪客與期限，重新載入不刷新。
- [CI 驗收證據](https://github.com/Prysline/wanderer-chronicles/actions/runs/48135580617)：受測 commit `c969472a8a53f22959f4938591842ac204fba4de`、遊戲 blob `902cb4b92fee02a5bba9011c65a182b5245a9f9d`。關閉訪客的測試隔離回歸保留 15 組原版測例及所有固定種子 traces（僅 D 預期差異）；啟用訪客的存檔、19 種非法匯入與新增 6 種非法訪客狀態拒絕、生命週期、死亡日、ID、離線 Chromium、重啟、JSON 匯出匯入、委託與戰鬥均通過。五種子各 365 日生命週期測試中實際峰值 3 名；20 個完整模擬情境及 A/B 貿易觀測完成，原版基準不變。此 run 未執行 Pages 步驟，不包含人工試玩。[Artifacts](https://github.com/Prysline/wanderer-chronicles/actions/runs/48135580617/artifacts/16200693787)。
- 補充觀測（獨立 V8 執行 A/B 實際核心，5 固定種子、玩家留在起始城鎮、無玩家干預各 1,825 日）：末點平均常駐 NPC 財產 A 1293.94G／B 1185.70G，平均藥草庫存 A 29.72／B 29.80（上限 30）；各狀態通過驗證。差異是新活動與亂數流程的綜合結果，不證明訪客解決經濟問題；不改原平衡數值。相關未解決經濟問題保留 BACKLOG。
- [PR #5](https://github.com/Prysline/wanderer-chronicles/pull/5)。

## 2026-12-08｜v0.2-A 角色資料架構重構
- 玩家／NPC 共用 id、name、loc、gold，世界狀態含 player、npcs、nextCharacterId；角色 ID 在同一旅程唯一，同名、移動與重載不改變身份。保留既有 10 名 NPC、專屬欄位、CONFIG／DATA、原玩法及數值。
- 存檔改為 v:2，獨立鍵 `wanderer_sandbox_v2`，不提供 v:1 遷移或相容載入；明示拒絕 v:1，不覆寫或主動刪除舊鍵。保留當版自動存檔、JSON 匯出匯入及驗證。回歸投影只在測試工具，不屬正式遊戲功能。
- [CI 驗收證據](https://github.com/Prysline/wanderer-chronicles/actions/runs/48063479612)：受測 commit `f8f5f896710b3a00608f5a7a85f750f97fe7082e`、遊戲 blob `a2f31088e86931f9a22d634031e15c67632948f8`。15 組原版測例與全部固定種子 traces（僅 D 預期差異）、19 種非法 v:2 拒絕、v:1 拒絕且不刪除舊檔、身份、同版存檔／重啟、模擬及貿易比對、真實 Chromium 離線核心操作均通過；原版基準不變。[Artifacts](https://github.com/Prysline/wanderer-chronicles/actions/runs/48063479612/artifacts/16168494421)。此 run 未執行 Pages 步驟；人工試玩依擁有者決策豁免，舊檔遷移不適用。
- [PR #4](https://github.com/Prysline/wanderer-chronicles/pull/4)；開發過程曾試作舊檔遷移，後依擁有者決策移除，相關測試轉接錯誤亦已修正。先前含遷移的試作及 CI 歷史保留在 [原紀錄](https://github.com/Prysline/wanderer-chronicles/blob/0167a6262c091975d2d86a16471b8595250cab39/CHANGELOG.md)，非本版功能。

## 2026-12-08｜v0.1.1 驗收完成（當時結案紀錄）
- 專案擁有者確認新開局及延續實際 v0.1 舊存檔均已試玩，體感與舊版一致，除已知經濟消費問題外未發現其他問題；私人 JSON 未提供獨立逐欄驗證。結合[CI 通過證據](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056709642)，無已確認阻斷問題。
- 經濟消費及長期財富／商品飽和仍按既有設計延後；不修改遊戲、數值、基準或快照。當時未另建 GitHub Release／標籤；其他裝置／瀏覽器不宣稱全面驗證。
- v0.1.1 完整歷史驗收步驟、CI 嘗試、已解決技術項目與限制，見 [原待辦歸檔](https://github.com/Prysline/wanderer-chronicles/blob/c8fc116cf7d873abaecc1081fdf77eec40942b78/BACKLOG.md)；歷史遊玩／發布說明與部署連結見 [原 README](https://github.com/Prysline/wanderer-chronicles/blob/c8fc116cf7d873abaecc1081fdf77eec40942b78/README.md)。已完成事項不再列入現行待辦。

## 2026-12-08｜v0.1.1 CI 驗收結果（當時候選，歷史）
- [第三輪 Release validation](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056709642) 成功（`bc71c0c`、Chromium 134.0.6998.35、Ubuntu 24.04），遊戲 blob 與 D 相同。15 組原版測試及全部 traces 一致，僅 D 預期差異；兩份合成舊檔及 12 種非法存檔專項通過。真實瀏覽器離線、交易／休息／移動、委託、戰鬥、完整重啟、JSON 匯出匯入與三種非法檔保護均通過。Pages 回應與候選 HTML 完全一致並通過實際操作，[部署成功](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056707839)。
- 前兩輪分別因 Runner／Playwright 不相容、測試 JSON 字串比對逾時而未通過；只修正 CI 環境與測試判定。原版、遊戲規則、基準與快照均未改。當時實際玩家舊檔及人工試玩尚未驗收（後續擁有者已確認，見 v0.1.1 驗收完成紀錄）；其他裝置／瀏覽器未全面驗證，未另建正式 Release，未開始 v0.2-A。

## 2026-12-08｜v0.1.1 CI 驗收補強（候選，歷史）
- 新增候選版 Playwright 驗收與 GitHub Actions 一次性初始觸發／手動重跑入口，原版快照不變。區分 D 預期差異、Pages 內容與瀏覽器操作；CI 尚待執行證據，實際玩家存檔及人工試玩未驗收。

## 2026-12-08｜v0.1.1 正式驗收嘗試（當時候選，歷史）
- 核對 main `6262b63bc506fae82a40224a96ae9f6d10a95871`，遊戲 blob 與 D 已測候選一致；[Pages 部署](https://github.com/Prysline/wanderer-chronicles/actions/runs/47986982023) 成功，未確認網站實際操作。
- Chromium 144.0.7559.96 啟動成功，但離線本機 HTML 導覽仍遭 `ERR_BLOCKED_BY_ADMINISTRATOR` 阻擋；直接 GitHub／Pages 連線 DNS 失敗。既有 browser_smoke.py 預設測原版，未執行或改寫。候選瀏覽器測試、手動循環及實際玩家存檔未驗證；本輪未重跑 Node 測試，D 的程式層證據及預期差異仍照原紀錄。未發現新的已確認回歸，不宣稱正式發行完成。
- 僅同步文件與剩餘驗收步驟；不改遊戲、數值、原基準或測試快照，不啟動 v0.2-A。

## 2026-12-08｜v0.1.1-D 基礎穩定性（候選，非正式發行）
- 修正 v:1 存檔驗證、先渲染再儲存及 NPC 匯入文字轉義，拒絕非法存檔而不替換目前旅程；不更改合法舊存檔格式。
- 原版 15 組測試及固定種子指紋一致；原有非法存檔觀察由接受改為拒絕，故原版嚴格比對有預期差異。新增存檔專項測試：2 原版合成存檔、12 非法匯入、確認／取消、轉義、戰鬥及死亡狀態通過。
- 追加雙商品貿易策略，同五種子 4/5 存活至 90 日，C 與 D 結果一致。使用者實際試玩認為生存容易、NPC 財產正增長與市場價格下滑；保留原數值，後續依實際需求設計商品／貨幣消耗。詳 docs/stability-v0.1.1-d.md。
- 真實瀏覽器驗收仍被環境阻擋，使用者實際存檔未驗證。C 的 PR #2 已合併（9e013d7acf5328fdbc4077871810d200f527e7a1）。

## 2026-12-08｜v0.1.1-C 世界模擬（候選，非正式發行）
- 抽取 updateWorld() 與 advanceWorldDay()；正常 tick 保留原本順序與死亡日提前返回，設定、UI、存檔格式及遊戲規則不變。
- 新增 tests/simulate.cjs（無外部依賴）：執行實際遊戲核心，產出 20 個固定情境的觀測 JSON，純世界 5×1,825 日、三種玩家策略各 5×最多 90 日。完整方法、結果及 D 待觀測項目見 docs/simulation-v0.1.1-c.md。
- 原版 BASELINE MATCH（15 組、4 項觀察、固定種子完整指紋）；四模式 30 日重跑、純世界 JSON 續跑及正常補給世界等價檢查通過。20 個正式情境結束、所檢查不變條件通過；玩家策略死亡視為合法終止，不是程式失效。
- C 未調整數值，未修存檔驗證缺陷，未驗證真實瀏覽器／玩家存檔。B 的 PR #1 已於 2026-12-08 合併至 main（6a600725e1fbbae4fb5d83d4b85b6b3dea78f283）。

## 2026-12-08｜v0.1.1-B 數值與邏輯分離（開發階段紀錄，非正式發行）
- 在單一 HTML 內集中 CONFIG：起始、經濟、世界、生存、委託、戰鬥、成長、NPC、日誌。DATA 保存原城鎮、道路、商品、NPC 類型與名稱；動態狀態 s 和存檔 v:1 維持原樣。
- 主要 UI／紀錄顯示共用參數（旅館費用、糧食消耗、危險度上限、庫存上限、委託上限、聲望及 XP 門檻）；保留原本單位操作與舊存檔邊界判斷。未調整任何平衡值、亂數流程、玩法或 UI 外觀。
- 使用原有 Node 基準腳本分兩批比對，最終 BASELINE MATCH：15 組通過、4 項既有觀察不變；5 種子各 10 步完整狀態指紋與各 30 日補給模擬結果一致。另對同一批行動進行 62 次 VM 產生的 HTML 字串比對（含兩份 A 階段合成存檔載入），全部一致。未新增持久測試或改寫原版基準。
- 本地驗證候選 Git blob SHA：9fb6976eb1f891a86cd0e24ef4438e47cd742438；上傳候選雜湊一致。真實瀏覽器 UI、檔案匯入匯出與實際玩家存檔未驗收；未聲稱全部可調參數組合已驗證。現有存檔驗證問題及世界時間解耦依 BACKLOG 處理，不混入純重構。

## 2026-12-08｜Repo 初始化（v0.1 / v0.1.1-A）
- 原版遊戲以 index.html 發布入口匯入；原始內容不變。
- 完整保留 v0.1.1-A 基準檔案於 baseline/v0.1/。
- 加入輕量開發協議、待辦與 Pages 設定說明。
- 未進行新功能、數值調整或漏洞修正，未重新執行全面測試。
