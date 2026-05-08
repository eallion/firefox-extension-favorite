// Favorite Extension Background Script
// Manifest V3 Service Worker

// 监听插件安装（仅首次安装时设置默认配置，不覆盖已有配置）
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('Favorite Extension installed:', details.reason);

  if (details.reason === 'install') {
    // 首次安装，设置默认配置
    await chrome.storage.sync.set({
      favoriteConfig: {
        apiUrl: '',
        platform: 'edgeone',
        password: '',
        showSubcategories: false
      }
    });
  }
  // 更新安装时不覆盖已有配置
});

// 监听来自 popup 的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getTabInfo') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        sendResponse({
          title: tabs[0].title,
          url: tabs[0].url,
          favIconUrl: tabs[0].favIconUrl
        });
      } else {
        sendResponse({ error: 'No active tab found' });
      }
    });
    return true;
  }
});

// 监听标签页更新
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    console.log('Tab updated:', tab.url);
  }
});

// 监听存储变化
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'sync' && changes.favoriteConfig) {
    console.log('Config updated:', changes.favoriteConfig.newValue);
  }
});