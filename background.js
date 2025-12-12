// Background Script - 處理儲存和下載功能

const STORAGE_KEY = 'personnelData';
const PLAN_KEY = 'planData';
const STAGE_KEY = 'stageData';
const FORM_KEY = 'formData';
const AUTO_DECREMENT_KEY = 'autoDecrementEnabled';
const AUTO_DECREMENT_TAB_KEY = 'autoDecrementTabId';
const AUTO_DECREMENT_COUNT_KEY = 'autoDecrementCount';
const AUTO_INCREMENT_KEY = 'autoIncrementEnabled';
const AUTO_INCREMENT_TAB_KEY = 'autoIncrementTabId';
const AUTO_INCREMENT_COUNT_KEY = 'autoIncrementCount';
const AUTO_MAX_COUNT_KEY = 'autoMaxCount';
const AUTO_MODE_KEY = 'autoMode'; // 'decrement' or 'increment'
const AUTO_DEFAULT_MAX_COUNT = 2000;

function saveUniqueEntry(key, id, name) {
  return new Promise((resolve, reject) => {
    if (!id) {
      resolve({ success: true, skipped: true });
      return;
    }
    chrome.storage.local.get([key], (result) => {
      let arr = result[key] || [];
      const idx = arr.findIndex(item => item.id === id);
      if (idx === -1) {
        arr.push({ id, name: name || '' });
      } else {
        // 只補空白：當已有紀錄且名稱為空時，若新名稱有值則覆蓋
        const existing = arr[idx];
        if ((!existing.name || existing.name === '') && name && name !== '') {
          arr[idx] = { id, name };
        } else {
          resolve({ success: true, skipped: true, count: arr.length });
          return;
        }
      }
      chrome.storage.local.set({ [key]: arr }, () => {
        if (chrome.runtime.lastError) {
          reject(chrome.runtime.lastError);
        } else {
          // 通知前端資料已更新
          try {
            chrome.runtime.sendMessage({ action: 'dataUpdated', key, count: arr.length });
          } catch (e) {
            // ignore send errors
          }
          resolve({ success: true, count: arr.length });
        }
      });
    });
  });
}

function getAllEntries(key) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get([key], (result) => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
      } else {
        resolve(result[key] || []);
      }
    });
  });
}

// 儲存人員資料
async function savePersonnelData(dataEntry) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get([STORAGE_KEY], (result) => {
      let dataArray = result[STORAGE_KEY] || [];
      
      // 檢查是否已存在相同的 empid、name、EmplpyeePlanStepID（避免重複）
      const exists = dataArray.some(item => 
        item.empid === dataEntry.empid &&
        item.name === dataEntry.name &&
        item.EmplpyeePlanStepID === dataEntry.EmplpyeePlanStepID
      );
      
      if (!exists) {
        dataArray.push(dataEntry);
        
        chrome.storage.local.set({ [STORAGE_KEY]: dataArray }, () => {
          if (chrome.runtime.lastError) {
            reject(chrome.runtime.lastError);
          } else {
            resolve({ success: true, count: dataArray.length });
          }
        });
      } else {
        resolve({ success: true, count: dataArray.length, skipped: true });
      }
    });
  });
}

// 讀取所有人員資料
async function getAllPersonnelData() {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get([STORAGE_KEY], (result) => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
      } else {
        resolve(result[STORAGE_KEY] || []);
      }
    });
  });
}

// 匯出所有資料為 JSON 檔案
async function exportAllData() {
  try {
    const dataArray = await getAllPersonnelData();
    
    // 創建包含所有資料的 JSON 物件
    const exportData = {
      exportDate: new Date().toISOString(),
      totalRecords: dataArray.length,
      data: dataArray
    };
    
    const jsonString = JSON.stringify(exportData, null, 2);
    const dataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(jsonString);
    
    // 下載檔案
    return new Promise((resolve, reject) => {
      chrome.downloads.download({
        url: dataUrl,
        filename: `personnel_data_${new Date().toISOString().split('T')[0]}.json`,
        saveAs: false
      }, (downloadId) => {
        if (chrome.runtime.lastError) {
          reject(chrome.runtime.lastError);
        } else {
          resolve({ success: true, downloadId: downloadId, count: dataArray.length });
        }
      });
    });
  } catch (e) {
    throw e;
  }
}

