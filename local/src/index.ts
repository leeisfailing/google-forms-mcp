#!/usr/bin/env node
/**
 * Google MCP Server — Local (Stdio) Transport
 *
 * Runs the MCP server over stdin/stdout for local client connections.
 *
 * Auth methods (auto-detected):
 *   1. Service Account — place service-account.json in project root (no browser needed)
 *   2. OAuth2 — place key.json in project root (browser consent on first run)
 *
 * Usage:
 *   npm run start:local
 */

import { GoogleMCPServer, authenticate, authenticateServiceAccount, checkScopesValid, deleteTokens, detectAuthMethod } from '../../src/index.js';

(async () => {
  try {
    const method = detectAuthMethod();

    if (method === 'service-account') {
      const authClient = await authenticateServiceAccount();
      const server = new GoogleMCPServer(authClient);
      await server.run();
    } else {
      if (!checkScopesValid()) {
        console.error('Token scopes are outdated. Starting re-authentication...');
        deleteTokens();
      }
      const token = await authenticate();
      const server = new GoogleMCPServer(token);
      await server.run();
    }
  } catch (err) {
    console.error('Authentication failed:', err);
    process.exit(1);
  }
})();
