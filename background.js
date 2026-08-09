// Background service worker: sets up the context menu and opens the side panel.

const MENU_ID = "eli5-explain";

// Create the right-click menu item on install/update.
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: 'ELI5: Explain "%s"',
    contexts: ["selection"]
  });
});

// Let clicking the toolbar icon also open the side panel.
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(() => {});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;

  const term = (info.selectionText || "").trim();
  if (!term) return;

  // IMPORTANT: open the side panel FIRST, synchronously, while we still have
  // the user gesture. Any `await` before this call would drop the gesture and
  // Chrome would refuse to open the panel.
  if (tab && tab.id != null) {
    chrome.sidePanel.open({ tabId: tab.id }).catch(() => {
      if (tab.windowId != null) {
        chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
      }
    });
  } else if (tab && tab.windowId != null) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  }

  // Then stash the request for the side panel to pick up. The panel reads this
  // on load and also listens for storage changes, so ordering is safe.
  chrome.storage.session.set({
    eli5Request: {
      term,
      pageTitle: tab && tab.title ? tab.title : "",
      pageUrl: tab && tab.url ? tab.url : "",
      source: "context",
      id: Date.now()
    }
  });
});
