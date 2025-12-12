// 獲取當前活動標籤頁
async function getCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

// 解析 URL 參數
function parseURLParams(url) {
  const params = {};
  try {
    const urlObj = new URL(url);
    urlObj.searchParams.forEach((value, key) => {
      if (params[key]) {
        // 如果參數已存在，轉換為陣列
        if (Array.isArray(params[key])) {
          params[key].push(value);
        } else {
          params[key] = [params[key], value];
        }
      } else {
        params[key] = value;
      }
    });
  } catch (e) {
    console.error('解析 URL 失敗:', e);
  }
  return params;
}

// 更新 URL 參數
function updateURLParams(url, paramName, paramValue) {
  try {
    const urlObj = new URL(url);
    if (paramValue === '' || paramValue === null) {
      urlObj.searchParams.delete(paramName);
    } else {
      urlObj.searchParams.set(paramName, paramValue);
    }
    return urlObj.toString();
  } catch (e) {
    console.error('更新 URL 失敗:', e);
    return url;
  }
}

// 填充固定參數欄位
function fillParamInputs(params) {
  const paramNames = ['StartPlanID', 'StartPlanTimesID', 'StartFormID', 'EmplpyeePlanStepID'];
  
  paramNames.forEach(paramName => {
    const input = document.getElementById(`param-${paramName}`);
    if (input) {
      const value = params[paramName];
      if (value) {
        input.value = Array.isArray(value) ? value.join(', ') : value;
      } else {
        input.value = '';
      }
    }
  });
}

