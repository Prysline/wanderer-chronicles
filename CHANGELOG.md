# 版本變更紀錄

## 2026-12-08｜v0.2-A 角色架構重構與範圍修正（候選）
- 玩家／NPC 共用 id、name、loc、gold，保留原有專屬欄位；世界狀態包含 player、npcs、nextCharacterId。角色身份不因同名、移動或重載而改變，原 CONFIG／DATA 與遊戲規則不變；[PR #4](https://github.com/Prysline/wanderer-chronicles/pull/4) 未合併。
- 擁有者確認重構階段不保留舊檔遷移、不要求人工試玩。移除 v:1 轉換與相容載入，v:2 重新開局，保留獨立鍵及本版存檔功能，明示拒絕 v:1；舊檔不主動刪除。回歸投影只在測試工具，不屬遊戲功能。首次修正 CI 因測試轉接字串換行語法失敗，修正後 [最新候選 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48063479612) 成功（`f8f5f896710b3a00608f5a7a85f750f97fe7082e`，遊戲 blob `a2f31088e86931f9a22d634031e15c67632948f8`）。15 組原版測例與全部 traces（僅 D 預期差異）、19 種非法 v:2 拒絕、v:1 拒絕且不刪除舊檔、角色身份、同版存檔／重啟、模擬與貿易比對、真實 Chromium 離線核心操作皆通過。原版基準未變。[Artifacts](https://github.com/Prysline/wanderer-chronicles/actions/runs/48063479612/artifacts/16168494421)。未合併，Pages 按設計跳過，合併部署後在 main 手動執行 Release validation；人工試玩豁免，舊檔遷移不適用。

## 2026-12-08｜v0.2-A 角色資料與唯一身份（先前含遷移的候選，歷史）
- 玩家／NPC 共用 id、name、loc、gold，角色 ID 在同一旅程唯一；世界狀態含 player、npcs、nextCharacterId。保留原有玩家與 NPC 專屬欄位、玩法及數值。
- v:1→v:2 明示轉換，保留 v:1 本機鍵與原始 JSON；使用新版獨立鍵。候選測試以 v:1 反向投影原版基準，不覆寫快照。第一輪候選 [CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48061757325) 回歸、存檔與離線瀏覽器均通過；收尾發現模擬工具世界欄位轉接錯置，已修正。[第二輪候選 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48062101078) 成功，受測 commit `c44a88aac1be5fb0373ad8ab290b2b054f106ad2`，遊戲 blob `c88732583eb011d886cebba0f038f5a985cc40a4`。原版 15 組測例、5 種子全部 traces、兩份合成舊檔、20 組非法匯入拒絕、角色身份、原檔保護、v:2 JSON roundtrip、模擬工具重現／續跑與世界等價、貿易觀測 v1/v2 完全一致、真實 Chromium 離線 UI（本機舊檔遷移、重啟、存檔、交易、移動、委託、戰鬥）均通過。原版基準及 CONFIG／DATA 不變。[Artifacts](https://github.com/Prysline/wanderer-chronicles/actions/runs/48062101078/artifacts/16166984585)。
- 開發分支未合併；新版 Pages 步驟因仍部署 v0.1.1 而按設計跳過，合併部署後手動執行 Release validation。實際玩家舊檔及人工試玩尚未驗證；不將合成檔、CI 或 v0.1.1 的玩家回饋當成 v0.2-A 人工驗收。不開始 B。

## 2026-12-08｜v0.1.1 驗收完成（當時結案紀錄）
- 專案擁有者確認新開局及延續實際 v0.1 舊存檔均已試玩，體感與舊版一致，除已知經濟消費問題外未發現其他問題；私人 JSON 未提供獨立逐欄驗證。結合[CI 通過證據](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056709642)，無已確認阻斷問題。
- 經濟消費及長期財富／商品飽和仍按既有設計延後；不修改遊戲、數值、基準或快照。未另建 GitHub Release／標籤，未開始 v0.2-A；其他裝置／瀏覽器不宣稱全面驗證。

## 2026-12-08｜v0.1.1 CI 驗收結果（當時候選，歷史）
- [第三輪 Release validation](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056709642) 成功（`bc71c0c`、Chromium 134.0.6998.35、Ubuntu 24.04），遊戲 blob 與 D 相同。15 組原版測試及全部 traces 一致，僅 D 預期差異；兩份合成舊檔及 12 種非法存檔專項通過。真實瀏覽器離線、交易／休息／移動、委託、戰鬥、完整重啟、JSON 匯出匯入與三種非法檔保護均通過。Pages 回應與候選 HTML 完全一致並通過實際操作，[部署成功](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056707839)。
- 前兩輪分別因 Runner／Playwright 不相容、測試 JSON 字串比對逾時而未通過；只修正 CI 環境與測試判定。原版、遊戲規則、基準與快照均未改。當時實際玩家舊檔及人工試玩尚未驗收（後續擁有者已確認，見上方驗收完成紀錄）；其他裝置／瀏覽器未全面驗證，未另建正式 Release，未開始 v0.2-A。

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
