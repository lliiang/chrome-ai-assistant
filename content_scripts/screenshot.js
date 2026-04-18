// Content Script for Screenshot Functionality
// Runs on all pages to support full-page scrolling screenshot capture

// Listen for messages from sidepanel for screenshot operations
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getPageDimensions') {
    const fullHeight = Math.max(
      document.body.scrollHeight,
      document.documentElement.scrollHeight,
      document.body.offsetHeight,
      document.documentElement.offsetHeight,
      document.body.clientHeight,
      document.documentElement.clientHeight
    );

    const fullWidth = Math.max(
      document.body.scrollWidth,
      document.documentElement.scrollWidth,
      document.body.offsetWidth,
      document.documentElement.offsetWidth,
      document.body.clientWidth,
      document.documentElement.clientWidth
    );

    sendResponse({
      fullHeight,
      fullWidth,
      viewportHeight: window.innerHeight,
      viewportWidth: window.innerWidth,
      devicePixelRatio: window.devicePixelRatio || 1,
      scrollTop: window.scrollY || document.documentElement.scrollTop
    });
    return true;
  }

  if (request.action === 'scrollTo') {
    window.scrollTo(request.x || 0, request.y);
    setTimeout(() => {
      sendResponse({ scrolled: true, scrollY: window.scrollY });
    }, request.delay || 300);
    return true;
  }

  if (request.action === 'hideFixedElements') {
    const hiddenElements = [];
    const allElements = document.querySelectorAll('*');
    for (const el of allElements) {
      const style = window.getComputedStyle(el);
      if ((style.position === 'fixed' || style.position === 'sticky') &&
          el.offsetHeight > 0 && el.offsetWidth > 0) {
        el.dataset.wasVisible = el.style.visibility || 'visible';
        el.style.visibility = 'hidden';
        hiddenElements.push({
          tagName: el.tagName,
          className: el.className,
          id: el.id
        });
      }
    }
    sendResponse({ hidden: hiddenElements.length, elements: hiddenElements });
    return true;
  }

  if (request.action === 'restoreFixedElements') {
    const allElements = document.querySelectorAll('*');
    for (const el of allElements) {
      if (el.dataset.wasVisible) {
        el.style.visibility = el.dataset.wasVisible === 'visible' ? '' : el.dataset.wasVisible;
        delete el.dataset.wasVisible;
      }
    }
    sendResponse({ restored: true });
    return true;
  }
});