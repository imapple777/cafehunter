# Café Hunter｜咖啡廳智慧探店系統

本機課堂展示專案：Java 提供 HTML、CSS 與 JavaScript，顧客搜尋店家及候位，店家查看並完成帶位。正式帳號驗證、資料庫、即時定位與跨裝置同步尚未串接。

## 店家資料來源

店名、地址、風格／服務標籤、Google Maps 顯示名稱及超連結，來自組員整理的「Cafe Hunter 店家清單.xlsx」工作表1 A2:D13，共 12 間：未央咖啡店、annyoung cafe、Apricot. 杏、抹 More、costumice cafe、the Second Half、秘氏咖啡、and.room、島、皁咖啡、別所 shelter、about H coffee。

網站保留原始名稱大小寫與標籤文字，僅去除文字前後空白，依「、」拆分標籤；Google Maps 使用 B 欄儲存的實際超連結目標，不以顯示文字代替連結。

地址取自新版 Excel 的 D 欄，顯示於店家清單及詳情。Excel 沒有營業時間、距離或座位數，未提供的資訊請查看各店 Google Maps。所有座位數與候位都是課堂假資料，並非店家現況：每店預設總座位 24 席；未央咖啡店、抹 More、秘氏咖啡、皁咖啡預設模擬客滿，其餘店家預設空位：annyoung cafe 2 席、Apricot. 杏 4 席、costumice cafe 5 席、the Second Half 7 席、and.room 9 席、島 11 席、別所 shelter 13 席、about H coffee 16 席。初始示範候位：未央咖啡店 2 組、抹 More 3 組、秘氏咖啡 4 組，其餘為 0 組。示範顧客也會顯示在店家管理頁，帶位完成後前方組數會減少。

## 在 VS Code 啟動

在包含 src 與 web 的 CafeHunter 資料夾開啟終端機，使用 JDK 21：

```powershell
javac -encoding UTF-8 -d out src/cafehunter/CafeHunterApplication.java
java -cp out cafehunter.CafeHunterApplication
```

開啟 <http://127.0.0.1:8080>。停止伺服器按 Ctrl+C。修改 Java 的網址對應後，必須停止、重新編譯再啟動；只修改 HTML、CSS 或 JS 則重新整理即可。若埠被占用，可執行 `java -cp out cafehunter.CafeHunterApplication 8081`，兩端須一起改用 8081。

## 課堂展示流程

1. 用同一瀏覽器開兩個分頁：顧客端 /login/customer 與店家端 /login/store。請統一使用 127.0.0.1:8080，不要混用 localhost、不同埠、不同瀏覽器或無痕視窗。
2. 店家端點「未央咖啡店」直接進入，不需要輸入帳密。12 間店家皆有獨立座位與候位清單，可從管理頁切換店家。
3. 顧客端輸入測試電子郵件與非空密碼登入。搜尋店名或點選標籤，複選採「任一標籤符合」，並同時符合店名條件。清單順序依 Excel，沒有實際定位。
4. 點選店家可查看標籤、模擬座位及「在 Google Maps 查看店家」連結，地圖另開分頁。
5. 選「未央咖啡店」並輸入 2 位，姓名與電話會從示範會員資料帶入。人數須為正整數，不得超過目前模擬總座位。可從「會員資料」修改測試聯絡資訊，既有候位仍保留登記當時資料。
6. 送出後，候位資料會顯示在未央咖啡店的店家端；其他店家不會收到。顧客可從「我的候位」查看前方等候組數，或取消未完成候位。同一帳號同一店家最多一筆進行中候位。
7. 店家點「標記已聯絡」，顧客端也會更新。模擬客人離席，將空位更新為至少 2 席，再點該筆「已入座」並確認，店家紀錄移入已完成清單，顧客端顯示已入座，空位扣除 2 席。
8. 可用不同測試電子郵件登入建立更多候位，展示前方組數隨取消或完成帶位而更新。不會發送真實電話或簡訊。

## 重置展示資料

顧客頁導覽列、店家管理頁與店家登入選單都有「重置展示資料」。按下後會要求確認，取消不改變任何資料；確認會清除所有 12 間店家的候位中、已完成、已取消紀錄與聯絡標記，並恢復各店預設模擬座位及上述 2／3／4 組示範候位。

重置保留會員姓名、電話、目前登入與真實店家清單。其他分頁會同步更新，目前分頁重新載入；可立即重新登記候位。重置後的紀錄無法從介面復原，因此僅供課堂測試資料使用。

## 儲存與版本

資料保存在此瀏覽器 localStorage 的 cafehunter.classroom.v2；登入狀態使用 sessionStorage，不儲存密碼。不同分頁透過 storage 事件更新，切回分頁也會重新讀取。這不是正式的安全帳號隔離機制。

舊版虛構店家的資料保留在原儲存項目，但不再顯示或匯入新店家，避免錯配。既有會員聯絡資料在首次登入新版本時會沿用。重置不會把舊版候位重新匯回。

## 專案檔案

- src/cafehunter/CafeHunterApplication.java：Java 伺服器與網址對應。
- web/cafe-catalog.js：由 Excel 匯入的唯一店家清單，兩端共同使用。
- web/demo-data.js：會員、各店座位與候位共用操作。
- web/demo-reset.js：重置按鈕、確認、重置後刷新。
- web/customer.html、customer.js、customer.css：顧客端。
- web/store-login.html、store-select.js：店家一鍵登入。
- web/store-dashboard.html、store-dashboard.js、store-dashboard.css：店家管理。
- scripts/import-cafe-catalog.ps1：唯讀解析 Excel 文字及超連結，產生 catalog。來源列數／欄位改變時會要求檢查匯入設定；不會修改 Excel。
- tests/customer-flow.test.mjs：使用 Node.js 執行 `node tests/customer-flow.test.mjs`，涵蓋搜尋、候位限制、兩端同步、地圖連結與重置。