// 載入指定欄位的下拉式選單歷史值
async function loadParamOptions(paramName) {
  try {
    // 從 background script 獲取所有儲存的資料
    const actionMap = {
      EmplpyeePlanStepID: 'getAllPersonnelData',
      StartPlanID: 'getAllPlanData',
      StartPlanTimesID: 'getAllStageData',
      StartFormID: 'getAllFormData'
    };
    const action = actionMap[paramName] || 'getAllPersonnelData';
    const response = await chrome.runtime.sendMessage({ action });
    if (response && response.success && response.data) {
      // 對於 EmplpyeePlanStepID，需要建立值到 empid 和 name 的映射
      if (paramName === 'EmplpyeePlanStepID') {
        const valueToInfoMap = new Map();
        response.data.forEach(item => {
          const value = item[paramName];
          const empid = item.empid;
          const name = item.name;
          if (value && value !== null && value !== '') {
            // 如果該值還沒有對應的資訊，或者有新的 empid，則更新映射
            if (!valueToInfoMap.has(value) || (empid && empid !== null && empid !== '')) {
              valueToInfoMap.set(value, {
                empid: empid || '',
                name: name || ''
              });
            }
          }
        });
        
        // 填充下拉式選單
        const select = document.getElementById(`select-${paramName}`);
        if (select) {
          // 保留第一個選項（-- 選擇歷史值 --）
          select.innerHTML = '<option value="">-- 選擇歷史值 --</option>';
          
          // 轉換為陣列並按照 empid, name, EmplpyeePlanStepID 排序
          const entries = Array.from(valueToInfoMap.entries()).map(([value, info]) => ({
            value: value,
            empid: info.empid || '',
            name: info.name || ''
          }));
          
          // 輔助函數：將 EmplpyeePlanStepID 轉換為整數進行比較
          const compareStepID = (a, b) => {
            const aNum = parseInt(a.value, 10);
            const bNum = parseInt(b.value, 10);
            // 如果都是有效數字，按數字大小排序
            if (!isNaN(aNum) && !isNaN(bNum)) {
              return aNum - bNum;
            }
            // 如果只有一個是數字，數字排在前面
            if (!isNaN(aNum) && isNaN(bNum)) return -1;
            if (isNaN(aNum) && !isNaN(bNum)) return 1;
            // 如果都不是數字，按字串排序
            return a.value.localeCompare(b.value);
          };
          
          // 按照 empid, name, EmplpyeePlanStepID 排序
          entries.sort((a, b) => {
            // 先比較 empid（如果 empid 為空，則排在後面）
            if (!a.empid && !b.empid) {
              // 如果都沒有 empid，比較 name
              if (!a.name && !b.name) {
                // 如果都沒有 name，按照 value (EmplpyeePlanStepID) 整數排序
                return compareStepID(a, b);
              }
              if (!a.name) return 1; // a 排在後面
              if (!b.name) return -1; // b 排在後面
              // 都有 name，按照 name 排序
              const nameCompare = a.name.localeCompare(b.name);
              if (nameCompare !== 0) return nameCompare;
              // name 相同，按照 value 整數排序
              return compareStepID(a, b);
            }
            if (!a.empid) return 1; // a 排在後面
            if (!b.empid) return -1; // b 排在後面
            // 都有 empid，先按 empid 排序
            const empidCompare = a.empid.localeCompare(b.empid);
            if (empidCompare !== 0) return empidCompare;
            // empid 相同，比較 name
            if (!a.name && !b.name) {
              // 都沒有 name，按照 value 整數排序
              return compareStepID(a, b);
            }
            if (!a.name) return 1; // a 排在後面
            if (!b.name) return -1; // b 排在後面
            // 都有 name，按照 name 排序
            const nameCompare = a.name.localeCompare(b.name);
            if (nameCompare !== 0) return nameCompare;
            // name 也相同，按照 value (EmplpyeePlanStepID) 整數排序
            return compareStepID(a, b);
          });
          
          // 添加選項
          entries.forEach(entry => {
            const option = document.createElement('option');
            option.value = entry.value;
            // 顯示格式：empid - name - EmplpyeePlanStepID
            if (entry.empid && entry.empid !== '') {
              if (entry.name && entry.name !== '') {
                option.textContent = `${entry.empid} - ${entry.name} - ${entry.value}`;
              } else {
                option.textContent = `${entry.empid} - ${entry.value}`;
              }
            } else {
              option.textContent = entry.value;
            }
            select.appendChild(option);
          });
        }
      } else {
        // 其他參數使用獨立資料來源（id, name）
        const valueToDisplayMap = new Map();
        response.data.forEach(item => {
          const value = item.id;
          const displayName = item.name;
          if (value && value !== null && value !== '') {
            if (!valueToDisplayMap.has(value) || (displayName && displayName !== '')) {
              valueToDisplayMap.set(value, displayName || '');
            }
          }
        });
        
        // 填充下拉式選單
        const select = document.getElementById(`select-${paramName}`);
        if (select) {
          // 保留第一個選項（-- 選擇歷史值 --）
          select.innerHTML = '<option value="">-- 選擇歷史值 --</option>';
          
          // 排序並添加選項，顯示「id - name」若有名稱
          Array.from(valueToDisplayMap.entries())
            .sort((a, b) => a[0].localeCompare(b[0]))
            .forEach(([value, displayName]) => {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = displayName && displayName !== '' ? `${value} - ${displayName}` : value;
            select.appendChild(option);
          });
        }
      }
    }
  } catch (e) {
    console.error(`載入 ${paramName} 選項失敗:`, e);
  }
}

// 載入所有參數的下拉式選單歷史值
async function loadAllParamOptions() {
  const paramNames = ['StartPlanID', 'StartPlanTimesID', 'StartFormID', 'EmplpyeePlanStepID'];
  for (const paramName of paramNames) {
    await loadParamOptions(paramName);
  }
}

// 將輸入框的當前值套用到 URL 並重新載入
async function applyInputsAndReload() {
  const tab = await getCurrentTab();
  const paramNames = ['StartPlanID', 'StartPlanTimesID', 'StartFormID', 'EmplpyeePlanStepID'];
  let newURL = tab.url;

  paramNames.forEach(paramName => {
    const input = document.getElementById(`param-${paramName}`);
    if (input) {
      const value = input.value.trim();
      newURL = updateURLParams(newURL, paramName, value);
    }
  });

  await chrome.tabs.update(tab.id, { url: newURL });
}

