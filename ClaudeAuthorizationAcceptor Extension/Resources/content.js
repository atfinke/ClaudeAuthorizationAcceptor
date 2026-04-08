(() => {
    const EXPECTED_ORIGIN = "https://claude.ai";
    const EXPECTED_PATHNAME = "/oauth/authorize";
    const SUCCESS_ORIGIN = "https://platform.claude.com";
    const SUCCESS_PATHNAME = "/oauth/code/success";
    const SUCCESS_APP_VALUE = "claude-code";
    const EXPECTED_CLIENT_IDS = new Set([
        "9d1c250a-e61b-44d9-88ed-5944d1962f5e"
    ]);
    const REQUIRED_SCOPES = new Set([
        "org:create_api_key",
        "user:profile",
        "user:inference",
        "user:sessions:claude_code",
        "user:mcp_servers"
    ]);
    const EXPECTED_REDIRECT_URIS = new Set([
        "https://platform.claude.com/oauth/code/callback"
    ]);
    const EXPECTED_LOOPBACK_REDIRECT_PROTOCOL = "http:";
    const EXPECTED_LOOPBACK_REDIRECT_PATH = "/callback";
    const EXPECTED_LOOPBACK_REDIRECT_HOSTS = new Set([
        "localhost",
        "127.0.0.1",
        "[::1]",
        "::1"
    ]);
    const AUTH_CARD_MARKER_TEXT = "would like to connect to your claude chat account";
    const LOG_PREFIX = "[Claude Authorization Acceptor]";
    const CLOSE_SUCCESS_TAB_MESSAGE_TYPE = "close-success-tab";
    const REDACTED_QUERY_PARAMETERS = new Set([
        "code",
        "state",
        "code_challenge",
        "code_verifier"
    ]);

    let didClick = false;
    let lastObservedState = null;

    function log(message, details) {
        if (typeof details === "undefined") {
            console.log(LOG_PREFIX, message);
            return;
        }

        console.log(LOG_PREFIX, message, details);
    }

    function normalizeWhitespace(value) {
        return String(value).replace(/\s+/g, " ").trim();
    }

    function sanitizeQueryParameterValue(key, value) {
        if (REDACTED_QUERY_PARAMETERS.has(key)) {
            return "[redacted]";
        }

        if (key === "redirect_uri") {
            return sanitizeUrlForLog(value);
        }

        if (key === "scope") {
            return normalizeWhitespace(value);
        }

        return value;
    }

    function sanitizeUrlForLog(value) {
        if (!value) {
            return value;
        }

        let parsed;
        try {
            parsed = new URL(value);
        } catch (error) {
            return value;
        }

        const sanitizedParams = new URLSearchParams();
        for (const [key, paramValue] of parsed.searchParams.entries()) {
            sanitizedParams.set(key, sanitizeQueryParameterValue(key, paramValue));
        }

        const query = sanitizedParams.toString();
        return `${parsed.origin}${parsed.pathname}${query ? `?${query}` : ""}`;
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

    async function requestSuccessTabClose() {
        const extensionApi = getExtensionApi();
        if (!extensionApi?.runtime?.sendMessage) {
            log("Extension messaging API unavailable. Falling back to window.close().");
            window.close();
            return;
        }

        try {
            log("Requesting background close for Claude Code success tab.");
            await extensionApi.runtime.sendMessage({ type: CLOSE_SUCCESS_TAB_MESSAGE_TYPE });
        } catch (error) {
            log("Background tab close request failed. Falling back to window.close().", {
                message: error instanceof Error ? error.message : String(error)
            });
            window.close();
        }
    }

    function parseScopes(rawScopeValue) {
        const normalized = normalizeWhitespace(rawScopeValue);
        if (!normalized) {
            return new Set();
        }

        return new Set(normalized.split(" "));
    }

    function hasRequiredScopes(scopes) {
        for (const requiredScope of REQUIRED_SCOPES) {
            if (!scopes.has(requiredScope)) {
                return false;
            }
        }
        return true;
    }

    function isClaudeCodeSuccessPage() {
        if (window.location.origin !== SUCCESS_ORIGIN) {
            return false;
        }
        if (window.location.pathname !== SUCCESS_PATHNAME) {
            return false;
        }

        const params = new URLSearchParams(window.location.search);
        return params.get("app") === SUCCESS_APP_VALUE;
    }

    function waitForBody() {
        if (document.body) {
            return Promise.resolve();
        }

        return new Promise((resolve) => {
            let settled = false;

            const settle = () => {
                if (settled) {
                    return;
                }

                settled = true;
                observer.disconnect();
                resolve();
            };

            const observer = new MutationObserver(() => {
                if (document.body) {
                    settle();
                }
            });

            observer.observe(document.documentElement, {
                childList: true,
                subtree: true
            });

            document.addEventListener("DOMContentLoaded", settle, { once: true });
        });
    }

    async function closeSuccessPageTab() {
        log("Detected Claude Code success page. Waiting for body before closing tab.");
        await waitForBody();

        await requestSuccessTabClose();
    }

    function hasExpectedRedirectUri(redirectUri) {
        if (!redirectUri) {
            return false;
        }

        let parsed;
        try {
            parsed = new URL(redirectUri);
        } catch (error) {
            return false;
        }

        if (EXPECTED_REDIRECT_URIS.has(parsed.href)) {
            return true;
        }

        return parsed.protocol === EXPECTED_LOOPBACK_REDIRECT_PROTOCOL
            && EXPECTED_LOOPBACK_REDIRECT_HOSTS.has(parsed.hostname)
            && parsed.pathname === EXPECTED_LOOPBACK_REDIRECT_PATH;
    }

    function isExpectedOAuthRequest() {
        if (window.location.origin !== EXPECTED_ORIGIN) {
            log("Ignoring page with unexpected origin.", { origin: window.location.origin });
            return false;
        }
        if (window.location.pathname !== EXPECTED_PATHNAME) {
            log("Ignoring page with unexpected path.", { pathname: window.location.pathname });
            return false;
        }

        const params = new URLSearchParams(window.location.search);

        const clientId = params.get("client_id");
        if (!clientId || !EXPECTED_CLIENT_IDS.has(clientId)) {
            log("Ignoring OAuth page with unexpected client_id.", { clientId });
            return false;
        }

        if (params.get("response_type") !== "code") {
            log("Ignoring OAuth page with unexpected response_type.", {
                responseType: params.get("response_type")
            });
            return false;
        }

        const challengeMethod = params.get("code_challenge_method");
        if (challengeMethod && challengeMethod !== "S256") {
            log("Ignoring OAuth page with unexpected code_challenge_method.", {
                challengeMethod
            });
            return false;
        }

        const state = params.get("state");
        if (!state || !normalizeWhitespace(state)) {
            log("Ignoring OAuth page without a usable state parameter.");
            return false;
        }

        const redirectUri = params.get("redirect_uri");
        if (!hasExpectedRedirectUri(redirectUri)) {
            log("Ignoring OAuth page with unexpected redirect URI.", {
                redirectUri: sanitizeUrlForLog(redirectUri)
            });
            return false;
        }

        const scopes = parseScopes(params.get("scope"));
        if (!hasRequiredScopes(scopes)) {
            log("Ignoring OAuth page missing required scopes.", {
                scopes: Array.from(scopes).sort()
            });
            return false;
        }

        log("Matched expected Claude OAuth request.", {
            clientId,
            redirectUri: sanitizeUrlForLog(redirectUri),
            scopes: Array.from(scopes).sort()
        });
        return true;
    }

    function isVisible(element) {
        const styles = window.getComputedStyle(element);
        if (styles.display === "none" || styles.visibility === "hidden") {
            return false;
        }

        return element.getClientRects().length > 0;
    }

    function isDisabled(element) {
        if (element.hasAttribute("disabled") || element.getAttribute("aria-disabled") === "true") {
            return true;
        }

        if (element instanceof HTMLButtonElement || element instanceof HTMLInputElement) {
            return element.disabled;
        }

        return false;
    }

    function getActionLabel(element) {
        const directValue = element instanceof HTMLInputElement ? element.value : element.textContent;
        const fallbackValue = element.getAttribute("aria-label");
        return normalizeWhitespace(directValue || fallbackValue || "").toLowerCase();
    }

    function getAuthorizeButtons(root, options = {}) {
        const includeDisabled = options.includeDisabled === true;
        const candidates = root.querySelectorAll("button, [role=\"button\"], input[type=\"submit\"]");
        return Array.from(candidates).filter((candidate) => {
            if (!(candidate instanceof HTMLElement)) {
                return false;
            }
            if (!includeDisabled && isDisabled(candidate)) {
                return false;
            }
            if (!isVisible(candidate)) {
                return false;
            }
            return getActionLabel(candidate) === "authorize";
        });
    }

    function findAuthorizationCard() {
        const headings = Array.from(document.querySelectorAll("h1, h2"));
        return headings.find((heading) => normalizeWhitespace(heading.textContent || "").toLowerCase().includes(AUTH_CARD_MARKER_TEXT)) || null;
    }

    function describeElement(element) {
        const styles = window.getComputedStyle(element);
        return {
            tagName: element.tagName.toLowerCase(),
            text: normalizeWhitespace(element.textContent || ""),
            disabled: isDisabled(element),
            ariaDisabled: element.getAttribute("aria-disabled"),
            className: normalizeWhitespace(element.className || ""),
            pointerEvents: styles.pointerEvents,
            visibility: styles.visibility
        };
    }

    function getTrackedAuthorizeButtonState() {
        const authHeading = findAuthorizationCard();
        if (!authHeading) {
            return { status: "waiting_for_auth_heading" };
        }

        let container = authHeading.parentElement;
        while (container && container !== document.body) {
            const buttons = getAuthorizeButtons(container, { includeDisabled: true });
            if (buttons.length > 1) {
                return {
                    status: "ambiguous_authorize_buttons_in_card",
                    count: buttons.length
                };
            }
            if (buttons.length === 1) {
                return {
                    status: "found_authorize_button_in_card",
                    button: buttons[0]
                };
            }
            container = container.parentElement;
        }

        const pageButtons = getAuthorizeButtons(document, { includeDisabled: true });
        if (pageButtons.length !== 1) {
            return {
                status: pageButtons.length === 0 ? "waiting_for_authorize_button" : "ambiguous_authorize_buttons_on_page",
                count: pageButtons.length
            };
        }
        return {
            status: "found_authorize_button_on_page",
            button: pageButtons[0]
        };
    }

    function getObservedStateSignature(state) {
        if (state.button) {
            return JSON.stringify({
                status: state.status,
                button: describeElement(state.button)
            });
        }

        return JSON.stringify({
            status: state.status,
            count: typeof state.count === "number" ? state.count : null
        });
    }

    function logObservedState(state) {
        const nextState = getObservedStateSignature(state);
        if (nextState === lastObservedState) {
            return;
        }

        lastObservedState = nextState;

        if (state.button) {
            log(state.status, describeElement(state.button));
            return;
        }

        if (typeof state.count === "number") {
            log(state.status, { count: state.count });
            return;
        }

        log(state.status);
    }

    function clickAuthorizeButton() {
        if (didClick) {
            return true;
        }

        const state = getTrackedAuthorizeButtonState();
        logObservedState(state);

        if (!state.button) {
            return false;
        }
        const candidate = state.button;
        if (isDisabled(candidate)) {
            return false;
        }

        didClick = true;
        log("Clicking Authorize button.", describeElement(candidate));
        candidate.click();
        return true;
    }

    function runAuthorizeAutoClick() {
        let observer = null;
        let intervalId = null;

        const tryAutoClick = () => {
            if (clickAuthorizeButton()) {
                if (observer) {
                    observer.disconnect();
                }
                if (intervalId) {
                    clearInterval(intervalId);
                }
            }
        };

        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", tryAutoClick, { once: true });
        } else {
            tryAutoClick();
        }

        observer = new MutationObserver(tryAutoClick);
        observer.observe(document.documentElement, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["class", "disabled", "aria-disabled", "data-testid"]
        });

        let attempts = 0;
        intervalId = window.setInterval(() => {
            attempts += 1;
            tryAutoClick();
            if (attempts >= 120) {
                clearInterval(intervalId);
                observer.disconnect();
                log("Stopped waiting for Authorize button after timeout.", { attempts });
            }
        }, 250);
    }

    function main() {
        log("Content script loaded.", { href: sanitizeUrlForLog(window.location.href) });

        if (isClaudeCodeSuccessPage()) {
            void closeSuccessPageTab();
            return;
        }

        if (!isExpectedOAuthRequest()) {
            return;
        }

        runAuthorizeAutoClick();
    }

    main();
})();
