const LOG_PREFIX = "[Claude Authorization Acceptor]";
const CLOSE_SUCCESS_TAB_MESSAGE_TYPE = "close-success-tab";

function log(message, details) {
    if (typeof details === "undefined") {
        console.log(LOG_PREFIX, message);
        return;
    }

    console.log(LOG_PREFIX, message, details);
}

function getExtensionApi() {
    if (typeof browser !== "undefined") {
        return browser;
    }

    if (typeof chrome !== "undefined") {
        return chrome;
    }

    return null;
}

const extensionApi = getExtensionApi();

async function closeSenderTab(sender) {
    if (!extensionApi?.tabs?.remove) {
        log("Tab close API is unavailable in the background context.");
        return { closed: false, reason: "tabs_api_unavailable" };
    }

    const tabId = sender?.tab?.id;
    if (typeof tabId !== "number") {
        log("No sender tab ID was available for success-page close.");
        return { closed: false, reason: "missing_tab_id" };
    }

    await extensionApi.tabs.remove(tabId);
    log("Closed Claude Code success tab.", { tabId });
    return { closed: true };
}

if (extensionApi?.runtime?.onMessage) {
    extensionApi.runtime.onMessage.addListener((message, sender) => {
        if (!message || message.type !== CLOSE_SUCCESS_TAB_MESSAGE_TYPE) {
            return undefined;
        }

        return closeSenderTab(sender);
    });
}
