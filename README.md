# T-Rex ML Player

A multilayer preceptron based neural network which learns the T-Rex game coordinated by some learning rules. Demo http://amaneureka.github.io/T-Rex/

## Highest Score
![GamePlay](http://amaneureka.github.io/T-Rex/assets/best-score.jpg)

## 訓練台

直接用瀏覽器打開 `index.html`（雙擊即可，不需要伺服器），遊戲下方是訓練台。

### 三個步驟

訓練台照順序排成三步，目前所在的步驟外框加粗，建議的下一步會標「下一步」。開啟頁面時從 ① 開始。

| 步驟 | 做什麼 |
|---|---|
| **① 我來示範** | 你用空白鍵或 ↑ 玩，每一次起跳和每 50 ms 的地面畫面都會被記錄；撞到前 1 秒的動作會丟掉。選這一步時速度自動切回 1×。示範局的分數只顯示在狀態列，不算進 AI 成績。 |
| **② 用示範資料訓練** | 至少要 10 次跳躍和 30 筆地面畫面；約 60 次跳躍的示範效果就很好。訓練完會顯示跳躍與不跳的判斷準確率。 |
| **③ 請 AI 玩看看** | AI 自己玩，撞到自動重來，下方「AI 成績」記錄最高分和每一局分數。可以開快轉（最高 16×）。 |

「線上學習」（online learning）在下方設定區、「自動存檔」旁邊，**預設關閉**。這時 AI 玩的時候網路固定不動，成績只反映示範訓練的效果，方便比較誰示範得好。勾選後，AI 每次撞到都會用原作者的規則修正網路（空中撞到或地上撞到各有修正方式）。想看原作者的玩法，就跳過 ①②，勾選「線上學習」再按 ③，讓全新的網路從零自學。

### 兩種網路

兩種學法需要不同的輸入格式（實測數據見 `js/ai/features.js` 開頭的註解），所以每個模型都會記住自己的類型，③ 下方會顯示目前使用哪一種：

- 新的或重置後的網路是**自學型**（原版輸入），只靠撞擊規則學。
- 在自學型網路上按「用示範資料訓練」，會訓練一個新的**示範訓練**網路（縮放輸入），訓練成功後才換上（要按兩次確認，想保留原本的請先匯出）。
- 示範訓練的網路可以繼續累積示範、再訓練，會在原本的基礎上繼續學。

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
npm run build:exercise  # 產生課堂練習版：dist/T-Rex-課堂版.zip 和答案 dist/T-Rex-課堂版-答案.md（需要 zip 指令）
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
| `js/synaptic.js` | 神經網路函式庫（已刪除用不到的 LSTM、Liquid、Hopfield）。遊戲用 `setOptimize(false)` 跑這裡的 `Neuron` 程式碼，改了就會生效 |
| `tools/exercise/blanks.js` | 課堂練習要挖空哪幾行、提示、填錯會怎樣（要改題目就改這裡） |
| `tools/build-exercise.js` | 產生練習版壓縮檔和答案 |

## How to Contribute
Feel free to ping and say `Hi ! :D`

## License
Copyright Aman Priyadarshi <aman.eureka@gmail.com>
MIT