// 匯入人員資料
async function importPersonnelData(importDataArray) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get([STORAGE_KEY], (result) => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
        return;
      }
      
      let dataArray = result[STORAGE_KEY] || [];
      let added = 0;
      let updated = 0;
      
      // 處理每個匯入的資料項目
      importDataArray.forEach(importItem => {
        // 檢查是否包含必要的欄位
        if (!importItem.hasOwnProperty('empid') || 
            !importItem.hasOwnProperty('name') || 
            !importItem.hasOwnProperty('EmplpyeePlanStepID')) {
          // 跳過格式不正確的項目
          return;
        }
        
        // 尋找是否已存在相同的 empid, name, EmplpyeePlanStepID
        const existingIndex = dataArray.findIndex(item => 
          item.empid === importItem.empid &&
          item.name === importItem.name &&
          item.EmplpyeePlanStepID === importItem.EmplpyeePlanStepID
        );
        
        if (existingIndex !== -1) {
          // 如果存在，覆蓋
          dataArray[existingIndex] = {
            empid: importItem.empid,
            name: importItem.name,
            EmplpyeePlanStepID: importItem.EmplpyeePlanStepID
          };
          updated++;
        } else {
          // 如果不存在，新增（只保留需要的三個欄位）
          dataArray.push({
            empid: importItem.empid,
            name: importItem.name,
            EmplpyeePlanStepID: importItem.EmplpyeePlanStepID
          });
          added++;
        }
      });
      
      // 儲存更新後的資料
      chrome.storage.local.set({ [STORAGE_KEY]: dataArray }, () => {
        if (chrome.runtime.lastError) {
          reject(chrome.runtime.lastError);
        } else {
          // 通知前端資料已更新
          try {
            chrome.runtime.sendMessage({ action: 'dataUpdated', key: STORAGE_KEY });
          } catch (e) {
            // ignore send errors
          }
          resolve({ 
            success: true, 
            added: added, 
            updated: updated, 
            total: dataArray.length 
          });
        }
      });
    });
  });
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'savePersonnelData') {
    // 儲存人員資料
    savePersonnelData(request.data)
      .then(result => {
        try {
          chrome.runtime.sendMessage({ action: 'dataUpdated', key: STORAGE_KEY });
        } catch (e) {
          // ignore
        }
        sendResponse(result);
      })
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
    return true; // 保持消息通道開放
  }

  if (request.action === 'savePlanData') {
    saveUniqueEntry(PLAN_KEY, request.id, request.name)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === 'saveStageData') {
    saveUniqueEntry(STAGE_KEY, request.id, request.name)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === 'saveFormData') {
    saveUniqueEntry(FORM_KEY, request.id, request.name)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === 'getAllPlanData') {
    getAllEntries(PLAN_KEY)
      .then(data => sendResponse({ success: true, data }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === 'getAllStageData') {
    getAllEntries(STAGE_KEY)
      .then(data => sendResponse({ success: true, data }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === 'getAllFormData') {
    getAllEntries(FORM_KEY)
      .then(data => sendResponse({ success: true, data }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }
  
  if (request.action === 'exportAllPersonnelData') {
    // 匯出所有資料
    exportAllData()
      .then(result => {
        sendResponse(result);
      })
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
    return true; // 保持消息通道開放
  }
  
  if (request.action === 'getAllPersonnelData') {
    // 讀取所有資料（不匯出）
    getAllPersonnelData()
      .then(data => {
        sendResponse({ success: true, data: data, count: data.length });
      })
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
    return true; // 保持消息通道開放
  }
  
  if (request.action === 'importPersonnelData') {
    // 匯入人員資料
    importPersonnelData(request.data)
      .then(result => {
        sendResponse(result);
      })
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
    return true; // 保持消息通道開放
  }
  
  if (request.action === 'downloadJSON') {
    // 保留舊的下載功能（向後兼容）
    try {
      const dataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(request.data);
      
      chrome.downloads.download({
        url: dataUrl,
        filename: request.filename || `personnel_${Date.now()}.json`,
        saveAs: false
      }, (downloadId) => {
        if (chrome.runtime.lastError) {
          console.error('下載失敗:', chrome.runtime.lastError);
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse({ success: true, downloadId: downloadId });
        }
      });
    } catch (e) {
      console.error('處理下載請求失敗:', e);
      sendResponse({ success: false, error: e.message });
    }
    
    return true; // 保持消息通道開放
  }
  
  if (request.action === 'startAutoDecrement') {
    // 啟動自動遞減
    const tabId = request.tabId;
    const maxCount = request.maxCount || 500;
    chrome.storage.local.set({ 
      [AUTO_DECREMENT_KEY]: true,
      [AUTO_INCREMENT_KEY]: false,
      [AUTO_DECREMENT_TAB_KEY]: tabId,
      [AUTO_INCREMENT_TAB_KEY]: null,
      [AUTO_DECREMENT_COUNT_KEY]: 0,
      [AUTO_INCREMENT_COUNT_KEY]: 0,
      [AUTO_MAX_COUNT_KEY]: maxCount,
      [AUTO_MODE_KEY]: 'decrement'
    }, () => {
      sendResponse({ success: true });
    });
    return true;
  }
  
  if (request.action === 'startAutoIncrement') {
    // 啟動自動遞增
    const tabId = request.tabId;
    const maxCount = request.maxCount || 500;
    chrome.storage.local.set({ 
      [AUTO_DECREMENT_KEY]: false,
      [AUTO_INCREMENT_KEY]: true,
      [AUTO_DECREMENT_TAB_KEY]: null,
      [AUTO_INCREMENT_TAB_KEY]: tabId,
      [AUTO_DECREMENT_COUNT_KEY]: 0,
      [AUTO_INCREMENT_COUNT_KEY]: 0,
      [AUTO_MAX_COUNT_KEY]: maxCount,
      [AUTO_MODE_KEY]: 'increment'
    }, () => {
      sendResponse({ success: true });
    });
    return true;
  }
  
  if (request.action === 'stopAuto') {
    // 停止自動增減
    chrome.storage.local.set({ 
      [AUTO_DECREMENT_KEY]: false,
      [AUTO_INCREMENT_KEY]: false,
      [AUTO_DECREMENT_TAB_KEY]: null,
      [AUTO_INCREMENT_TAB_KEY]: null,
      [AUTO_DECREMENT_COUNT_KEY]: 0,
      [AUTO_INCREMENT_COUNT_KEY]: 0,
      [AUTO_MODE_KEY]: null
    }, () => {
      sendResponse({ success: true });
    });
    return true;
  }
  
  if (request.action === 'getAutoStatus') {
    // 獲取自動增減狀態
    chrome.storage.local.get([
      AUTO_DECREMENT_KEY, AUTO_INCREMENT_KEY, 
      AUTO_DECREMENT_TAB_KEY, AUTO_INCREMENT_TAB_KEY, 
      AUTO_MAX_COUNT_KEY, AUTO_MODE_KEY,
      AUTO_DECREMENT_COUNT_KEY, AUTO_INCREMENT_COUNT_KEY
    ], (result) => {
      const enabled = (result[AUTO_DECREMENT_KEY] || false) || (result[AUTO_INCREMENT_KEY] || false);
      const tabId = result[AUTO_DECREMENT_TAB_KEY] || result[AUTO_INCREMENT_TAB_KEY] || null;
      const maxCount = result[AUTO_MAX_COUNT_KEY] || 500;
      const mode = result[AUTO_MODE_KEY] || null;
      
      // 獲取當前計數
      let currentCount = 0;
      if (mode === 'decrement') {
        currentCount = result[AUTO_DECREMENT_COUNT_KEY] || 0;
      } else if (mode === 'increment') {
        currentCount = result[AUTO_INCREMENT_COUNT_KEY] || 0;
      }
      
      sendResponse({ 
        enabled: enabled,
        tabId: tabId,
        mode: mode,
        maxCount: maxCount,
        currentCount: currentCount,
        remainingCount: maxCount - currentCount
      });
    });
    return true;
  }
  
  if (request.action === 'pageLoaded') {
    // 頁面載入完成，檢查是否需要自動增減
    chrome.storage.local.get([
      AUTO_DECREMENT_KEY, AUTO_INCREMENT_KEY, 
      AUTO_DECREMENT_TAB_KEY, AUTO_INCREMENT_TAB_KEY, 
      AUTO_DECREMENT_COUNT_KEY, AUTO_INCREMENT_COUNT_KEY,
      AUTO_MAX_COUNT_KEY, AUTO_MODE_KEY
    ], async (result) => {
      const decrementEnabled = result[AUTO_DECREMENT_KEY] || false;
      const incrementEnabled = result[AUTO_INCREMENT_KEY] || false;
      const mode = result[AUTO_MODE_KEY] || null;
      const maxCount = result[AUTO_MAX_COUNT_KEY] || 500;
      
      let enabled = false;
      let tabId = null;
      let currentCount = 0;
      let countKey = null;
      
      if (decrementEnabled && mode === 'decrement') {
        enabled = true;
        tabId = result[AUTO_DECREMENT_TAB_KEY];
        currentCount = result[AUTO_DECREMENT_COUNT_KEY] || 0;
        countKey = AUTO_DECREMENT_COUNT_KEY;
      } else if (incrementEnabled && mode === 'increment') {
        enabled = true;
        tabId = result[AUTO_INCREMENT_TAB_KEY];
        currentCount = result[AUTO_INCREMENT_COUNT_KEY] || 0;
        countKey = AUTO_INCREMENT_COUNT_KEY;
      }
      
      if (enabled && tabId) {
        // 檢查是否達到上限
        if (currentCount >= maxCount) {
          console.log(`已達到自動增減上限 (${maxCount}次)，停止自動增減`);
          chrome.storage.local.set({ 
            [AUTO_DECREMENT_KEY]: false,
            [AUTO_INCREMENT_KEY]: false,
            [AUTO_DECREMENT_TAB_KEY]: null,
            [AUTO_INCREMENT_TAB_KEY]: null,
            [AUTO_DECREMENT_COUNT_KEY]: 0,
            [AUTO_INCREMENT_COUNT_KEY]: 0,
            [AUTO_MODE_KEY]: null
          });
          sendResponse({ success: true, stopped: true, reason: '達到上限' });
          return;
        }
        
        try {
          // 獲取發送消息的標籤頁 ID
          const senderTabId = sender.tab ? sender.tab.id : null;
          
          console.log(`自動${mode === 'decrement' ? '遞減' : '遞增'}檢查:`, { enabled, tabId, senderTabId, currentCount, maxCount });
          
          if (senderTabId === tabId) {
            // 獲取當前標籤頁的 URL
            const tab = await chrome.tabs.get(tabId);
            if (tab && tab.url) {
              const urlObj = new URL(tab.url);
              const currentStepID = urlObj.searchParams.get('EmplpyeePlanStepID');
              
              console.log('當前 EmplpyeePlanStepID:', currentStepID);
              
              if (currentStepID) {
                // 將 EmplpyeePlanStepID 轉換為數字並增減（每次固定增減1）
                const stepIDNum = parseInt(currentStepID, 10);
                if (!isNaN(stepIDNum)) {
                  let newStepID;
                  if (mode === 'decrement') {
                    newStepID = (stepIDNum - 1).toString();
                    if (parseInt(newStepID, 10) < 0) {
                      console.log('EmplpyeePlanStepID 將變為負數，停止自動遞減');
                      chrome.storage.local.set({ 
                        [AUTO_DECREMENT_KEY]: false,
                        [AUTO_DECREMENT_TAB_KEY]: null,
                        [AUTO_DECREMENT_COUNT_KEY]: 0,
                        [AUTO_MODE_KEY]: null
                      });
                      sendResponse({ success: true });
                      return;
                    }
                  } else {
                    newStepID = (stepIDNum + 1).toString();
                  }
                  
                  urlObj.searchParams.set('EmplpyeePlanStepID', newStepID);
                  
                  // 增加計數器
                  const newCount = currentCount + 1;
                  
                  console.log(`更新 EmplpyeePlanStepID: ${currentStepID} -> ${newStepID} (第 ${newCount}/${maxCount} 次)`);
                  
                  // 更新計數器和 URL
                  chrome.storage.local.set({ 
                    [countKey]: newCount
                  }, async () => {
                    // 通知 popup 更新剩餘次數
                    try {
                      chrome.runtime.sendMessage({ action: 'autoCountUpdated' });
                    } catch (e) {
                      // ignore send errors
                    }
                    // 更新 URL 並重新載入
                    await chrome.tabs.update(tabId, { url: urlObj.toString() });
                  });
                } else {
                  // 如果不是數字，停止自動增減
                  console.log('EmplpyeePlanStepID 無效，停止自動增減');
                  chrome.storage.local.set({ 
                    [AUTO_DECREMENT_KEY]: false,
                    [AUTO_INCREMENT_KEY]: false,
                    [AUTO_DECREMENT_TAB_KEY]: null,
                    [AUTO_INCREMENT_TAB_KEY]: null,
                    [AUTO_DECREMENT_COUNT_KEY]: 0,
                    [AUTO_INCREMENT_COUNT_KEY]: 0,
                    [AUTO_MODE_KEY]: null
                  });
                }
              } else {
                // 如果沒有 EmplpyeePlanStepID 參數，停止自動增減
                console.log('沒有 EmplpyeePlanStepID 參數，停止自動增減');
                chrome.storage.local.set({ 
                  [AUTO_DECREMENT_KEY]: false,
                  [AUTO_INCREMENT_KEY]: false,
                  [AUTO_DECREMENT_TAB_KEY]: null,
                  [AUTO_INCREMENT_TAB_KEY]: null,
                  [AUTO_DECREMENT_COUNT_KEY]: 0,
                  [AUTO_INCREMENT_COUNT_KEY]: 0,
                  [AUTO_MODE_KEY]: null
                });
              }
            }
          } else {
            console.log('標籤頁 ID 不匹配，跳過自動增減');
          }
        } catch (e) {
          console.error('自動增減失敗:', e);
        }
      } else {
        console.log('自動增減未啟用或無 tabId');
      }
      sendResponse({ success: true });
    });
    return true;
  }
  
  return true;
});

