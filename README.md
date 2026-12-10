# 旅人紀事｜Wanderer Chronicles

受《俠客遊 IV》啟發的程序化沙盒 RPG 原型。沒有指定英雄或強制主線；透過移動、採集、城鎮工作、交易、委託、戰鬥及 NPC 自主行動，讓世界隨遊戲時間推進。

## 遊玩
- [GitHub Pages 試玩網址](https://prysline.github.io/wanderer-chronicles/)
- 或直接下載並在瀏覽器開啟 `index.html`，不需伺服器、外部資源或 LLM API。
- 本機檔案與網站的存檔空間可能不同，跨環境請以 JSON 匯出／匯入。遊戲版本（如 v0.2-D）與 JSON 的 v 欄位（存檔格式版本）是不同概念；相同 v 不保證雙向相容。
- v0.2-D 延續 v:2，合法 A／B／C 存檔可直接載入，無需重新開局。保留 C 的關注及休眠資料；新增可選 NPC 自用糧食 `food`（未有即視為 0）與城鎮工作紀錄 `workDay`（未有即視為未使用）。沿用本機鍵 `wanderer_sandbox_v2`，不在讀檔時結算口糧或工作。舊版不理解全部新增狀態，不支援 D 降版續玩；即使舊版接受存檔也不保證保留語義。降版前先匯出 D 存檔備份，避免在相同儲存空間以舊版操作或建立新旅程而破壞／取代存檔。
- v:1 不相容，沒有 v:1→v:2 遷移；原 v:1 本機存檔不自動刪除。只匯入自己信任且與目標版本相容的 JSON。

## 本版本內容
v0.2-D 首批生活循環：保留原有 10 名常駐 NPC 及共用角色身份。推進遊戲時間後，玩家所在城鎮沒有訪客時可抵達一名人物；訪客自主行動、移動及影響世界，活動期限到期離開。沿用 3 日停留及全世界活動訪客設定上限 4 名；正常流程每日最多補入一名、到期先退出，抵達日不行動，正常同時最多 3 名。死亡日保留原有世界停止規則。新訪客帶外地旅費、空貨物抵達，普通訪客離開帶走剩餘資產；已完成的世界影響不撤銷。

- 在常駐人物或當地訪客列表選擇「關注」，可在人物名冊查看身份、活動／已離開狀態、最後已知位置與近況。關注不耗時、不控制人物、不延長行程。常駐人物不占名額；保留訪客的活動與休眠身份合計上限 20 名，滿額須自行解除關注。
- 已關注訪客到期轉入休眠，保留 ID、原有財產、貨物、性格、戰鬥成果與離開時近況，不執行離開期間的背景運算。解除活動訪客關注後仍依原期限自然退出；解除休眠人物關注前會提示資料永久移除。已分配 ID 不重用。
- 在既有訪客補入時機，符合離開時間及道路距離資格的休眠人物有機會重逢；原型預設間隔為 2 日加最短道路距離，合格熟面孔抽選機率為 25%，重逢後沿用 3 日活動期限，不發放新旅費或貨物，不保證重逢。重載、UI 操作與關注不觸發免費補入。未新增自動保留、背景模擬或玩家直接與訪客交易。單一 HTML、可完全離線。

- 生活行動：採集糧食（取得後再消耗當日口糧）、採集藥草及城鎮工作各推進一天；可自用或出售採集產物。城鎮工作以當地糧食庫存需求提供每日一個共用名額，報酬由抽象城鎮勞動需求支應，工作產出進入市集，玩家與 NPC 均可占用。市集顯示目前工作是否可用及報酬；沒有需求或名額已用時不能工作。無職業鎖定。
- 活動 NPC 每日消耗自用糧食，與販售貨物分開。缺糧優先購買，買不到時工作並補給或採集；已有口糧則消耗並維持原職業。離開帶走口糧，休眠時凍結口糧與其他資產，重逢不補發。保留原城鎮自然生產及抽象人口消耗；另計個體消耗、採集及工作供給。未新增 NPC 飢餓死亡或完整貨幣守恆。原型數值及平衡待遊玩觀察。
- 活動 NPC 完成當日行動後，依清剿（100%）、採集／工作（80%）、其他活動（40%）的原型機率產生藥草需求；有庫存且可支付時按當地市價購買並即用一份，無自用口糧時保留一份糧食預算。旅程紀錄顯示消費，不覆蓋原職業行動；休眠及新抵達日不消耗。不新增健康、傷勢或個人藥草庫存欄位。
- 當地及進行中委託顯示截止日與剩餘天數，剩一日及今日截止醒目顯示；截止當日仍可交付，隔日依原規則逾期。人物列表與名冊採固定操作欄及可換行資訊欄。

- 移動途中遇襲與主動討伐共用置中戰鬥小視窗，依情境顯示「遭遇戰」或「討伐戰」及提示；顯示敵我體力，沿用攻擊、使用藥草、逃跑操作。戰鬥結束自動消失，重新載入或匯入戰鬥中存檔時依原狀態顯示。不改戰鬥規則、數值或 v:2 存檔。

- [開發協議與每輪 AI 工作流（開工前必讀）](AGENTS.md)
- [變更紀錄](CHANGELOG.md)
- [待辦與已知問題](BACKLOG.md)
- [原版基準及測試說明](baseline/v0.1/README.md)

## 開發與單檔生成
開發原始碼位於 `src/`：HTML 外殼與 CSS、`config.js`（設定及資料）、`state.js`（共用狀態與時間）、`characters.js`（人物生命週期）、`core.js`（世界及玩家運算）、`ui.js`、`storage.js`（存檔及啟動）。維持原生 JavaScript 與原 script 執行順序。

從 Repo 根目錄使用 Node.js（CI 使用 22）執行，無需安裝第三方依賴：
```sh
node build.cjs
node build.cjs --check
node tests/build-test.cjs
```
只修改來源，再生成並提交根目錄 `index.html`；不直接修改生成檔。`--check` 比較完整位元組，產物缺失或過期即失敗，不覆寫；建置測試使用暫存目錄驗證重現性、過期拒絕與重建。玩家仍只需單一 HTML，不需 Node.js。

## 回歸測試
先確認 `node build.cjs --check` 通過，再從 Repo 根目錄執行：
```sh
node tests/character-baseline.cjs
```
原版隔離回歸僅在測試 VM 關閉訪客與生活需求規則，透過 v:1 反向投影及測試資料整形重用原始基準；此項隔離比較只有 v0.1.1-D 已記錄的非法存檔拒絕差異可接受；不代表 D 全功能與 v0.1 相同。實際遊戲啟用訪客及生活需求，固定種子世界結果及經濟觀測預期有差異，不要求永久符合原版快照。原版基準與 fixtures 不修改。

另執行 `node tests/save-validation.cjs` 與 `node tests/visitor-lifecycle.cjs`，驗證存檔安全、訪客生命週期、關注／休眠／重逢、身份及資源延續、容量與移除、可重現續玩。另執行 `node tests/life-cycle.cjs` 驗證生活行動、共用工作限制、NPC 口糧及藥草消費、C 合成存檔、五種子各 365 日供需及採集／工作混合策略 90 日。測試結果檔不納入版本控制。

## CI 驗收
[Release validation](https://github.com/Prysline/wanderer-chronicles/actions/workflows/release-validation.yml) 自動區分候選與發布驗收：
- PR 對 main 的遊戲、來源、建置腳本、相關換行設定、tests、原版基準或 CI workflow 變更觸發候選 CI（checkout PR head），檢查生成產物及建置安全，再驗證核心、存檔、身份、離線 Chromium 與原版基準保護。core 仍執行訪客生命週期（五種子各 365 日）、生活循環專項及存檔等功能驗收；預設 full 額外執行 20 情境世界／玩家策略模擬及 A 版與當前版貿易觀測。經開發者核對整個 PR diff、確認不影響相關世界運算時，在最新相關 commit 說明理由並加 Git trailer `CI-Scope: core-only`，只執行核心驗收。此 trailer 是對完整 diff 的人工／AI 審查宣告，並非 CI 自動判斷遊戲邏輯。`tests/simulate.cjs`、`tests/trade-observation.cjs` 或 `baseline/v0.1/**` 變更強制 full；新相關 commit 無 trailer 時恢復 full。未涉及 CI 監控路徑（index.html、src/**、build.cjs、.gitattributes、tests/**、baseline/v0.1/**、release-validation workflow）的一般文件 PR 不觸發；同一 PR 後續僅一般文件歸檔且相關檔案與驗收 scope 不變時，可沿用前一成功候選的對應證據，不重跑整套測試；證據不足時保守補驗（連續文件追加亦可能發生）。
- main 上述相關變更啟動發布驗收，等待該 commit 的 GitHub Pages 部署成功（最多約 6 分鐘），再檢查生成產物、比對線上 HTML 與 checkout 檔案並驗證真實瀏覽器核心操作、存檔；不重跑候選長期模擬。部署失敗、逾時或 HTML 不一致即驗收失敗。
- 手動備援：Run workflow 選目標分支，scope `auto` 在 main 執行 Pages 驗收、其他分支執行完整候選驗收；`candidate` 執行完整候選驗收（手動候選不採 core-only trailer）。無排程或自動修復。

亦可在安裝 Playwright／Chromium 後執行 `python tests/browser_acceptance.py offline`；`python tests/browser_acceptance.py pages` 只適用 checkout 的 HTML 與已部署網站完全一致時。測試輸出不納入 Git。歷史驗收證據見 [CHANGELOG](CHANGELOG.md)，CI／部署實際狀態見 [Actions](https://github.com/Prysline/wanderer-chronicles/actions)。

## 世界模擬（開發用）
```sh
node tests/simulate.cjs simulation-results.json
```
使用真實核心規則執行五種子純世界及三種固定玩家策略，共 20 個情境，包含常駐財產、訪客數及身份／期限快照。詳 [v0.1.1-C 歷史方法](docs/simulation-v0.1.1-c.md)；觀測值可與 v0.2-A 比較，但不是固定相等的回歸目標；既有長期模擬未主動關注人物，C 的休眠及重逢另由訪客生命週期測試驗證。生成結果不納入版本控制。工具不修改玩家實際存檔。

模擬工具短版自我驗證：`node tests/simulate.cjs --verify-only`；補充貿易策略：`node tests/trade-observation.cjs`。詳 [v0.1.1-D 歷史紀錄](docs/stability-v0.1.1-d.md)。

## 發布方式
GitHub Pages：Deploy from a branch，main / (root)。維持單一 HTML 遊戲入口，不需要額外部署 workflow。網站由 main 發布，下載或 checkout 的 HTML 以所在 commit 的版本為準；兩者不一定相同。

公開 Repo 不包含私人設計紀錄、憑證或實際玩家存檔；目前未指定開源授權。
