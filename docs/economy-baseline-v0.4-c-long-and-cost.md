# v0.4-C 經濟固定基準：分段五年及商貨取得成本

歷史技術觀測，非現行玩法。固定核心 `09d34bd5884bbbd3e6fc9f04320f3e37ffa86d27`，HTML blob `27f7bffa13274e7a1b6c2a548ba04913434f5c10`；[原候選 #144](https://github.com/Prysline/wanderer-chronicles/actions/runs/49657220916) 的既有五種子五年快照與本逐項觀測分開。先前七組30日及五組365日見[固定基準](economy-baseline-v0.4-c.md)、[年度補充](economy-baseline-v0.4-c-annual.md)，原報告不覆寫。受測 `38f249b6d58cbbb811d5408578f1baa864186637` 的 [#145](https://github.com/Prysline/wanderer-chronicles/actions/runs/49666302180) 完整成功（包含舊固定基準 Node 7日 smoke），非本次新增 FIFO 及續算入口的驗收證據。

## 五年逐項對帳與續算

[種子42完整原始報告](economy-baseline-v0.4-c-1825d-seed42.json) 在隔離 V8 五個連續365日段完成；保留原本世界與亂數狀態、初始錢包及累計事件報告。連續30日與7+23日的序列化續算，最終完整 JSON 及累計報告相同。不是重新開局拼接，也不是玩家存檔載入或離線補算；僅測試觀測器還原 day getter，不改遊戲核心。每段每日 valid(s)、資產池差額與人物錢包對帳，累計1825/1825日成功，所有追蹤資產池未分類差額為零。五年末47 G、7人<5 G、8人<3口糧，青石糧空745日、赤松藥滿217日、灰岩藥滿733日，與 #144 同種子快照一致；個人委託2發布、1承接、1完成。其餘四組固定種子的新增逐項五年尚無本報告證據；連續五年隔離執行遇工具逾時，不能以既有快照或五組365日替代。

Node 22 重現（完整期限不變；兩種方式擇一）：

```sh
git show 09d34bd5884bbbd3e6fc9f04320f3e37ffa86d27:index.html > /tmp/economy-reference.html
node tests/economy-baseline.cjs /tmp/economy-reference.html 1825 /tmp/seed42.json 42

# 受單次執行時間限制時分段，所有段的總期限固定1825
node tests/economy-baseline.cjs /tmp/economy-reference.html 1825 /tmp/seed42-365.json 42 "" 365
node tests/economy-baseline.cjs /tmp/economy-reference.html 1825 /tmp/seed42-730.json 42 /tmp/seed42-365.json 730
node tests/economy-baseline.cjs /tmp/economy-reference.html 1825 /tmp/seed42-1095.json 42 /tmp/seed42-730.json 1095
node tests/economy-baseline.cjs /tmp/economy-reference.html 1825 /tmp/seed42-1460.json 42 /tmp/seed42-1095.json 1460
node tests/economy-baseline.cjs /tmp/economy-reference.html 1825 /tmp/seed42-1825.json 42 /tmp/seed42-1460.json 1825
```

分段輸出包含 state、report、initialWallets 及 checkpoint 版本、HTML blob、狀態 SHA256；最後一段仍輸出 checkpoint envelope，完整報告位於 report。不要將此檔作遊戲存檔。CI 完整驗收仍使用原45分鐘上限及原全部長期情境；固定基準7日 smoke 追加分段等價斷言與商貨成本7日 smoke。完整驗收產物附固定公開歷史 HTML 與兩個歷史測試 runner，便於不具 Git 連線的 Node 22 環境重現長期測試；不包含私人玩家存檔。未新增觸發器、排程、額外 CI job 或縮減長期策略。

## 商貨及口糧現金取得成本

[五種子90日原始 FIFO 報告](economy-merchant-v0.4-c-fifo-90d.json)；沿用原商貨持有期事件分類，新增觀測用先進先出成本帳，不改正式背包（堆疊物無個體 ID，因此 FIFO 是成本歸屬慣例，不是唯一真實個體取得順序）。追蹤所有 NPC 口糧、糧食商貨及藥草商貨：市場、人物交易、委託實際報酬取得，採集／生成、商貨轉口糧、消耗、售出／轉移、訪客離開，休眠持有保留。取得時按實際支付現金記帳，自採與生成為零現金取得成本，不代表零勞務或機會成本。每名 NPC 數量對帳，全部取得／轉移／消耗／離開／結存的數量與成本帳累計等式均通過。五組90日每日 valid(s) 共450次，種子42有無觀測30日完整狀態一致。舊報告的地方替代價估值仍保留作獨立比較，不重複扣除購糧現金及食用成本。重現：

```sh
node tests/economy-merchant-reference.cjs /tmp/economy-reference.html 90 /tmp/merchant-fifo-90d.json
```

| 種子 | 純售罄樣本 | 食用口糧取得現金 G | 毛利-車資-食用取得成本 G | 正值樣本 | 未完成商貨數量 | 未完成商貨取得成本 G |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 53 | 487 | 61 | 26 | 1 | 2 |
| 42 | 33 | 293 | 84 | 21 | 2 | 10 |
| 12345 | 52 | 413 | 376 | 44 | 2 | 4 |
| 20261208 | 60 | 551 | -171 | 29 | 11 | 29 |
| 4294967295 | 48 | 399 | 120 | 31 | 3 | 5 |
| 合計 | 246 | 2143 | 470 | 151 | 19 | 50 |

合計毛利2933 G、車資320 G、食用口糧取得現金2143 G（398份）；餘470 G，不含機會成本及完整裝備成本。5混合用途結束、11未完成／退出分開，不將期末／退出貨物成本50G認為實現損失或售價。上述為售罄樣本，不可推論所有商旅可維生；現行城市無市場資金，亦未驗證新增資金限制後實際銷路。未更改遊戲、CONFIG、v:5、原版基準或既有歷史報告。
