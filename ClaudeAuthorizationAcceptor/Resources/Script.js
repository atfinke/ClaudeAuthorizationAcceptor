function show(enabled, useSettingsInsteadOfPreferences) {
    if (useSettingsInsteadOfPreferences) {
        document.getElementsByClassName('state-on')[0].innerText = "The Claude Authorization Acceptor extension is enabled in Safari.";
        document.getElementsByClassName('state-off')[0].innerText = "The Claude Authorization Acceptor extension is disabled in Safari. Turn it on in Safari Settings > Extensions.";
        document.getElementsByClassName('state-unknown')[0].innerText = "Enable the Claude Authorization Acceptor extension in Safari Settings > Extensions.";
        document.getElementsByClassName('open-preferences')[0].innerText = "Open Safari Settings…";
    }

    if (typeof enabled === "boolean") {
        document.body.classList.toggle(`state-on`, enabled);
        document.body.classList.toggle(`state-off`, !enabled);
    } else {
        document.body.classList.remove(`state-on`);
        document.body.classList.remove(`state-off`);
    }
}

function openPreferences() {
    webkit.messageHandlers.controller.postMessage("open-preferences");
}

document.querySelector("button.open-preferences").addEventListener("click", openPreferences);
