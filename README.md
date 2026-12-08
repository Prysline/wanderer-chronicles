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

## 目前開發分支（未合併，不是線上遊戲版本）
v0.2-A 為角色資料架構重構，[PR #4](https://github.com/Prysline/wanderer-chronicles/pull/4) 已完成候選實作；[候選 CI](https://github.com/Prysline/wanderer-chronicles/actions/runs/48063479612) 通過（受測 commit `f8f5f89`），待擁有者確認合併。v:2 重新開局，只支援當版存檔；不提供 v:1→v:2 遷移，舊鍵不自動刪除。舊檔遷移不適用，人工試玩已豁免。合併後核對部署並在 main 手動執行 Release validation 驗收新版 Pages，A 結案前不開始 B。

本頁以下遊玩、存檔及測試指令仍適用 main 的 v0.1.1（v:1）；候選版指令見 [開發分支 README](https://github.com/Prysline/wanderer-chronicles/blob/feature/v0.2-a-character-foundation/README.md)。

## 回歸測試
從 Repo 根目錄執行：
```sh
node baseline/v0.1/tests/baseline.cjs index.html
```
比對原始基準，不覆寫原始快照與測試存檔。D 起預期原版非法存檔觀察由接受改為拒絕，因此原基準指令會回報 BASELINE DIFF；其餘狀態指紋與測試結果應一致。另執行 `node tests/save-validation.cjs` 驗證存檔安全。候選結果檔不納入版本控制。

## 正式版本 CI 驗收
使用 [Release validation](https://github.com/Prysline/wanderer-chronicles/actions/workflows/release-validation.yml) 手動 Run workflow（main）；初次建立及兩次 CI 修正曾以限定提交觸發，後續驗收採手動執行，無排程或一般 push 自動驗收。CI 使用 checkout 的 index.html、原版基準及真正 Chromium；比對 Pages 回應內容、離線 UI、存檔與委託／戰鬥。2026-12-08 [CI 驗收通過](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056709642)，測試提交 `bc71c0c`，Chromium 134.0.6998.35／Ubuntu 24.04；專案擁有者另確認新開局及延續實際舊檔均正常，遊玩感受與舊版一致；未取得玩家 JSON 供獨立檢查。亦可在安裝 Playwright／Chromium 後執行 `python tests/browser_acceptance.py offline` 或 `python tests/browser_acceptance.py pages`。測試輸出不納入 Git。

## 世界模擬（開發用）
```sh
node tests/simulate.cjs simulation-results.json
```
使用真實核心規則執行五種子純世界及三種固定玩家策略，輸出 JSON；詳 [C 階段觀測](docs/simulation-v0.1.1-c.md)。生成結果不納入版本控制。工具不修改玩家實際存檔。

補充貿易策略：`node tests/trade-observation.cjs`。詳 [D 階段紀錄](docs/stability-v0.1.1-d.md)。

## 發布方式
GitHub Pages：Deploy from a branch，main / (root)。專案擁有者已確認 Pages 設定完成；2026-12-08 [Pages 部署](https://github.com/Prysline/wanderer-chronicles/actions/runs/47986982023) 對 main 候選提交 `6262b63` 成功。[候選提交 bc71c0c 的 Pages 部署](https://github.com/Prysline/wanderer-chronicles/actions/runs/48056707839) 已成功，且 CI 實際開啟網站並確認回應與候選 HTML 完全一致；專案擁有者試玩確認已補足驗收；[驗收收尾提交 64dcd32 的 Pages 部署](https://github.com/Prysline/wanderer-chronicles/actions/runs/48058811312) 亦成功。未另建 GitHub Release 或標籤。維持單一 HTML 遊戲入口。不需要額外部署 workflow。公開 Repo 不包含私人設計紀錄、憑證或實際玩家存檔；目前未指定開源授權。
