# 旅人紀事｜Wanderer Chronicles

受《俠客遊 IV》啟發的程序化沙盒 RPG 原型。沒有指定英雄或強制主線；透過移動、交易、委託、戰鬥及 NPC 自主行動，讓世界隨遊戲時間推進。

## 遊玩
- [GitHub Pages 試玩網址](https://prysline.github.io/wanderer-chronicles/)
- 或直接下載並在瀏覽器開啟 `index.html`，不需伺服器、外部資源或 LLM API。
- 本機檔案與網站的存檔空間可能不同；本版本使用 v:1（`wanderer_sandbox_v1`），可在相同存檔版本間匯出及匯入 JSON。原型請僅匯入自己信任的存檔。

## 本版本內容
v0.1.1：集中 CONFIG／DATA、保留原版玩法與數值，提供獨立世界模擬入口、固定策略測試及 v:1 存檔安全驗證。 單一 HTML、可完全離線。

- [開發協議與每輪 AI 工作流（開工前必讀）](AGENTS.md)
- [變更紀錄](CHANGELOG.md)
- [待辦與已知問題](BACKLOG.md)
- [原版基準及測試說明](baseline/v0.1/README.md)

## 回歸測試
從 Repo 根目錄執行：
```sh
node baseline/v0.1/tests/baseline.cjs index.html
```
比對原始基準，不覆寫原始快照與測試存檔。D 起預期原版非法存檔觀察由接受改為拒絕，因此原基準指令會回報 BASELINE DIFF；其餘狀態指紋與測試結果應一致。另執行 `node tests/save-validation.cjs` 驗證存檔安全。候選結果檔不納入版本控制。

## CI 驗收
使用 [Release validation](https://github.com/Prysline/wanderer-chronicles/actions/workflows/release-validation.yml) 手動 Run workflow（main）。CI 使用 checkout 的 index.html、原版基準與真實 Chromium，驗證核心 UI、離線、自動存檔、重啟、匯出匯入及委託／戰鬥；main 的發布驗收另比對 Pages 回應與受測 HTML。部署成功後再執行 Pages 驗收。無排程或一般 push 自動驗收。

亦可在安裝 Playwright／Chromium 後執行 `python tests/browser_acceptance.py offline` 或 `python tests/browser_acceptance.py pages`。測試輸出不納入 Git。歷史驗收證據見 [CHANGELOG](CHANGELOG.md)，CI／部署實際狀態見 [Actions](https://github.com/Prysline/wanderer-chronicles/actions)。

## 世界模擬（開發用）
```sh
node tests/simulate.cjs simulation-results.json
```
使用真實核心規則執行五種子純世界及三種固定玩家策略，輸出 JSON；詳 [C 階段觀測](docs/simulation-v0.1.1-c.md)。生成結果不納入版本控制。工具不修改玩家實際存檔。

補充貿易策略：`node tests/trade-observation.cjs`。詳 [D 階段紀錄](docs/stability-v0.1.1-d.md)。

## 發布方式
GitHub Pages：Deploy from a branch，main / (root)。維持單一 HTML 遊戲入口，不需要額外部署 workflow。網站由 main 發布，下載或 checkout 的 HTML 以所在 commit 的版本為準；兩者不一定相同。

公開 Repo 不包含私人設計紀錄、憑證或實際玩家存檔；目前未指定開源授權。
