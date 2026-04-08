//
//  SafariWebExtensionHandler.swift
//  ClaudeAuthorizationAcceptor Extension
//
//  Created by Andrew Finke on 2/25/26.
//

import SafariServices

final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {

    func beginRequest(with context: NSExtensionContext) {
        context.completeRequest(returningItems: nil, completionHandler: nil)
    }
}
