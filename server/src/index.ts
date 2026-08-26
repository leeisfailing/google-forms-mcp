#!/usr/bin/env node
/**
 * Google MCP Server — HTTP/SSE Transport (for ChatGPT, Claude.ai, etc.)
 *
 * Exposes the MCP server over HTTP so remote clients can connect via SSE.
 *
 * Auth methods (auto-detected):
 *   1. Service Account — place service-account.json in project root (no browser needed)
 *      Optional: set GOOGLE_IMPERSONATE_USER for domain-wide delegation
 *   2. OAuth2 — place key.json in project root (browser consent on first run)
 *
 * Usage:
 *   MCP_AUTH_TOKEN=<secret> npm run start:server
 *
 * Environment variables:
 *   MCP_AUTH_TOKEN            – Bearer token for incoming requests (required)
 *   MCP_PORT                  – Port to listen on (default: 3000)
 *   MCP_HOST                  – Host to bind to (default: 0.0.0.0)
 *   GOOGLE_IMPERSONATE_USER   – User email for domain-wide delegation (optional)
 */

import express from 'express';
import * as http from 'http';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import {
  GoogleMCPServer,
  authenticate,
  authenticateServiceAccount,
  checkScopesValid,
  deleteTokens,
  detectAuthMethod,
} from '../../src/index.js';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const PORT = parseInt(process.env.MCP_PORT || '3000', 10);
const HOST = process.env.MCP_HOST || '0.0.0.0';
const AUTH_TOKEN: string = process.env.MCP_AUTH_TOKEN || '';

if (!AUTH_TOKEN) {
  console.error(
    'ERROR: MCP_AUTH_TOKEN environment variable is required for server mode.\n' +
    'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
  );
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Auth middleware
// ---------------------------------------------------------------------------

function authenticateToken(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  if (req.path === '/health') return next();

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid Authorization header' });
    return;
  }

  const token = authHeader.slice(7);
  if (token.length !== AUTH_TOKEN.length) {
    res.status(403).json({ error: 'Invalid token' });
    return;
  }
  let mismatch = 0;
  for (let i = 0; i < token.length; i++) {
    mismatch |= token.charCodeAt(i) ^ AUTH_TOKEN.charCodeAt(i);
  }
  if (mismatch !== 0) {
    res.status(403).json({ error: 'Invalid token' });
    return;
  }

  next();
}

// ---------------------------------------------------------------------------
// Session tracking
// ---------------------------------------------------------------------------

const activeSessions = new Map<string, SSEServerTransport>();

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

(async () => {
  try {
    const method = detectAuthMethod();
    let mcpServer: GoogleMCPServer;

    if (method === 'service-account') {
      console.error('Using service account authentication');
      const authClient = await authenticateServiceAccount();
      mcpServer = new GoogleMCPServer(authClient);
    } else {
      console.error('Using OAuth2 authentication');
      if (!checkScopesValid()) {
        console.error('Token scopes are outdated. Starting re-authentication...');
        deleteTokens();
      }
      const token = await authenticate();
      mcpServer = new GoogleMCPServer(token);
    }

    const mcpSdkServer = mcpServer.getMcpServer();

    const app = express();
    app.use(express.json({ limit: '10mb' }));
    app.use(authenticateToken);

    // CORS for ChatGPT plugin compatibility
    app.use((_req, res, next) => {
      res.header('Access-Control-Allow-Origin', '*');
      res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.header(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, Cache-Control, Last-Event-ID'
      );
      if (_req.method === 'OPTIONS') {
        res.sendStatus(204);
        return;
      }
      next();
    });

    // Health check
    app.get('/health', (_req, res) => {
      res.json({
        status: 'ok',
        transport: 'sse',
        activeSessions: activeSessions.size,
        tools: 410,
      });
    });

    // SSE endpoint
    app.get('/sse', async (req, res) => {
      console.error(`New SSE connection from ${req.ip}`);

      const transport = new SSEServerTransport('/messages', res);
      activeSessions.set(transport.sessionId, transport);

      transport.onclose = () => {
        console.error(`SSE session ${transport.sessionId} closed`);
        activeSessions.delete(transport.sessionId);
      };

      transport.onerror = (err) => {
        console.error(`SSE session ${transport.sessionId} error:`, err);
        activeSessions.delete(transport.sessionId);
      };

      try {
        await mcpSdkServer.connect(transport);
        console.error(`SSE session ${transport.sessionId} connected`);
      } catch (err: any) {
        console.error(`Failed to connect SSE session:`, err.message);
        activeSessions.delete(transport.sessionId);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to establish MCP connection' });
        }
      }
    });

    // Messages endpoint
    app.post('/messages', async (req, res) => {
      const sessionId = req.query.sessionId as string;
      if (!sessionId) {
        res.status(400).json({ error: 'Missing sessionId query parameter' });
        return;
      }

      const transport = activeSessions.get(sessionId);
      if (!transport) {
        res.status(404).json({ error: 'Invalid or expired session' });
        return;
      }

      try {
        await transport.handlePostMessage(req, res);
      } catch (err: any) {
        console.error(`Error handling message for session ${sessionId}:`, err.message);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Internal server error' });
        }
      }
    });

    // Info endpoint
    app.get('/info', (_req, res) => {
      res.json({
        name: 'google-mcp',
        version: '1.0.0',
        description: 'MCP server for Google Workspace (410 tools across 13 APIs)',
        transport: 'sse',
        authMethod: method,
        endpoints: {
          sse: '/sse',
          messages: '/messages?sessionId=<id>',
          health: '/health',
        },
        authentication: 'Bearer token via Authorization header',
      });
    });

    const server = http.createServer(app);
    server.listen(PORT, HOST, () => {
      console.error(`\n=== Google MCP Server (SSE) ===`);
      console.error(`Listening on http://${HOST}:${PORT}`);
      console.error(`Auth method: ${method}`);
      console.error(`SSE endpoint: http://${HOST}:${PORT}/sse`);
      console.error(`Messages endpoint: http://${HOST}:${PORT}/messages`);
      console.error(`Health check: http://${HOST}:${PORT}/health`);
      console.error(`\nConnect from ChatGPT using:`);
      console.error(`  Server URL: http://${HOST}:${PORT}/sse`);
      console.error(`  Auth: Bearer ${AUTH_TOKEN.slice(0, 8)}...`);
      console.error(`================================\n`);
    });

    process.on('SIGINT', async () => {
      console.error('\nShutting down...');
      for (const [id, transport] of activeSessions) {
        await transport.close();
      }
      activeSessions.clear();
      server.close();
      process.exit(0);
    });
  } catch (err: any) {
    console.error('Failed to start server:', err.message || err);
    process.exit(1);
  }
})();
