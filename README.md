# 旅人紀事｜Wanderer Chronicles

受《俠客遊 IV》啟發的程序化沙盒 RPG 原型。沒有指定英雄或強制主線；透過移動、交易、委託、戰鬥及 NPC 自主行動，讓世界隨遊戲時間推進。

## 遊玩
- [GitHub Pages 試玩網址](https://prysline.github.io/wanderer-chronicles/)
- 或直接下載並在瀏覽器開啟 `index.html`，不需伺服器、外部資源或 LLM API。
- 本機檔案與網站的存檔空間可能不同；請從原版匯出自己的 JSON 存檔，再於網站匯入。原型請僅匯入自己信任的存檔。

## 開發狀態
v0.1 原始可玩版已匯入。v0.1.1-A 程式層基準已建立（原有 15 組通過、4 組觀察），當時尚待瀏覽器及玩家存檔驗收。v0.1.1-B 已完成數值與邏輯分離及程式層基準比對，PR #1 已合併至 main；C 已完成獨立世界模擬及觀測，PR #2 已合併；D 已修正存檔驗證並完成基礎經濟評估，保留原數值，PR #3 已合併；v0.1.1 技術驗收及專案擁有者新開局／舊存檔試玩確認完成，具備結案條件；未另建 GitHub Release 或標籤。現有設定集中於 `index.html` 的 CONFIG／DATA；單檔離線方式不變。詳見 CHANGELOG、BACKLOG。

- [開發協議與每輪 AI 工作流（開工前必讀）](AGENTS.md)
- [變更紀錄](CHANGELOG.md)
- [待辦與已知問題](BACKLOG.md)
- [原版基準及測試說明](baseline/v0.1/README.md)

## v0.2-A 開發分支候選（尚未合併）
此分支實作共用角色欄位與 v:2 存檔。舊版 v:1 本機存檔保留，入口明示轉換；匯入原版 JSON 時需確認轉換，原始檔不改寫。新版使用 `wanderer_sandbox_v2`，不覆寫 v:1。本次候選交付時 main 仍為 v0.1.1。[候選 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48062101078) 已通過（受測 commit `c44a88a`）：15 組原版測試與全部固定種子 traces 反向投影一致（僅 D 預期差異）、存檔與 ID 專項、模擬轉接、貿易觀測比對及 Chromium 離線操作。候選尚未合併；新版 Pages、實際玩家舊檔轉換及人工試玩仍待驗收。

## 回歸測試
從 Repo 根目錄執行：
```sh
node tests/character-baseline.cjs
```
候選版透過 v:1 反向投影重用原始基準測例，原版快照與 fixtures 不修改；只有 D 已記錄的非法存檔拒絕差異可接受。另執行 `node tests/save-validation.cjs` 驗證存檔安全。候選結果檔不納入版本控制。

## 正式版本 CI 驗收
使用 [Release validation](https://github.com/Prysline/wanderer-chronicles/actions/workflows/release-validation.yml) 手動 Run workflow（選取目標分支）；v0.2-A 候選及一次轉接修正以限定提交觸發，後續驗收採手動執行，無排程或一般 push 自動驗收。CI 使用 checkout 的 index.html、原版基準及真正 Chromium；開發分支驗證離線候選，main 手動驗收時另比對 Pages 回應內容。2026-12-08 v0.1.1 [歷史 CI 驗收通過](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056709642)，測試提交 `bc71c0c`，Chromium 134.0.6998.35／Ubuntu 24.04；專案擁有者另確認新開局及延續實際舊檔均正常，遊玩感受與舊版一致；未取得玩家 JSON 供獨立檢查。亦可在安裝 Playwright／Chromium 後執行 `python tests/browser_acceptance.py offline` 或 `python tests/browser_acceptance.py pages`。測試輸出不納入 Git。

## 世界模擬（開發用）
```sh
node tests/simulate.cjs simulation-results.json
```
使用真實核心規則執行五種子純世界及三種固定玩家策略，輸出 JSON；詳 [C 階段觀測](docs/simulation-v0.1.1-c.md)。生成結果不納入版本控制。工具不修改玩家實際存檔。

模擬工具短版自我驗證：`node tests/simulate.cjs --verify-only`；補充貿易策略：`node tests/trade-observation.cjs`。詳 [D 階段紀錄](docs/stability-v0.1.1-d.md)。

## 發布方式
GitHub Pages：Deploy from a branch，main / (root)。專案擁有者已確認 Pages 設定完成；2026-12-08 [Pages 部署](https://github.com/Prysline/wanderer-chronicles/actions/runs/47986982023) 對 main 候選提交 `6262b63` 成功。[候選提交 bc71c0c 的 Pages 部署](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056707839) 已成功，且 CI 實際開啟網站並確認回應與候選 HTML 完全一致；專案擁有者試玩確認已補足驗收；[驗收收尾提交 64dcd32 的 Pages 部署](https://github.com/Prysline/wanderer-chronicles/actions/runs/48058811312) 亦成功。未另建 GitHub Release 或標籤。維持單一 HTML 遊戲入口。不需要額外部署 workflow。公開 Repo 不包含私人設計紀錄、憑證或實際玩家存檔；目前未指定開源授權。
