# 待辦與已知問題

僅列已確認的問題與當前階段必要工作，不自動開 Issue 或 PR。原始觀察見 baseline/v0.1/README.md。

| 優先級 | 項目 | 處理階段 |
|---|---|---|
| P0（已修正） | 原版存檔驗證接受負庫存、負金額、缺欄位 NPC；先儲存後渲染可能使壞檔持久化 | D 已合併；程式層專項與 CI 的三種非法檔拒絕／持久化保護均通過 |
| P0（測試架構，已完成） | 世界時間推進與玩家生存耦合；死亡日 tick 提前返回 | C 已合併；獨立入口可用，正常死亡日規則維持 |
| P2（原盤點 P1 待判斷） | 交付超過城鎮庫存上限時多餘貨物消失 | 待經濟規則明確 |
| 觀測 | NPC 收入與長期經濟分布；交易與交付不耗時 | C/D 已量測；長期商品飽和、NPC 財產累積，後續設計生活與城鎮實際需求，暫不改數值 |
| v0.1.1 驗收完成（歷史） | 實際玩家舊存檔與人工遊玩體感 | 專案擁有者確認新開局及延續舊檔均試玩，體感與舊版一致；除已知經濟消費問題外無其他問題。未取得私人 JSON 供獨立檢查 |

