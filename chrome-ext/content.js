// ---------------------------------------------------------------------------
// Mnemora – Content Script
// Runs on every page. Responds to the background service worker's request
// for the user's currently selected/highlighted text.
// ---------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "GET_SELECTION") {
    let selectedText = window.getSelection()?.toString()?.trim() || "";
    // If no text is selected, passively capture the page text instead
    if (!selectedText) {
        selectedText = document.body.innerText.substring(0, 15000); // Take up to ~15k chars
    }
    sendResponse({ selectedText });
  }
  return true; // keep the message channel open for async response
});
