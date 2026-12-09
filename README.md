# 旅人紀事｜Wanderer Chronicles

受《俠客遊 IV》啟發的程序化沙盒 RPG 原型。沒有指定英雄或強制主線；透過移動、交易、委託、戰鬥及 NPC 自主行動，讓世界隨遊戲時間推進。

## 遊玩
- [GitHub Pages 試玩網址](https://prysline.github.io/wanderer-chronicles/)
- 或直接下載並在瀏覽器開啟 `index.html`，不需伺服器、外部資源或 LLM API。
- 本機檔案與網站的存檔空間可能不同；請在相同存檔版本間匯出及匯入 JSON。本版本支援 v:2（`wanderer_sandbox_v2`），可直接讀取 v0.2-A 的 v:2 存檔，無需轉換；包含活動訪客的 v:2 存檔不能由 A 載入，回退舊版前請備份。v:1 不相容，原 v:1 本機存檔不自動刪除。原型請僅匯入自己信任的存檔。

## 本版本內容
v0.2-B：保留原有 10 名常駐 NPC 及共用角色身份。推進遊戲時間後，玩家所在城鎮沒有訪客時可抵達一名新人物；訪客沿用商人、獵人、傭兵的自主行動，可能移動至其他城鎮，活動期限到達後離開地區。城鎮面板顯示當地訪客、ID 及期限，重新載入不會刷新。原型測試設定為 3 日停留、全世界同時最多 4 名（每天至多生成一名；抵達當日不行動、到期日結算前離開）。訪客帶外地旅費與空貨物抵達，離開帶走剩餘資產，已完成的世界影響保留。數值為待驗證的原型設定，不代表正式平衡。單一 HTML、可完全離線。

- [開發協議與每輪 AI 工作流（開工前必讀）](AGENTS.md)
- [變更紀錄](CHANGELOG.md)
- [待辦與已知問題](BACKLOG.md)
- [原版基準及測試說明](baseline/v0.1/README.md)

## 回歸測試
從 Repo 根目錄執行：
```sh
node tests/character-baseline.cjs
```
原版隔離回歸僅在測試 VM 關閉訪客，透過 v:1 反向投影及測試資料整形重用原始基準；只有 D 已記錄的非法存檔拒絕差異可接受。實際遊戲啟用訪客，固定種子世界結果及經濟觀測預期有差異，不要求永久符合原版快照。原版基準與 fixtures 不修改。

另執行 `node tests/save-validation.cjs` 與 `node tests/visitor-lifecycle.cjs`，驗證存檔安全、訪客生命週期、身份、資源退出、可重現續玩與人口上限。測試結果檔不納入版本控制。

## CI 驗收
[Release validation](https://github.com/Prysline/wanderer-chronicles/actions/workflows/release-validation.yml) 自動區分候選與發布驗收：
- PR 對 main 的遊戲、tests、原版基準或 CI workflow 變更觸發候選 CI（checkout PR head），驗證核心、存檔、身份、離線 Chromium 與原版基準保護。預設 full 另執行長期模擬／經濟觀測；經開發者核對整個 PR diff、確認不影響相關世界運算時，在最新相關 commit 說明理由並加 Git trailer `CI-Scope: core-only`，只執行核心驗收。模擬工具或原版基準變更強制 full；新相關 commit 無 trailer 時恢復 full。未涉及 CI 監控路徑（index.html、tests/**、baseline/v0.1/**、release-validation workflow）的一般文件 PR 不觸發；同一 PR 後續僅一般文件歸檔且相關檔案與驗收 scope 不變時，沿用前一成功候選的對應證據，不重跑整套測試。
- main 上述相關變更啟動發布驗收，等待該 commit 的 GitHub Pages 部署成功（最多約 6 分鐘），再比對線上 HTML 與 checkout 檔案並驗證真實瀏覽器核心操作、存檔；不重跑候選長期模擬。部署失敗、逾時或 HTML 不一致即驗收失敗。
- 手動備援：Run workflow 選目標分支，scope `auto` 在 main 執行 Pages 驗收、其他分支執行候選驗收；`candidate` 執行完整候選驗收（手動候選不採 core-only trailer）。無排程或自動修復。

亦可在安裝 Playwright／Chromium 後執行 `python tests/browser_acceptance.py offline` 或 `python tests/browser_acceptance.py pages`。測試輸出不納入 Git。歷史驗收證據見 [CHANGELOG](CHANGELOG.md)，CI／部署實際狀態見 [Actions](https://github.com/Prysline/wanderer-chronicles/actions)。

## 世界模擬（開發用）
```sh
node tests/simulate.cjs simulation-results.json
```
使用真實核心規則執行五種子純世界及三種固定玩家策略，共 20 個情境，包含常駐財產、訪客數及身份／期限快照。詳 [C 階段歷史方法](docs/simulation-v0.1.1-c.md)；B 啟用訪客後，觀測值可與 A 比較，但不是固定相等的回歸目標。生成結果不納入版本控制。工具不修改玩家實際存檔。

模擬工具短版自我驗證：`node tests/simulate.cjs --verify-only`；補充貿易策略：`node tests/trade-observation.cjs`。詳 [D 階段紀錄](docs/stability-v0.1.1-d.md)。

## 發布方式
GitHub Pages：Deploy from a branch，main / (root)。維持單一 HTML 遊戲入口，不需要額外部署 workflow。網站由 main 發布，下載或 checkout 的 HTML 以所在 commit 的版本為準；兩者不一定相同。

公開 Repo 不包含私人設計紀錄、憑證或實際玩家存檔；目前未指定開源授權。
