# T-Rex ML Player

A multilayer preceptron based neural network which learns the T-Rex game coordinated by some learning rules. Demo http://amaneureka.github.io/T-Rex/

## Highest Score
![GamePlay](http://amaneureka.github.io/T-Rex/assets/best-score.jpg)

## 訓練台

直接用瀏覽器打開 `index.html`（雙擊即可，不需要伺服器），遊戲下方是訓練台。

### 兩種學法

| 模式 | 怎麼學 | 網路類型 |
|---|---|---|
| **AI 自己學** | 原作者的規則：每次撞到障礙物，就依撞到的方式（空中撞到或地上撞到）修正網路。按空白鍵開始，之後全自動。 | 自學型（原版輸入） |
| **我來示範** | 你用空白鍵或 ↑ 玩，每一次起跳和每 50 ms 的地面畫面都會被記錄；撞到前 1 秒的動作會丟掉。示範局的分數只顯示在狀態列，不算進模型成績。示範夠了之後按「用示範資料訓練」。 | 示範訓練（縮放輸入） |

兩種學法需要不同的輸入格式（實測數據見 `js/ai/features.js` 開頭的註解），所以每個模型都會記住自己的類型：

- 新的或重置後的網路是**自學型**。
- 在自學型網路上按「用示範資料訓練」，會訓練一個新的示範型網路，訓練成功後才換上（要按兩次確認，想保留原本的請先匯出）。
- 示範型網路可以繼續累積示範、再訓練，會在原本的基礎上繼續學。

訓練至少需要 10 次跳躍和 30 筆地面畫面；約 60 次跳躍的示範效果就很好。訓練完切回「AI 自己學」看它玩；若不想讓它再被撞擊規則改動，取消「邊玩邊學」。

### 其他功能

- **速度 1× – 16×**：每一幀多跑幾個正常大小的遊戲步驟，跳躍與碰撞判定和 1× 完全相同。加速時自動靜音。
- **存檔**：「自動存檔」開啟時，每 5 秒內最多存一次（撞到時觸發）、訓練完成後、關閉頁面時都會存到這個瀏覽器的 localStorage。重新打開會自動載入。
- **示範紀錄也會自動存檔**：和模型分開存，同樣由「自動存檔」控制。示範中撞到時（每 5 秒內最多一次）、從示範切回 AI 時、關閉頁面時都會存。最多保留 2 萬筆（約 360 KB）。「清除示範」會一起刪除存檔；「重置」只重置模型，不會刪示範紀錄。
- **匯出／匯入檔案**：把模型存成 `.json` 檔，可以備份或換到別台電腦。匯入的檔案會先檢查格式、網路結構與數值，不合格就拒絕。
- **重置**：換成全新的自學型網路、成績歸零、清除存檔（要按兩次確認）。
- **成績**：最高分、局數、上一局、近 10 局平均，以及最近 60 局的長條圖（滑鼠移上去或用 ← → 鍵檢視每一局，「看各局分數」有文字清單）。

## 開發

```bash
npm install
npm test                # 單元測試（node --test）
npm run test:coverage   # 單元測試 + 覆蓋率門檻 80%
npm run test:e2e        # Playwright 端對端測試
```

E2E 預設使用系統安裝的 Google Chrome。要改用 Playwright 內建的 Chromium：

```bash
npx playwright install chromium
PLAYWRIGHT_CHANNEL= npm run test:e2e
```

程式結構：

| 檔案 | 內容 |
|---|---|
| `js/game.js` | 遊戲本體（加上加速、`onStep` / `onCrash` hook） |
| `js/brain.js` | 控制器：串起網路、遊戲和訓練台 |
| `js/ai/features.js` | 網路看到什麼（最近障礙物、速度）與兩種輸入格式 |
| `js/ai/policy.js` | 輸出轉動作、原作者的撞擊學習規則 |
| `js/ai/demo-recorder.js` | 記錄示範 |
| `js/ai/trainer.js` | 用示範資料訓練 |
| `js/ai/model-store.js` | 存檔、讀檔、匯入檢查 |
| `js/ai/score-stats.js` / `score-chart.js` / `chart-view.js` | 成績統計與圖表 |
| `js/ai/panel.js` | 訓練台介面 |

## How to Contribute
Feel free to ping and say `Hi ! :D`

## License
Copyright Aman Priyadarshi <aman.eureka@gmail.com>
MIT
