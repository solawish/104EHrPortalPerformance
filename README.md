# 104考評績效查詢工具 - Chrome 擴充功能

一個專為 104 考評績效系統設計的 Chrome 擴充功能，協助快速查詢與操作考評資料。可自動解析頁面資訊，擷取考評人員與相關規劃、表單、階段名稱，並提供參數調整、歷史記錄查詢、資料匯出與自動遞減等實用功能。

## 功能特點

- 讀取當前分頁 URL 參數，填入 popup 輸入框
- 歷史值下拉：從儲存資料填入 StartPlanID / StartPlanTimesID / StartFormID / EmplpyeePlanStepID
- 直接輸入或使用「+1 / -1」修改四個參數並立即重新載入分頁
- 擷取 legend 文字中的考評人員與規劃/表單/階段名稱，連同 URL 參數存入 `chrome.storage.local`
- 匯出：將已收集的人員紀錄下載成 JSON
- 匯入：從 JSON 檔案匯入人員資料，支援新增與更新（去重邏輯：empid + name + EmplpyeePlanStepID）
- 自動遞減/遞增：在指定分頁上每次載入時自動將 `EmplpyeePlanStepID` 減一或加一並重新載入，可自訂最大次數（預設 500 次），遇到無效值時自動停止

## 安裝步驟

1. 打開 Chrome，前往 `chrome://extensions/`
2. 右上角開啟「開發人員模式」
3. 點擊「載入未封裝項目」，選擇此專案資料夾
4. 擴充功能即會出現在列表

## 使用方法

1. 需先登入104考評績效系統，並點擊擴充功能圖示開啟 popup，點擊按鈕「前往考評績效頁面」前往考評績效頁面
2. 輸入參數，點擊按鈕「確定更新」，會立即重載分頁並重讀資料
3. 可直接輸入或使用「+1 / -1」調整參數，會立即重載分頁並重讀資料
4. 按「重新載入」可重新抓取頁面人員與名稱資訊
5. 按「匯出」下載所有已收集的人員紀錄（JSON）
6. 按「匯入 JSON 檔案」可從 JSON 檔案匯入人員資料（會自動去重，相同 empid + name + EmplpyeePlanStepID 會覆蓋）
7. 「啟動自動遞減/遞增」可在目前分頁開啟自動將 `EmplpyeePlanStepID` 逐次減一或加一並重載
8. 「停止自動增減」可停止目前執行的自動遞減或遞增功能

## 使用注意事項

需要四個參數：StartPlanID、StartPlanTimesID、StartFormID、EmplpyeePlanStepID都填入正確的值，才能正常列出個人的考評績效資料，不然會空白畫面或者詳細資料點擊後空白的情況。

1. 參數名稱說明

| 參數名稱              | 說明           | 範例資料                                         |
|----------------------|----------------|--------------------------------------------------|
| StartPlanID          | 考評規劃名稱    | PDR-2024-2、PDR-2025 ... 等                      |
| StartPlanTimesID     | 考評階段名稱    | 員工自訂目標、主管評核 ...等                      |
| StartFormID          | 考評表單名稱    | PDR-Sr. Specialist、PDR-Specialist ...等          |
| EmplpyeePlanStepID   | 員工編號        | 10138、10139 ... 等                               |

以遠*智慧2025年度考評的主管評核為例，參數填寫方式範例如下：
- StartPlanID：PDR-2025-2，對應的值為38
- StartPlanTimesID：主管評核，對應的值為87
- StartFormID：PDR-Specialist，對應的值為126
- EmplpyeePlanStepID：someone，對應的值為10544

以遠*電收2024年度考評的主管評核為例，參數填寫方式範例如下：
- StartPlanID：PDR-2024，對應的值為35
- StartPlanTimesID：主管評核，對應的值為81
- StartFormID：PDAR-Assistant，對應的值為117
- EmplpyeePlanStepID：someone，對應的值為9364

基本上每個參數都以每年考績做區分，並按照流水號遞增，所以每次考評都會有新的流水號，需自行瀏覽數字找到。

## 檔案結構

```
.
├── manifest.json      # MV3 設定與權限
├── popup.html         # Popup 介面
├── popup.css          # Popup 樣式
├── popup.js           # Popup 邏輯：參數操作、歷史下拉、匯出、自動遞減開關
├── content.js         # Content script：解析 legend、人員/參數存儲、通知頁面載入
├── background.js      # Background：資料存取/去重、匯出下載、自動遞減狀態機
└── README.md          # 說明文件
```

## 權限

- `activeTab`, `tabs`: 讀寫當前標籤頁 URL
- `storage`: 儲存人員與歷史參數資料
- `downloads`: 匯出 JSON 檔案

## 注意事項

- 自動遞減/遞增可自訂最大次數（預設 500 次），或在 `EmplpyeePlanStepID` 無效/缺失時自動停止
- 人員資料儲存格式已簡化，僅保留 `empid`、`name`、`EmplpyeePlanStepID` 三個欄位
- 匯入功能會檢查必要欄位（empid、name、EmplpyeePlanStepID），格式不正確的項目會被跳過
- 本擴充功能僅使用本機 `chrome.storage.local`，無遠端上傳

## 開發說明

- `manifest.json`: 擴充基本資訊、權限、背景服務設定
- `popup.js`: 讀取/修改 URL 參數、歷史選項、匯出/匯入、自動遞減/遞增控制
- `content.js`: 解析頁面 legend，保存人員/規劃/表單/階段資訊並回報頁面載入
- `background.js`: 資料去重與儲存、批次匯出下載、匯入處理、自動遞減/遞增核心邏輯（支援模式切換與可配置最大次數）

## 授權

All With Vibing Coding :D  
此專案為開源專案，可自由使用和修改。

## 免責聲明

本專案僅供學習和研究使用，意在提供閱覽不同同事的考評績效資料，增加自身的學習與參考，貢獻自身能力為公司付出，發揚公司文化，提升公司績效。使用者應自行承擔使用風險，並遵守相關法律法規。