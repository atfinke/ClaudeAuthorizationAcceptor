# Claude Authorization Acceptor

Safari Web Extension that automatically approves the Claude Code OAuth prompt after validating the request details.

Built entirely by OpenAI GPT-5.4 via Codex.

## What It Does

- matches only the Claude OAuth authorize page and the Claude Code success page
- validates the expected client ID, redirect URI, and required scopes before acting
- waits for the `Authorize` button to become enabled, then clicks it once
- attempts to close the Claude Code success page after the flow completes