## v0.1.1 階段紀錄與現行下一步
B：已實作 CONFIG／DATA 分離；兩批既有基準比對通過，最終 15 組測試、4 項觀察及 5 種子完整狀態指紋一致。PR #1 已合併；後續 CI 及專案擁有者試玩已補足驗收。
C：已建立獨立世界入口及固定策略模擬器，20 個正式情境與原版回歸比對完成，PR #2 已合併。
D：依 C 觀測優先評估補給成本、可行貿易策略收益、商品滿庫存及 NPC 金錢增長；既有存檔驗證缺陷隔離修正。詳 [C 觀測紀錄](docs/simulation-v0.1.1-c.md)。D 已完成存檔修正與補充貿易策略（4/5 存活至 90 日），結合使用者試玩回饋暫不改平衡數值。詳 [D 紀錄](docs/stability-v0.1.1-d.md)。PR #3 已合併，正式版本 CI 瀏覽器驗收已通過；專案擁有者已確認舊檔及新開局試玩；不為長期未定玩法提前建立貨幣循環。
v0.1.1 B–D 當時保留原版單位操作（每次交易、採集、每日補給、用藥）及合法 v:1 格式，D 修正非法存檔驗證與匯入替換順序。v0.2-A 保留原單位操作，但依新決策改為 v:2 重新開局，不提供跨版遷移。未來調整單次消耗量、商品類型或城鎮結構時，須另行處理對應規則及當版存檔驗證；跨版相容依擁有者決策。不代表所有 CONFIG／DATA 組合已驗證。
v0.1.1 驗收條件已滿足；v0.2-A 依擁有者新決策移除跨版本遷移，v:2 重新開局，只接受 v:2 存檔。舊檔不刪除；舊檔遷移功能取消、相關驗收不適用；人工試玩豁免。[最新候選 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48063479612) 已通過（`f8f5f89`），原版投影回歸、v:2 存檔／身份、v:1 拒絕、模擬／貿易與離線 Chromium 均通過。[PR #4](https://github.com/Prysline/wanderer-chronicles/pull/4) 尚未合併，待擁有者確認；合併部署後在 main 手動執行 Release validation 驗收新版 Pages，不開始 B。

## v0.1.1 先前本機驗收嘗試（歷史，2026-12-08；CI 結果見下）

- 已核對 main 候選提交 `6262b63bc506fae82a40224a96ae9f6d10a95871`；`index.html` blob `100f5ae30fc5cfdf99b293d98ea5096ac2d109ed` 與 D 已測候選一致。[Pages 部署成功](https://github.com/Prysline/wanderer-chronicles/actions/runs/47986982023)，不等同網站實際可用。
- Chromium 144.0.7559.96 可啟動，但 Playwright 離線環境導覽最小本機 HTML 即回報 `ERR_BLOCKED_BY_ADMINISTRATOR`；直接連線 GitHub／Pages 亦 DNS 失敗。未執行候選版真實瀏覽器測例或重新執行 Node 測試；未取得實際玩家存檔。無新確認的遊戲回歸，不代表不存在缺陷。
- 原 `baseline/v0.1/tests/browser_smoke.py` 寫死 `lunatic_sandbox_v0.1.html`，且輸出在原基準目錄。不得直接當候選版驗收；如重用，複製至獨立暫存測試目錄，改入口為上述候選 `index.html`、保留兩份 fixtures 副本，輸出另存。不改原版或快照。
- 手動驗收：先備份舊旅程 JSON；在獨立瀏覽器設定檔開啟 Pages 與下載的候選 HTML，後者斷網後再開啟。以姓名「基準旅人」、種子 12345 開局，買賣糧食、休息、移動，驗證日期／資源／NPC 更新；另操作運送委託交付、討伐／遭遇戰（攻擊、用藥、逃跑）。重新載入及關閉重開後核對狀態。匯出 JSON、取消匯入、確認匯入兩份合成舊檔及匯回候選自己的 JSON，核對進度與後續行動；以副本測試負金額、負庫存、空 NPC 等非法檔拒絕且原存檔不變。取得玩家實際舊檔後才以其副本驗證，不公開提交。
- 原版嚴格比較預期只在非法存檔觀察 `[true,true,true]` → `[false,false,false]` 不同，其餘 results／traces 應一致；使用 `node tests/save-validation.cjs` 檢查 D 的專項結果，不重建原快照。完成上述必要驗收前仍為候選版；不開始 v0.2-A。

## v0.1.1 CI 驗收補強（歷史）

已新增獨立候選版瀏覽器驗收入口及 Release validation workflow，建立及兩次修正時曾以限定提交觸發，後續採手動執行；不修改遊戲及原版基準。已取得 CI 證據，詳下。

### CI 驗收結果（2026-12-08，當時狀態）

- [第一次 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056241787)：Node 回歸及存檔專項通過；Ubuntu 26.04 不支援所選 Playwright，瀏覽器未執行。
- [第二次 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056397246)：固定 Ubuntu 24.04，Chromium 安裝成功，離線開局／交易／移動／重新載入與完整重啟通過；匯入比對逾時。修正測試為完整 JSON 結構及持久化比對，不依賴鍵序或 Playwright 參數序列化，遊戲不變。
- [第三次 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056709642)：success；`bc71c0cd053fa8726ebf55ea7760ab2be9883fe4`、遊戲 blob `100f5ae30fc5cfdf99b293d98ea5096ac2d109ed`；15 組原版測試及所有 traces 一致，只有 D 預期差異；2 份原版合成檔及 12 種非法匯入專項通過。真實 Chromium 離線開局、買賣休息移動及 NPC 更新、重新載入及完整瀏覽器重啟、JSON 匯出／取消／確認／兩份舊檔／roundtrip、三種非法檔拒絕且原持久化不變、運送委託與戰鬥攻擊用藥逃跑及勝利、Pages 實際操作與候選 HTML 完全一致均通過；基準與遊戲未修改。[Artifacts](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056709642/artifacts/16166750025)。
- [Pages 部署](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056707839) 同提交成功。當時尚缺實際玩家舊存檔及人工試玩回饋，後續已由擁有者試玩確認（見下方驗收收尾）；私人 JSON 未供獨立檢查，其他瀏覽器／裝置未全面驗證。不將自動化 UI 測試冒充人工試玩。

## v0.1.1 驗收收尾（2026-12-08）

- 專案擁有者確認新開局與延續 v0.1 實際舊存檔均已試玩，遊玩感受與舊版一致，除先前經濟消費問題外未發現其他問題。此為玩家本人回饋；未取得私人 JSON 供獨立逐欄比對，亦未聲稱所有裝置／瀏覽器或所有存檔均已測試。
- 結合[真實 Chromium CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056709642)及既有 D 證據，無已確認阻斷性問題，具備 v0.1.1 正式結案條件。商品飽和、NPC 財產累積及消費需求仍依既有後續設計處理，不改數值；庫存溢出待規則確認。
- 當時只更新文件，未新增 GitHub Release／標籤、Issue、PR 或開工 v0.2-A；後續狀態見上方現行下一步。
