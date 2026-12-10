# 喵之魔法盒 Meowsure

影相就記低屋企嘅化妝品同護膚品；買嘢前搜一搜，就知仲有幾多。by @MCjustina1010

## 功能

| 功能 | 說明 |
|---|---|
| 魔法寶庫（主頁） | 按 彩妝／護膚／身體・頭髮／其他 分組，每個類別顯示件數；30 日內到期用粉紅底標示 |
| 入倉庫 | 影相、連拍、打字、貼圖；AI（Gemini）自動填品牌、名、色號、類別 |
| 背面到期日 | 確認卡「影背面認到期日」：讀印咗嘅到期日或開封後符號（12M） |
| 自動合併 | 品牌 + 名 + 色號 + 類別一樣 → 歸埋同一款，件數 +1 |
| 類別詳情 | 類別 → 款（品牌 + 名）→ 每件（獨立到期日、用完、改名） |
| 尋找倉庫 | 搜「眼線」即見屋企仲有幾多件 + 隨機金句 |
| 任務完成 | 用完嘅寶物，可以撤回 |
| 帳戶 | 4 位 PIN；還原連結 + PIN 換機搵返資料；試錯 8 次鎖 10 分鐘 |
| 離線 | PWA，可加到主畫面；冇網照用，有網自動同步 |

## 結構

```
index.html, css/app.css, manifest.webmanifest, sw.js   PWA 外殼
js/app.js       入口：PIN、路由、入倉流程
js/views.js     主頁、搜尋結果、任務完成
js/sheets.js    確認卡、類別詳情、改資料、設定
js/camera.js    相機（影相／連拍／打字／貼圖）
js/model.js     資料模型（純函數，前後端共用）
js/taxonomy.js  類別、icon
js/store.js     本機快取 + 同步
api/account.js    建立帳戶／登入
api/inventory.js  讀寫庫存（rev 防衝突）
api/identify.js   AI 鑒定
api/_lib/         Redis、PIN/Token、Gemini
```

## 部署（Vercel）

1. GitHub 開 repo，push 呢個 folder
2. Vercel → **Add New… → Project** → 揀個 repo → **Deploy**
3. Vercel project → **Storage** → **Upstash for Redis** → **Connect**（會自動加 `KV_REST_API_URL`／`KV_REST_API_TOKEN`）
4. **Settings → Environment Variables** 加：

| 變數 | 值 |
|---|---|
| `GEMINI_API_KEY` | Google AI Studio 攞嘅 API key |
| `APP_SECRET` | 一串長隨機字（簽 token 用），唔好有引號或空格 |
| `GEMINI_MODEL` | （可選）預設 `gemini-3.5-flash-lite` |

5. **Deployments → Redeploy**
6. 用正式網址（`xxx.vercel.app`），唔好用個別 deployment 網址

## 本機開發

```
npm run dev     # http://localhost:3000（冇 Redis 會用記憶體；MOCK_AI=1 唔使 Gemini key）
npm test        # 單元測試
npm run uat     # Playwright UAT（假相機 + mock AI）
```

每次 deploy 前 bump `sw.js` 入面嘅 `VERSION`。
