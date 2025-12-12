// Content Script - 在頁面中運行

// 安全地發送消息到 background script
function safeSendMessage(message, callback) {
  try {
    // 檢查擴充功能是否有效
    if (!chrome || !chrome.runtime || !chrome.runtime.id) {
      // 擴充功能已失效，靜默處理
      if (callback) callback({ error: 'Extension context invalidated' });
      return;
    }
    
    chrome.runtime.sendMessage(message, (response) => {
      // 檢查是否有錯誤
      if (chrome.runtime.lastError) {
        const error = chrome.runtime.lastError.message;
        // 對於擴充功能失效錯誤，靜默處理
        if (error.includes('Extension context invalidated') || 
            error.includes('message port closed') ||
            error.includes('Receiving end does not exist')) {
          // 靜默處理，不輸出任何訊息
          if (callback) callback({ error: error });
          return;
        }
        // 其他錯誤才輸出
        console.error('發送消息失敗:', error);
        if (callback) callback({ error: error });
      } else {
        if (callback) callback(response);
      }
    });
  } catch (e) {
    // 捕獲異常，檢查是否為擴充功能失效
    if (e.message && (e.message.includes('Extension context invalidated') || 
                      e.message.includes('message port closed'))) {
      // 靜默處理
      if (callback) callback({ error: e.message });
    } else {
      console.error('發送消息異常:', e);
      if (callback) callback({ error: e.message });
    }
  }
}

// 根據 XPath 獲取元素
function getElementByXPath(xpath) {
  const result = document.evaluate(
    xpath,
    document,
    null,
    XPathResult.FIRST_ORDERED_NODE_TYPE,
    null
  );
  return result.singleNodeValue;
}

// 從字串中擷取考評人員，並拆分為 empid 和 name
function extractPersonnel(text) {
  if (!text) return null;
  
  // 尋找「考評人員：」後面的內容
  const match = text.match(/考評人員[：:]\s*(.+)/);
  if (match && match[1]) {
    const personnelStr = match[1].trim();
    // 拆分人員字串，格式通常是 "0506 黃裕坤" 或 "A0506 黃裕坤" 或 "EMP001 黃裕坤"
    // empid 可能包含數字和英文，後面跟著空格和姓名（name）
    // 匹配：字母數字組合（empid） + 空格 + 姓名（可能包含中英文）
    const parts = personnelStr.match(/^([A-Za-z0-9]+)\s+(.+)$/);
    if (parts && parts.length === 3) {
      return {
        empid: parts[1],
        name: parts[2]
      };
    } else {
      // 如果無法拆分，嘗試其他格式
      // 如果整個字串都是字母數字組合，則只有 empid
      if (/^[A-Za-z0-9]+$/.test(personnelStr)) {
        return {
          empid: personnelStr,
          name: ''
        };
      }
      // 否則假設整個字串是 name
      return {
        empid: '',
        name: personnelStr
      };
    }
  }
  
  return null;
}