// 根據輸入框的值同步下拉選單選項（需要在 loadCurrentTabInfo 之前定義）
function syncSelectToInput(paramName) {
  const select = document.getElementById(`select-${paramName}`);
  const input = document.getElementById(`param-${paramName}`);
  
  if (!select || !input) return;
  
  const inputValue = input.value.trim();
  if (!inputValue) {
    // 如果輸入框為空，重置下拉選單
    select.selectedIndex = 0;
    return;
  }
  
  // 在下拉選單中查找匹配的選項
  // 優先完全匹配，如果沒有則查找包含輸入值的選項
  let foundIndex = -1;
  for (let i = 0; i < select.options.length; i++) {
    const option = select.options[i];
    const optionValue = option.value.trim();
    
    // 完全匹配
    if (optionValue === inputValue) {
      foundIndex = i;
      break;
    }
    
    // 如果還沒找到，檢查選項文字是否包含輸入值（用於 EmplpyeePlanStepID 等複合顯示）
    if (foundIndex === -1 && option.textContent.includes(inputValue)) {
      foundIndex = i;
    }
  }
  
  // 如果找到匹配的選項，選中它
  if (foundIndex !== -1) {
    select.selectedIndex = foundIndex;
  } else {
    // 如果沒找到，重置為第一個選項（-- 選擇歷史值 --）
    select.selectedIndex = 0;
  }
}

// 載入當前標籤頁的資訊
async function loadCurrentTabInfo() {
  const tab = await getCurrentTab();
  const params = parseURLParams(tab.url);
  
  // 填充固定參數欄位
  fillParamInputs(params);
  
  // 載入所有參數的下拉式選單歷史值
  await loadAllParamOptions();
  
  // 同步所有下拉選單到輸入框的值
  const paramNames = ['StartPlanID', 'StartPlanTimesID', 'StartFormID', 'EmplpyeePlanStepID'];
  paramNames.forEach(paramName => {
    syncSelectToInput(paramName);
  });
  
  // 獲取考評人員資訊（會自動儲存）
  try {
    const results = await chrome.tabs.sendMessage(tab.id, { action: 'getPersonnelInfo' });
    if (results && results.empid && results.name) {
      const personnelDisplay = `${results.empid} ${results.name}`;
      document.getElementById('personnel-display').textContent = personnelDisplay;
      if (results.saved) {
        // 顯示已儲存的提示
        const display = document.getElementById('personnel-display');
        display.textContent = `${personnelDisplay} ✓ 已儲存`;
        display.style.color = '#28a745';
      }
    } else if (results && (results.empid || results.name)) {
      // 如果只有 empid 或只有 name
      const personnelDisplay = `${results.empid || ''} ${results.name || ''}`.trim();
      document.getElementById('personnel-display').textContent = personnelDisplay;
      if (results.saved) {
        const display = document.getElementById('personnel-display');
        display.textContent = `${personnelDisplay} ✓ 已儲存`;
        display.style.color = '#28a745';
      }
    } else {
      document.getElementById('personnel-display').textContent = '無法讀取人員資訊';
      document.getElementById('personnel-display').style.color = '#999';
    }
  } catch (e) {
    document.getElementById('personnel-display').textContent = '無法讀取人員資訊';
    document.getElementById('personnel-display').style.color = '#999';
  }
}

