// Background Service Worker for AI Chat Assistant Extension

// Open side panel when action icon is clicked
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error('Error setting panel behavior:', error));

// Handle messages from sidepanel
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // Handle getting stored API key
  if (request.action === 'getApiKey') {
    chrome.storage.local.get(['openai_api_key'])
      .then(result => sendResponse({ apiKey: result.openai_api_key || '' }))
      .catch(() => sendResponse({ apiKey: '' }));
    return true;
  }

  // Handle storing API key
  if (request.action === 'setApiKey') {
    chrome.storage.local.set({ openai_api_key: request.apiKey })
      .then(() => sendResponse({ success: true }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  // Handle storing full config
  if (request.action === 'saveConfig') {
    const { config } = request;
    chrome.storage.local.set(config)
      .then(() => sendResponse({ success: true }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  // Handle getting full config
  if (request.action === 'getConfig') {
    chrome.storage.local.get([
      'openai_api_key', 'api_base_url', 'model_name', 'custom_model',
      'provider', 'custom_headers', 'custom_body_params'
    ])
      .then(result => sendResponse({ success: true, config: result }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  // Handle scrolling full page screenshot
  if (request.action === 'captureScrollingScreenshot') {
    captureScrollingScreenshot(sendResponse);
    return true;
  }
});

/**
 * Capture a scrolling full-page screenshot by:
 * 1. Getting page dimensions from content script
 * 2. Scrolling page by viewport height and capturing each segment
 * 3. Sending all segments back to sidepanel for stitching
 */
async function captureScrollingScreenshot(sendResponse) {
  try {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!activeTab?.id) {
      sendResponse({ success: false, error: '无法获取当前标签页' });
      return;
    }

    const tabId = activeTab.id;

    // Step 1: Get page dimensions and hide fixed elements
    const pageInfoResult = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        // Hide fixed/sticky positioned elements that would repeat in screenshots
        const fixedElements = [];
        const allElements = document.querySelectorAll('*');
        for (const el of allElements) {
          const style = window.getComputedStyle(el);
          if ((style.position === 'fixed' || style.position === 'sticky') &&
              el.offsetHeight > 0 &&
              el.offsetWidth > 0) {
            fixedElements.push({
              tagName: el.tagName,
              className: el.className,
              id: el.id,
              rect: el.getBoundingClientRect()
            });
            el.style.visibility = 'hidden';
          }
        }

        const fullHeight = Math.max(
          document.body.scrollHeight,
          document.documentElement.scrollHeight,
          document.body.offsetHeight,
          document.documentElement.offsetHeight
        );

        const fullWidth = Math.max(
          document.body.scrollWidth,
          document.documentElement.scrollWidth,
          document.body.offsetWidth,
          document.documentElement.offsetWidth,
          document.body.clientWidth,
          document.documentElement.clientWidth
        );

        const scrollTop = window.scrollY || document.documentElement.scrollTop;

        return {
          fullHeight,
          fullWidth,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          devicePixelRatio: window.devicePixelRatio || 1,
          scrollTop,
          fixedElements: fixedElements.length
        };
      }
    });

    const pageInfo = pageInfoResult[0]?.result;
    if (!pageInfo) {
      sendResponse({ success: false, error: '无法获取页面信息' });
      return;
    }

    const dpr = pageInfo.devicePixelRatio;
    const viewportH = pageInfo.viewportHeight;
    const totalHeight = pageInfo.fullHeight;
    const totalWidth = pageInfo.fullWidth;

    // Calculate number of segments needed
    const numSegments = Math.ceil(totalHeight / viewportH);

    // Step 2: Capture each segment by scrolling
    const segments = [];
    let scrollY = 0;

    for (let i = 0; i < numSegments; i++) {
      // Scroll to position
      scrollY = i * viewportH;

      await chrome.scripting.executeScript({
        target: { tabId },
        func: (y) => {
          window.scrollTo(0, y);
        },
        args: [scrollY]
      });

      // Wait for scroll + lazy content
      await new Promise(resolve => setTimeout(resolve, 400));

      // Capture visible area
      const dataUrl = await chrome.tabs.captureVisibleTab(activeTab.windowId, {
        format: 'png',
        quality: 100
      });

      segments.push({
        dataUrl,
        scrollY,
        index: i
      });
    }

    // Step 3: Restore original scroll position and show fixed elements
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (originalScrollTop) => {
        // Restore fixed/sticky elements
        const allElements = document.querySelectorAll('*');
        for (const el of allElements) {
          const style = window.getComputedStyle(el);
          if (style.position === 'fixed' || style.position === 'sticky') {
            el.style.visibility = '';
          }
        }
        window.scrollTo(0, originalScrollTop);
      },
      args: [pageInfo.scrollTop]
    });

    // Step 4: Return segments for stitching in sidepanel
    sendResponse({
      success: true,
      segments,
      pageInfo: {
        fullHeight: totalHeight,
        fullWidth: totalWidth,
        viewportHeight: viewportH,
        devicePixelRatio: dpr,
        numSegments
      }
    });

  } catch (error) {
    console.error('Scrolling screenshot error:', error);
    sendResponse({ success: false, error: error.message });
  }
}