// 監聽來自 popup 的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getPersonnelInfo') {
    (async () => {
      try {
        // 讀取 XPath: /html/body/form/legend
        const element = getElementByXPath('/html/body/form/legend');
        
        if (element && element.textContent) {
          const text = String(element.textContent || '').trim();
          const personnel = extractPersonnel(text);
          
          if (personnel) {
            // 解析 legend 文字中的各項資訊
            const planMatch = text.match(/考評規劃名稱：([^|]+)/);
            const formMatch = text.match(/考評表單名稱：([^|]+)/);
            const stageMatch = text.match(/考評階段名稱：([^|]+)/);
            const planName = planMatch ? planMatch[1].trim() : '';
            const formName = formMatch ? formMatch[1].trim() : '';
            const stageName = stageMatch ? stageMatch[1].trim() : '';

            // 獲取當前 URL 和參數
            const currentUrl = window.location.href;
            const urlParams = new URLSearchParams(window.location.search);
            
            // 創建資料物件（只保留 empid, name, EmplpyeePlanStepID）
            const dataEntry = {
              empid: personnel.empid,
              name: personnel.name,
              EmplpyeePlanStepID: urlParams.get('EmplpyeePlanStepID') || null
            };
            
        // 立即儲存到 storage（人員資料）
        try {
          await new Promise((resolve, reject) => {
            safeSendMessage({
              action: 'savePersonnelData',
              data: dataEntry
            }, (response) => {
              if (response && response.error) {
                reject(new Error(response.error));
              } else {
                resolve(response);
              }
            });
          });
          // 同步儲存三個獨立的資料集
          // StartPlanID 對應考評規劃名稱
          const startPlanID = urlParams.get('StartPlanID');
          if (startPlanID) {
            safeSendMessage({
              action: 'savePlanData',
              id: startPlanID,
              name: planName || ''
            }, () => {});
          }
          // StartPlanTimesID 對應考評階段名稱
          const startPlanTimesID = urlParams.get('StartPlanTimesID');
          if (startPlanTimesID) {
            safeSendMessage({
              action: 'saveStageData',
              id: startPlanTimesID,
              name: stageName || ''
            }, () => {});
          }
          // StartFormID 對應考評表單名稱
          const startFormID = urlParams.get('StartFormID');
          if (startFormID) {
            safeSendMessage({
              action: 'saveFormData',
              id: startFormID,
              name: formName || ''
            }, () => {});
          }
        } catch (saveError) {
          console.error('儲存人員資訊失敗:', saveError);
        }
            
            sendResponse({ 
              empid: personnel.empid,
              name: personnel.name,
              saved: true
            });
          } else {
            sendResponse({ 
              personnel: null,
              error: '無法從文字中擷取人員資訊'
            });
          }
        } else {
          sendResponse({ 
            personnel: null,
            error: '無法找到指定的 XPath 元素'
          });
        }
      } catch (e) {
        console.error('讀取人員資訊失敗:', e);
        sendResponse({ 
          personnel: null,
          error: e.message
        });
      }
    })();
    return true; // 保持消息通道開放以支持異步響應
  }
  
  if (request.action === 'exportAllData') {
    // 請求匯出所有儲存的資料
    safeSendMessage({
      action: 'exportAllPersonnelData'
    }, (response) => {
      if (response && response.error) {
        sendResponse({ success: false, error: response.error });
      } else {
        sendResponse(response || { success: false });
      }
    });
    return true;
  }
  
  if (request.action === 'triggerPageLoaded') {
    // 手動觸發頁面載入通知
    notifyPageLoaded();
    sendResponse({ success: true });
    return true;
  }
  
  return true;
});

// 讀取並儲存人員資訊
async function savePersonnelInfo() {
  try {
    // 讀取 XPath: /html/body/form/legend
    const element = getElementByXPath('/html/body/form/legend');
    
    if (element && element.textContent) {
      const text = String(element.textContent || '').trim();
      const personnel = extractPersonnel(text);

      // 解析 legend 文字中的各項資訊
      const planMatch = text.match(/考評規劃名稱：([^|]+)/);
      const formMatch = text.match(/考評表單名稱：([^|]+)/);
      const stageMatch = text.match(/考評階段名稱：([^|]+)/);
      const planName = planMatch ? planMatch[1].trim() : '';
      const formName = formMatch ? formMatch[1].trim() : '';
      const stageName = stageMatch ? stageMatch[1].trim() : '';
      
      if (personnel) {
        // 獲取當前 URL 和參數
        const currentUrl = window.location.href;
        const urlParams = new URLSearchParams(window.location.search);
        
        // 創建資料物件（只保留 empid, name, EmplpyeePlanStepID）
        const dataEntry = {
          empid: personnel.empid,
          name: personnel.name,
          EmplpyeePlanStepID: urlParams.get('EmplpyeePlanStepID') || null
        };
        
        // 立即儲存到 storage
        try {
          await new Promise((resolve, reject) => {
            safeSendMessage({
              action: 'savePersonnelData',
              data: dataEntry
            }, (response) => {
              if (response && response.error) {
                reject(new Error(response.error));
              } else {
                resolve(response);
              }
            });
          });
          // 同步儲存三個獨立的資料集
          const startPlanID = urlParams.get('StartPlanID');
          if (startPlanID) {
            safeSendMessage({
              action: 'savePlanData',
              id: startPlanID,
              name: planName || ''
            }, () => {});
          }
          const startPlanTimesID = urlParams.get('StartPlanTimesID');
          if (startPlanTimesID) {
            safeSendMessage({
              action: 'saveStageData',
              id: startPlanTimesID,
              name: stageName || ''
            }, () => {});
          }
          const startFormID = urlParams.get('StartFormID');
          if (startFormID) {
            safeSendMessage({
              action: 'saveFormData',
              id: startFormID,
              name: formName || ''
            }, () => {});
          }
          console.log('人員資訊已儲存:', dataEntry);
        } catch (saveError) {
          console.error('儲存人員資訊失敗:', saveError);
        }
      }
    }
  } catch (e) {
    console.error('讀取人員資訊失敗:', e);
  }
}