// 初始化
document.addEventListener('DOMContentLoaded', async () => {
  await loadCurrentTabInfo();
  
  // 為所有參數設定下拉式選單變更事件
  const paramNames = ['StartPlanID', 'StartPlanTimesID', 'StartFormID', 'EmplpyeePlanStepID'];
  paramNames.forEach(paramName => {
    const select = document.getElementById(`select-${paramName}`);
    const input = document.getElementById(`param-${paramName}`);
    
    if (select && input) {
      // 下拉選單變更時，更新輸入框
      select.addEventListener('change', () => {
        const selectedValue = select.value;
        if (selectedValue) {
          input.value = selectedValue;
        }
      });
      
      // 輸入框值改變時，同步下拉選單選項
      input.addEventListener('input', () => {
        syncSelectToInput(paramName);
      });
      
      // 輸入框失去焦點時，也同步一次（處理複製貼上等情況）
      input.addEventListener('blur', () => {
        syncSelectToInput(paramName);
      });
    }
  });
  
  // 設定 +1 / -1 按鈕行為：更新值並立即刷新頁面
  const stepParamNames = ['StartPlanID', 'StartPlanTimesID', 'StartFormID', 'EmplpyeePlanStepID'];
  stepParamNames.forEach(paramName => {
    const incBtn = document.getElementById(`inc-${paramName}`);
    const decBtn = document.getElementById(`dec-${paramName}`);
    const input = document.getElementById(`param-${paramName}`);
    if (!input) return;

    const applyDelta = async (delta) => {
      const current = parseInt(input.value.trim() || '0', 10);
      const next = isNaN(current) ? delta : current + delta;
      input.value = next.toString();
      // 同步下拉選單到新的輸入值
      syncSelectToInput(paramName);
      await applyInputsAndReload();
    };

    if (incBtn) {
      incBtn.addEventListener('click', async () => {
        await applyDelta(1);
      });
    }
    if (decBtn) {
      decBtn.addEventListener('click', async () => {
        await applyDelta(-1);
      });
    }
  });

  // 確定更新按鈕
  document.getElementById('update-btn').addEventListener('click', async () => {
    const tab = await getCurrentTab();
    const paramNames = ['StartPlanID', 'StartPlanTimesID', 'StartFormID', 'EmplpyeePlanStepID'];
    let newURL = tab.url;
    
    // 更新所有四個參數
    paramNames.forEach(paramName => {
      const input = document.getElementById(`param-${paramName}`);
      if (input) {
        const value = input.value.trim();
        newURL = updateURLParams(newURL, paramName, value);
      }
    });
    
    // 更新標籤頁 URL
    await chrome.tabs.update(tab.id, { url: newURL });
    
    // 等待頁面載入後重新讀取資訊
    setTimeout(async () => {
      await loadCurrentTabInfo();
    }, 1000);
  });
  
  // 重新載入按鈕
  document.getElementById('refresh-btn').addEventListener('click', async () => {
    await loadCurrentTabInfo();
  });
  
  // 匯出所有人員資訊為 JSON 按鈕
  document.getElementById('save-btn').addEventListener('click', async () => {
    try {
      const tab = await getCurrentTab();
      const results = await chrome.tabs.sendMessage(tab.id, { action: 'exportAllData' });
      if (results && !results.success) {
        alert('匯出失敗：' + (results?.error || '未知錯誤'));
      }
      // 成功時不顯示 alert，靜默下載
    } catch (e) {
      alert('匯出失敗：' + e.message);
    }
  });
  
  // 匯入 JSON 檔案按鈕
  document.getElementById('import-btn').addEventListener('click', () => {
    document.getElementById('import-file-input').click();
  });
  
  // 處理檔案選擇
  document.getElementById('import-file-input').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    
    try {
      const fileContent = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = (e) => reject(new Error('讀取檔案失敗'));
        reader.readAsText(file);
      });
      
      const jsonData = JSON.parse(fileContent);
      
      // 檢查 JSON 格式
      if (!jsonData.data || !Array.isArray(jsonData.data)) {
        alert('匯入失敗：JSON 格式不正確，必須包含 data 陣列');
        return;
      }
      
      // 發送匯入請求到 background script
      const response = await chrome.runtime.sendMessage({
        action: 'importPersonnelData',
        data: jsonData.data
      });
      
      if (response && response.success) {
        alert(`匯入成功！\n新增：${response.added} 筆\n覆蓋：${response.updated} 筆\n總計：${response.total} 筆`);
        // 重新載入下拉選單
        await loadAllParamOptions();
      } else {
        alert('匯入失敗：' + (response?.error || '未知錯誤'));
      }
    } catch (e) {
      alert('匯入失敗：' + e.message);
    } finally {
      // 重置 file input
      event.target.value = '';
    }
  });
  
  // 定時器變數
  let statusUpdateInterval = null;
  
  // 啟動狀態更新定時器
  const startStatusUpdate = () => {
    if (statusUpdateInterval) return; // 已經在運行
    statusUpdateInterval = setInterval(async () => {
      try {
        const response = await chrome.runtime.sendMessage({ action: 'getAutoStatus' });
        const tab = await getCurrentTab();
        if (response && response.enabled && response.tabId === tab.id) {
          const maxCountInput = document.getElementById('auto-max-count-input');
          if (response.remainingCount !== undefined) {
            maxCountInput.value = Math.max(0, response.remainingCount);
          }
        } else {
          // 如果自動增減已停止，清除定時器
          if (statusUpdateInterval) {
            clearInterval(statusUpdateInterval);
            statusUpdateInterval = null;
          }
        }
      } catch (e) {
        // 忽略錯誤
      }
    }, 1000); // 每秒更新一次
  };
  
  // 停止狀態更新定時器
  const stopStatusUpdate = () => {
    if (statusUpdateInterval) {
      clearInterval(statusUpdateInterval);
      statusUpdateInterval = null;
    }
  };
  
  // 載入自動增減狀態
  async function loadAutoStatus() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getAutoStatus' });
      const tab = await getCurrentTab();
      const maxCountInput = document.getElementById('auto-max-count-input');
      
      if (response && response.enabled && response.tabId === tab.id) {
        // 自動增減已啟動
        document.getElementById('start-auto-decrement-btn').style.display = 'none';
        document.getElementById('start-auto-increment-btn').style.display = 'none';
        document.getElementById('stop-auto-btn').style.display = 'block';
        // 顯示剩餘次數並禁用輸入
        if (response.remainingCount !== undefined) {
          maxCountInput.value = Math.max(0, response.remainingCount);
        }
        maxCountInput.disabled = true;
        // 啟動定時器
        startStatusUpdate();
      } else {
        // 自動增減未啟動
        document.getElementById('start-auto-decrement-btn').style.display = 'block';
        document.getElementById('start-auto-increment-btn').style.display = 'block';
        document.getElementById('stop-auto-btn').style.display = 'none';
        // 如果沒有啟動，顯示原始上限值並啟用輸入
        if (response && response.maxCount) {
          maxCountInput.value = response.maxCount;
        }
        maxCountInput.disabled = false;
        // 停止定時器
        stopStatusUpdate();
      }
    } catch (e) {
      console.error('載入自動增減狀態失敗:', e);
    }
  }
  
  // 啟動自動遞減按鈕
  document.getElementById('start-auto-decrement-btn').addEventListener('click', async () => {
    try {
      const tab = await getCurrentTab();
      const maxCountInput = document.getElementById('auto-max-count-input');
      const maxCount = parseInt(maxCountInput.value, 10) || 500;
      
      const response = await chrome.runtime.sendMessage({ 
        action: 'startAutoDecrement',
        tabId: tab.id,
        maxCount: maxCount
      });
      
      if (response && response.success) {
        document.getElementById('start-auto-decrement-btn').style.display = 'none';
        document.getElementById('start-auto-increment-btn').style.display = 'none';
        document.getElementById('stop-auto-btn').style.display = 'block';
        // 禁用輸入欄位
        maxCountInput.disabled = true;
        // 顯示剩餘次數（初始為上限值）
        maxCountInput.value = maxCount;
        // 啟動定時器
        startStatusUpdate();
        
        // 立即觸發一次頁面載入檢測（如果頁面已經載入）
        // 先嘗試直接觸發，如果失敗則使用 triggerPageLoaded
        chrome.tabs.sendMessage(tab.id, { action: 'triggerPageLoaded' }, (response) => {
          if (chrome.runtime.lastError) {
            // 如果 content script 還沒載入，等待一下再觸發
            setTimeout(() => {
              chrome.tabs.sendMessage(tab.id, { action: 'triggerPageLoaded' }, () => {
                // 忽略錯誤
              });
            }, 500);
          }
        });
      }
    } catch (e) {
      alert('啟動自動遞減失敗：' + e.message);
    }
  });
  
  // 啟動自動遞增按鈕
  document.getElementById('start-auto-increment-btn').addEventListener('click', async () => {
    try {
      const tab = await getCurrentTab();
      const maxCountInput = document.getElementById('auto-max-count-input');
      const maxCount = parseInt(maxCountInput.value, 10) || 500;
      
      const response = await chrome.runtime.sendMessage({ 
        action: 'startAutoIncrement',
        tabId: tab.id,
        maxCount: maxCount
      });
      
      if (response && response.success) {
        document.getElementById('start-auto-decrement-btn').style.display = 'none';
        document.getElementById('start-auto-increment-btn').style.display = 'none';
        document.getElementById('stop-auto-btn').style.display = 'block';
        // 禁用輸入欄位
        maxCountInput.disabled = true;
        // 顯示剩餘次數（初始為上限值）
        maxCountInput.value = maxCount;
        // 啟動定時器
        startStatusUpdate();
        
        // 立即觸發一次頁面載入檢測（如果頁面已經載入）
        // 先嘗試直接觸發，如果失敗則使用 triggerPageLoaded
        chrome.tabs.sendMessage(tab.id, { action: 'triggerPageLoaded' }, (response) => {
          if (chrome.runtime.lastError) {
            // 如果 content script 還沒載入，等待一下再觸發
            setTimeout(() => {
              chrome.tabs.sendMessage(tab.id, { action: 'triggerPageLoaded' }, () => {
                // 忽略錯誤
              });
            }, 500);
          }
        });
      }
    } catch (e) {
      alert('啟動自動遞增失敗：' + e.message);
    }
  });
  
  // 停止自動增減按鈕
  document.getElementById('stop-auto-btn').addEventListener('click', async () => {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'stopAuto' });
      
      if (response && response.success) {
        document.getElementById('start-auto-decrement-btn').style.display = 'block';
        document.getElementById('start-auto-increment-btn').style.display = 'block';
        document.getElementById('stop-auto-btn').style.display = 'none';
        // 恢復顯示原始上限值並啟用輸入
        const maxCountInput = document.getElementById('auto-max-count-input');
        const statusResponse = await chrome.runtime.sendMessage({ action: 'getAutoStatus' });
        if (statusResponse && statusResponse.maxCount) {
          maxCountInput.value = statusResponse.maxCount;
        }
        maxCountInput.disabled = false;
        // 停止定時器
        stopStatusUpdate();
      }
    } catch (e) {
      alert('停止自動增減失敗：' + e.message);
    }
  });
  // 前往考核資訊頁面（不帶參數）
  document.getElementById('goto-assessment-btn').addEventListener('click', async () => {
    const tab = await getCurrentTab();
    await chrome.tabs.update(tab.id, { url: 'https://hrms.fetc.net.tw/ehrPortal/performance/Per_Personal_result_score5_right_list2.asp' });
  });
  
  // 載入自動增減狀態
  await loadAutoStatus();
});

// 監聽資料更新，動態刷新下拉式選單
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'dataUpdated') {
    // 重新載入下拉資料，不影響輸入框現有值
    loadAllParamOptions().then(() => {
      // 載入完成後，同步所有下拉選單到輸入框的值
      const paramNames = ['StartPlanID', 'StartPlanTimesID', 'StartFormID', 'EmplpyeePlanStepID'];
      paramNames.forEach(paramName => {
        syncSelectToInput(paramName);
      });
    });
    sendResponse({ success: true });
    return true;
  }
  if (request.action === 'autoCountUpdated') {
    // 自動增減計數更新，更新輸入欄位顯示剩餘次數
    loadAutoStatus();
    sendResponse({ success: true });
    return true;
  }
  return false;
});

