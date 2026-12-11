# Café Hunter｜咖啡廳智慧探店系統

線上展示專案：提供顧客搜尋店家、收藏最愛與即時查詢座位；當店內尚有空位時引導直接前往，客滿時則開放線上登記候位，店家端可即時管理席次、現場加單與完成帶位。正式後端資料庫、第三方驗證與即時 GPS 定位尚未串接。

## 店家資料來源
- 店名、地址、風格／服務標籤、Google Maps 顯示名稱及超連結，來自組員整理的「Cafe Hunter 店家清單.xlsx」工作表1 A2:D13，共 12 間：未央咖啡店、annyoung cafe、Apricot. 杏、抹 More、costumice cafe、the Second Half、秘氏咖啡、and.room、島、皁咖啡、別所 shelter、about H coffee。
- 網站保留原始名稱大小寫與標籤文字，僅去除文字前後空白，依「、」拆分標籤；Google Maps 使用 B 欄儲存的實際超連結目標，不以顯示文字代替連結。
- 地址取自新版 Excel 的 D 欄，顯示於店家清單及詳情。Excel 沒有營業時間、距離或座位數，未提供的資訊請查看各店 Google Maps。
- 所有座位數與候位皆為模擬測試資料，並非店家即時現況：
  - 每店預設總座位 **24 席**。
  - **預設客滿店家（0 席空位）**：未央咖啡店、抹 More、秘氏咖啡、皁咖啡。
  - **其餘店家預設空位**：annyoung cafe 2 席、Apricot. 杏 4 席、costumice cafe 5 席、the Second Half 7 席、and.room 9 席、島 11 席、別所 shelter 13 席、about H coffee 16 席。
  - **初始模擬候位**：未央咖啡店 2 組、抹 More 3 組、秘氏咖啡 4 組，其餘為 0 組。

## 線上開啟與本機啟動
- **GitHub Pages 線上版**：直接開啟 `https://imapple777.github.io/cafehunter/web/`（或從根目錄網址自動跳轉至 `/web/`）。
- **本機 Java 伺服器啟動**（於包含 `src` 與 `web` 的 `CafeHunter` 資料夾開啟終端機，使用 JDK 21）：

```bash
javac -encoding UTF-8 -d out src/cafehunter/CafeHunterApplication.java
java -cp out cafehunter.CafeHunterApplication
```

## 系統操作與展示流程
1. **同瀏覽器雙分頁連動**：於同一個瀏覽器開啟兩個分頁，分別進入顧客端（`customer-login.html`）與店家端（`store-login.html`）。請勿混用不同瀏覽器或無痕視窗，以確保 `localStorage` 資料即時同步。
2. **店家端快速登入**：店家登入頁點選「未央咖啡店」即可直接進入管理工作台，無需輸入帳密。12 間店家皆有獨立座位與候位清單，可從工作台頂部切換店家。
3. **顧客端登入與探索篩選**：顧客端輸入測試電子郵件與任意非空密碼登入。支援依店名／地址關鍵字搜尋、「只看目前有空位」勾選，以及風格標籤複選（採**交集篩選**，僅列出同時符合所有已選標籤的店家），並支援點擊卡片愛心收藏至「我的最愛」。
4. **即時座位現況分流（有空位 vs. 客滿）**：
   - **尚有空位（空位 > 0）**：不開放線上預訂佔位，直接顯示目前剩餘席數並提供「立即前往（開啟 Google Maps 導航）」按鈕（另開分頁）。
   - **店內客滿（空位 = 0）**：開放「登記線上候位」表單，使用左右並排的 `−` / `＋` 步進按鈕調整用餐人數（1 人至店家總席數），並自動帶入會員聯絡姓名與電話。
5. **候位送出與狀態同步**：
   - 送出候位後會跳出確認彈窗，顯示登記單號與前方等候組數，可選擇留在原頁或前往「我的候位」查看即時進度（同一帳號於同一店家最多保留一筆進行中候位）。
   - 該筆候位會即時同步至對應店家的管理工作台（其他店家不會收到），顧客也可隨時於憑證頁取消候位。
   - 顧客可於「會員資料」修改預設姓名與手機號碼（儲存後跳出確認提示框），既有候位紀錄仍保留登記當時的聯絡資訊。
6. **店家端工作台管理**：
   - 店家可透過左右 `−` / `＋` 步進按鈕或輸入數字調整總座位與剩餘座位數，按下「更新座位」後才會儲存並同步至顧客端；也可手動新增現場候位客人，或對線上候位顧客點擊「標記已聯絡」。
   - 當客人離席並更新空位（需大於或等於該組人數）後，點擊「已入座」並確認，紀錄會移入已完成清單、自動扣除對應空位，顧客端「我的候位」與前方等候組數也會同步更新。

## 儲存架構與版本
- **資料儲存**：所有店家席次、候位紀錄與會員資料保存於瀏覽器 `localStorage` 的 `cafehunter.classroom.v2`；我的最愛收藏名單依帳號儲存於 `cafehunter.favorites.<account>`；登入狀態使用 `sessionStorage`（不儲存密碼）。
- **跨分頁同步**：透過 `storage` 事件與視窗焦點（`focus`）監聽自動重新讀取最新資料；切換顧客端分頁時亦會自動清除頂部舊提示訊息。

## 專案檔案結構
- `index.html`：根目錄入口，自動導向至 `web/` 頁面。
- `src/cafehunter/CafeHunterApplication.java`：本機 Java 靜態檔案伺服器與路由設定。
- `web/cafe-catalog.js`：由 Excel 匯入的 12 間咖啡廳資料清單，顧客端與店家端共用。
- `web/demo-data.js`：會員資料、各店席次加減與候位狀態管理邏輯。
- `web/customer-login.html`：顧客端登入頁面。
- `web/customer.html`、`web/customer.js`、`web/customer.css`：顧客端探索、收藏、即時席次導航／線上候位與會員資料頁面。
- `web/store-login.html`、`web/store-select.js`：店家端選擇門市一鍵進入工作台頁面。
- `web/store-dashboard.html`、`web/store-dashboard.js`、`web/store-dashboard.css`：店家端座位調整、現場候位登記與叫號帶位管理工作台。
- `scripts/import-cafe-catalog.ps1`：唯讀解析 Excel 文字及超連結並產生 `cafe-catalog.js` 的工具腳本。
- `tests/customer-flow.test.mjs`：Node.js 自動化測試腳本（`node tests/customer-flow.test.mjs`），驗證搜尋、候位限制、兩端同步與地圖連結。