// 當頁面載入完成時，通知 background script
function notifyPageLoaded() {
  // 先檢查擴充功能是否有效
  try {
    if (!chrome.runtime || !chrome.runtime.id) {
      // 擴充功能已失效，靜默返回
      return;
    }
  } catch (e) {
    // 擴充功能已失效，靜默返回
    return;
  }
  
  // 先檢查元素是否已經存在（立即處理）
  const element = getElementByXPath('/html/body/form/legend');
  if (element && element.textContent && String(element.textContent).trim()) {
    // 元素已經存在，立即處理
    (async () => {
      // 先讀取並儲存人員資訊
      await savePersonnelInfo();
      
      // 然後通知 background script 進行自動增減
      safeSendMessage({
        action: 'pageLoaded'
      }, (response) => {
        if (response && response.error) {
          // 如果是擴充功能失效錯誤，只輸出警告，不輸出錯誤
          if (response.error.includes('Extension context invalidated') || 
              response.error.includes('message port closed')) {
            // 靜默處理，不輸出錯誤
          } else {
            console.error('通知頁面載入失敗:', response.error);
          }
        } else {
          console.log('頁面載入通知已發送');
        }
      });
    })();
    return;
  }
  
  // 如果元素還不存在，等待關鍵元素出現
  const checkInterval = setInterval(async () => {
    // 再次檢查擴充功能是否有效
    try {
      if (!chrome.runtime || !chrome.runtime.id) {
        clearInterval(checkInterval);
        return;
      }
    } catch (e) {
      clearInterval(checkInterval);
      return;
    }
    
    const element = getElementByXPath('/html/body/form/legend');
    if (element && element.textContent && String(element.textContent).trim()) {
      clearInterval(checkInterval);
      
      // 先讀取並儲存人員資訊
      await savePersonnelInfo();
      
      // 然後通知 background script 進行自動增減
      safeSendMessage({
        action: 'pageLoaded'
      }, (response) => {
        if (response && response.error) {
          // 如果是擴充功能失效錯誤，只輸出警告，不輸出錯誤
          if (response.error.includes('Extension context invalidated') || 
              response.error.includes('message port closed')) {
            // 靜默處理，不輸出錯誤
          } else {
            console.error('通知頁面載入失敗:', response.error);
          }
        } else {
          console.log('頁面載入通知已發送');
        }
      });
    }
  }, 500);
  
  // 最多等待 10 秒
  setTimeout(() => {
    clearInterval(checkInterval);
  }, 10000);
}

// 監聽頁面載入完成
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    console.log('104考評績效查詢工具已載入');
    // 等待頁面完全載入
    setTimeout(notifyPageLoaded, 1500);
  });
} else {
  console.log('104考評績效查詢工具已載入');
  // 頁面已經載入完成
  setTimeout(notifyPageLoaded, 1500);
}

// 監聽頁面可見性變化（當頁面重新載入時）
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    setTimeout(notifyPageLoaded, 1500);
  }
});

