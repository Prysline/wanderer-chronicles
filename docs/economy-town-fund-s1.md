# v0.4-C｜單一城鎮資金 S1 固定觀測

- 雙帳戶比較基準：`2b74eeaf994f09caa7ac0a7632b2701a19eb733c`；HTML blob `db2e078bb2c2b93a00ddd1c674084f3bbe10ad44`。
- 單一城鎮資金候選：`b9480fb15bc0dde482b8ca3be5c991a570a25570`；HTML blob `c4a1460d282ee0254db47fe39101da352cb1a52a`。
- 原年度／五年診斷資料：`0f01bcd32363bf34a9c041670eebc2aa0d3ad560`；不修改原分支與原觀測。
- 本次範圍為同城資金合併及背景內部產消。既有收支路由的 market/background 標籤指向同一錢包，不再表示獨立餘額。各地原初始資金總額、工資、最大產能、補貨緩衝、工作名額、訪客與公共採購報酬及來源付款規則維持；公共採購原有服務預留條件保留。完整用途預算、地方財富差異及抽象外部收支不在本次範圍。
- 背景商品產消在現有產能、需求／補貨目標與入庫容量下結算，不以同城資金交易限制產量。消費、產出仍計數，兩種內部貨幣流均為零。這是經濟行為差異，不是純重構。
- 新候選的 v:6 測試經濟狀態有 model:town-fund 與每城單一 gold；拒絕雙帳戶模型，不提供正式遷移；公開新開局與儲存仍維持 v:5。

## 技術證據

直接載入同一份生成 HTML 的正式 JS 核心，在 V8 執行更新後 economy-settlement.cjs 的 exercise，共 3053 項斷言通過；此項不等同正式 Node／Chromium CI。五固定種子各90日逐日 valid(s,6)，候選觀測／未插樁完整期末 JSON 一致；兩案 v:5 各種子30日完整期末 JSON 一致；每種子開局貨幣總量相同。另由原種子1第1825日合成檢查點執行兩案後續30日，測試專用轉換只合計同城帳戶、加入模型識別、移除舊 payer 標籤，不重設資產或義務。原雙帳戶狀態直接驗證被新模型拒絕；轉換後重載精確，兩案五城交易淨流量逐城對帳，候選觀測／未插樁完整期末 JSON 一致。此為壓力測試，不是正式存檔遷移或新方案從開局演算五年。

## 自然世界觀測

五種子各90日，合計4500常駐人物日。城內急迫缺糧以分鐘累計，並非全部人物全地點的飢餓時間；低現金與低口糧為每日快照。30日合計急迫缺糧 25290→32474，90日 91994→71224；90日常駐低現金日 3244→3264、低口糧日 2061→1942、生產工作 6824→8796、服務工作 3519→3527、公共運送 157→262。商人城內急迫缺糧 63650→32739、獵人16666→17473、傭兵11678→21012。改善不一致；不能視為最終平衡或各職業生計已解決。

90日末赤松村單一城鎮資金五種子為6／97／126／42／69 G；青石仍持有大量資金。這說明合併消除同城資金分隔，不會自動消除跨城資金沉積或外部收支失衡。

## 原五年末壓力狀態

原青石市場1 G、背景41740 G，總額41741 G；實際 PC 工資報價4 G，同一需求下原模型預留服務工作、新模型預留生產工作，均原額扣款並完整釋放，探測不改變後續演算起點。30日末青石總額42378／42357 G（原／新），兩案均無糧食空庫日；五城候選末點餘額42357／10481／3952／2901／2966 G。依實際交易分類淨額對帳，非推估 gross 流量。沒有出現僅憑合併就解除區域財富集中之證據。

## 重現

於本候選分支的 Repo 根目錄，使用固定版本而非隨分支演進的 HTML。下列命令供 Node 環境重現，記錄實際 V8 觀測結果並不代表已在 Node 執行此命令。

```sh
git show 2b74eeaf994f09caa7ac0a7632b2701a19eb733c:index.html > /tmp/town-fund-base.html
git show b9480fb15bc0dde482b8ca3be5c991a570a25570:index.html > /tmp/town-fund-candidate.html
git show 0f01bcd32363bf34a9c041670eebc2aa0d3ad560:docs/economy-long-horizon-annual.json > /tmp/town-fund-base-annual.json
git show 0f01bcd32363bf34a9c041670eebc2aa0d3ad560:docs/economy-long-horizon-checkpoint-seed-1.json > /tmp/town-fund-checkpoint.json
node tests/economy-town-fund-reference.cjs /tmp/town-fund-candidate.html /tmp/town-fund-base.html /tmp/town-fund-base-annual.json /tmp/town-fund-90d.json 1 42 12345 20261208 4294967295
node tests/economy-town-fund-late-reference.cjs /tmp/town-fund-candidate.html /tmp/town-fund-base.html /tmp/town-fund-checkpoint.json /tmp/town-fund-late.json
```

原始資料：[90日](economy-town-fund-90d.json)、[後期30日](economy-town-fund-late.json)。90日資料含30／90日逐種子及合計；後期資料含完整分類淨變動。原歷史雙帳戶 runner 仍須搭配其指定的歷史 HTML，不能直接套到新模型。

限制：完整候選 Actions／Node／Chromium 未驗收；新模型365／1825日從新開局、額外種子、玩家策略、人工體感及物資完整邊界對帳未在本輪驗收。v:6 未正式啟用。地方經濟特色及收支預算須另行以相同固定對照測試，不以免費資金補滿或任意物資增加解決本次問題。
