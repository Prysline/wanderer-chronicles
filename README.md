# 旅人紀事｜Wanderer Chronicles

受《俠客遊 IV》啟發的程序化沙盒 RPG 原型。沒有指定英雄或強制主線；透過移動、交易、委託、戰鬥及 NPC 自主行動，讓世界隨遊戲時間推進。

## 遊玩
- [GitHub Pages 試玩網址](https://prysline.github.io/wanderer-chronicles/)
- 或直接下載並在瀏覽器開啟 `index.html`，不需伺服器、外部資源或 LLM API。
- 本機檔案與網站的存檔空間可能不同，跨環境請以 JSON 匯出／匯入。遊戲版本（如 v0.2-B）與 JSON 的 v 欄位（存檔格式版本）是不同概念；相同 v 不保證雙向相容。
- v0.2-B 支援合法 v:2 存檔，可直接讀取 v0.2-A 的 v:2，無需遷移。A、B 共用本機鍵 `wanderer_sandbox_v2`；A 不接受含活動訪客的 B 存檔。降版前先匯出備份：在相同瀏覽器儲存空間開啟 A 後若建立新旅程，可能取代 B 的本機存檔。請勿把降版當成相容載入。
- v:1 不相容，沒有 v:1→v:2 遷移；原 v:1 本機存檔不自動刪除。只匯入自己信任且與目標版本相容的 JSON。

## 本版本內容
v0.2-B：保留原有 10 名常駐 NPC 及共用角色身份。推進遊戲時間後，玩家所在城鎮沒有訪客時可抵達一名新人物；訪客沿用商人、獵人、傭兵的自主行動，可能移動至其他城鎮，活動期限到達後離開地區。城鎮面板顯示當地訪客、ID 及期限，重新載入不會刷新。原型設定為 3 日停留、全世界活動訪客設定上限 4 名。從正常新局出發，每天至多生成一名，抵達當日不行動、到期日結算前離開，因此正常生成流程同時最多 3 名；第 2 日抵達的訪客第 3／4 日行動、第 5 日先離開。死亡日保留既有世界停止規則。4 是設定與存檔驗證上限，不代表正常流程會生成 4 名。訪客帶外地旅費與空貨物抵達，離開帶走剩餘資產，已完成的世界影響保留。數值是已採用並通過相關技術驗收的原型設定，不代表最終平衡或城鎮活力體感已驗證。B 尚無主動關注、休眠、重逢或玩家直接與訪客交易的功能。單一 HTML、可完全離線。

- [開發協議與每輪 AI 工作流（開工前必讀）](AGENTS.md)
- [變更紀錄](CHANGELOG.md)
- [待辦與已知問題](BACKLOG.md)
- [原版基準及測試說明](baseline/v0.1/README.md)

## 回歸測試
從 Repo 根目錄執行：
```sh
node tests/character-baseline.cjs
```
原版隔離回歸僅在測試 VM 關閉訪客，透過 v:1 反向投影及測試資料整形重用原始基準；此項隔離比較只有 v0.1.1-D 已記錄的非法存檔拒絕差異可接受；不代表 B 全功能與 v0.1 相同。實際遊戲啟用訪客，固定種子世界結果及經濟觀測預期有差異，不要求永久符合原版快照。原版基準與 fixtures 不修改。

另執行 `node tests/save-validation.cjs` 與 `node tests/visitor-lifecycle.cjs`，驗證存檔安全、訪客生命週期、身份、資源退出、可重現續玩與人口上限。測試結果檔不納入版本控制。

## CI 驗收
[Release validation](https://github.com/Prysline/wanderer-chronicles/actions/workflows/release-validation.yml) 自動區分候選與發布驗收：
- PR 對 main 的遊戲、tests、原版基準或 CI workflow 變更觸發候選 CI（checkout PR head），驗證核心、存檔、身份、離線 Chromium 與原版基準保護。core 仍執行訪客生命週期（五種子各 365 日）及存檔等功能驗收；預設 full 額外執行 20 情境世界／玩家策略模擬及 A/B 貿易觀測。經開發者核對整個 PR diff、確認不影響相關世界運算時，在最新相關 commit 說明理由並加 Git trailer `CI-Scope: core-only`，只執行核心驗收。此 trailer 是對完整 diff 的人工／AI 審查宣告，並非 CI 自動判斷遊戲邏輯。`tests/simulate.cjs`、`tests/trade-observation.cjs` 或 `baseline/v0.1/**` 變更強制 full；新相關 commit 無 trailer 時恢復 full。未涉及 CI 監控路徑（index.html、tests/**、baseline/v0.1/**、release-validation workflow）的一般文件 PR 不觸發；同一 PR 後續僅一般文件歸檔且相關檔案與驗收 scope 不變時，可沿用前一成功候選的對應證據，不重跑整套測試；證據不足時保守補驗（連續文件追加亦可能發生）。
- main 上述相關變更啟動發布驗收，等待該 commit 的 GitHub Pages 部署成功（最多約 6 分鐘），再比對線上 HTML 與 checkout 檔案並驗證真實瀏覽器核心操作、存檔；不重跑候選長期模擬。部署失敗、逾時或 HTML 不一致即驗收失敗。
- 手動備援：Run workflow 選目標分支，scope `auto` 在 main 執行 Pages 驗收、其他分支執行完整候選驗收；`candidate` 執行完整候選驗收（手動候選不採 core-only trailer）。無排程或自動修復。

亦可在安裝 Playwright／Chromium 後執行 `python tests/browser_acceptance.py offline`；`python tests/browser_acceptance.py pages` 只適用 checkout 的 HTML 與已部署網站完全一致時。測試輸出不納入 Git。歷史驗收證據見 [CHANGELOG](CHANGELOG.md)，CI／部署實際狀態見 [Actions](https://github.com/Prysline/wanderer-chronicles/actions)。

## 世界模擬（開發用）
```sh
node tests/simulate.cjs simulation-results.json
```
使用真實核心規則執行五種子純世界及三種固定玩家策略，共 20 個情境，包含常駐財產、訪客數及身份／期限快照。詳 [v0.1.1-C 歷史方法](docs/simulation-v0.1.1-c.md)；v0.2-B 啟用訪客後，觀測值可與 v0.2-A 比較，但不是固定相等的回歸目標。生成結果不納入版本控制。工具不修改玩家實際存檔。

模擬工具短版自我驗證：`node tests/simulate.cjs --verify-only`；補充貿易策略：`node tests/trade-observation.cjs`。詳 [v0.1.1-D 歷史紀錄](docs/stability-v0.1.1-d.md)。

## 發布方式
GitHub Pages：Deploy from a branch，main / (root)。維持單一 HTML 遊戲入口，不需要額外部署 workflow。網站由 main 發布，下載或 checkout 的 HTML 以所在 commit 的版本為準；兩者不一定相同。

公開 Repo 不包含私人設計紀錄、憑證或實際玩家存檔；目前未指定開源授權。
