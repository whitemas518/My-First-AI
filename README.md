# My First AI｜從 AI 使用者到 AI 理解者

**Learning AI by Training AI. 透過訓練 AI，認識 AI。**

原力覺醒團隊 · 2026 年電機資訊學院專題暨創意構想競賽作品原型。

純前端互動網站：所有模型都以 JavaScript 從零實作，在瀏覽器中真實訓練，不需伺服器，手機掃碼即可使用。

## 四階段實驗室
| 階段 | 實驗室 | 模型 |
|---|---|---|
| 01 學習方式 | 水果分類 / 消費分群 / 道路探索 | 邏輯斯迴歸、K-means、Q-learning |
| 02 神經網路 | 帶傘判斷 | 單一神經元與小型神經網路（含逐步計算與訓練重播） |
| 03 深度學習整合 | 同樣三個問題 | MLP、自編碼器、DQN，與傳統方法並排比較 |
| 04 現代 AI | 下一個字預測 / 偏好回饋 / 概念整理 | n-gram 語言模型、簡易獎勵模型、擴散概念示意 |

每個實驗室：探究流程（提問→預測→控制變因→訓練→比較→解釋）、透明化數據、同步 Python 程式碼判讀、情境提示。另有前測／後測頁（資料存在裝置上，可匯出 CSV）與選配的生成式 AI 助教（需自備 Anthropic API 金鑰）。

線上版：https://whitemas518.github.io/My-First-AI/

## 本機執行
```bash
python3 -m http.server 8000   # 然後開 http://localhost:8000
```

## 部署到 GitHub Pages
把所有檔案放到 repo 根目錄 → Settings → Pages → Deploy from branch → `main` / root。

> 本作品為創意構想之原型，平台功能與教育成效尚待實作驗證。
