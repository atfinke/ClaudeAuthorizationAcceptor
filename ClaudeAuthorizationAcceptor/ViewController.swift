//
//  ViewController.swift
//  ClaudeAuthorizationAcceptor
//
//  Created by Andrew Finke on 2/25/26.
//

import Cocoa
import SafariServices
import WebKit

private let extensionBundleIdentifier = "com.andrewfinke.ClaudeAuthorizationAcceptor.Extension"
private let openPreferencesMessage = "open-preferences"

final class ViewController: NSViewController, WKNavigationDelegate, WKScriptMessageHandler {

    @IBOutlet private var webView: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()

        webView.navigationDelegate = self
        webView.configuration.userContentController.add(self, name: "controller")

        guard
            let mainPageURL = Bundle.main.url(forResource: "Main", withExtension: "html"),
            let resourceURL = Bundle.main.resourceURL
        else {
            return
        }

        webView.loadFileURL(mainPageURL, allowingReadAccessTo: resourceURL)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: extensionBundleIdentifier) { [weak webView] state, error in
            guard let webView, let state, error == nil else {
                return
            }

            DispatchQueue.main.async {
                let usesSettingsLanguage: Bool
                if #available(macOS 13, *) {
                    usesSettingsLanguage = true
                } else {
                    usesSettingsLanguage = false
                }

                webView.evaluateJavaScript("show(\(state.isEnabled), \(usesSettingsLanguage))")
            }
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? String, body == openPreferencesMessage else {
            return
        }

        SFSafariApplication.showPreferencesForExtension(withIdentifier: extensionBundleIdentifier) { _ in
            DispatchQueue.main.async {
                NSApplication.shared.terminate(nil)
            }
        }
    }
}
