// Clicking the toolbar icon opens the side panel. Set on every worker start,
// not only on install, so the click keeps working after a browser update.
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((err) => console.warn("[Comment Grabber] setPanelBehavior:", err));
