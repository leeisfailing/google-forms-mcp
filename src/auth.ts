/**
 * Authentication utilities for Google MCP Server.
 *
 * Supports two auth methods:
 *   1. OAuth2 with refresh token (default) — browser-based consent flow
 *   2. Service Account — JSON key file, no browser needed
 *      - Optional domain-wide delegation via GOOGLE_IMPERSONATE_USER
 */

import * as fs from 'fs';
import * as path from 'path';
import * as http from 'http';
import * as crypto from 'crypto';
import { google } from 'googleapis';
import { GoogleAuth, OAuth2Client } from 'google-auth-library';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

// ---------------------------------------------------------------------------
// Shared constants
// ---------------------------------------------------------------------------

export const REDIRECT_URI = 'http://localhost:3456/oauth2callback';

export const SCOPES = [
  'https://www.googleapis.com/auth/forms',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.labels',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/presentations',
  'https://www.googleapis.com/auth/classroom.courses',
  'https://www.googleapis.com/auth/classroom.rosters',
  'https://www.googleapis.com/auth/classroom.courseworkmaterials',
  'https://www.googleapis.com/auth/meetings.space.created',
  'https://www.googleapis.com/auth/meetings.space.readonly',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.labels',
  'https://www.googleapis.com/auth/gmail.settings.basic',
  'https://www.googleapis.com/auth/youtube',
  'https://www.googleapis.com/auth/youtube.force-ssl',
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
  'https://www.googleapis.com/auth/yt-analytics-monetary.readonly',
];

// ---------------------------------------------------------------------------
// Credentials / token helpers
// ---------------------------------------------------------------------------

export function loadCredentials(): { clientId: string; clientSecret: string } {
  const credentialsPath = path.join(PROJECT_ROOT, 'key.json');
  if (fs.existsSync(credentialsPath)) {
    try {
      const credentials = JSON.parse(fs.readFileSync(credentialsPath, 'utf8'));
      const key = credentials.installed || credentials.web;
      if (key && key.client_id && key.client_secret) {
        return { clientId: key.client_id, clientSecret: key.client_secret };
      }
    } catch (e) {
      console.error('Failed to parse key.json:', e);
    }
  }
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    console.error('No key.json found. Please place one in the project root.');
    process.exit(1);
  }
  return { clientId, clientSecret };
}

export function loadRefreshToken(): string | null {
  const tokenPath = path.join(PROJECT_ROOT, 'token.json');
  if (fs.existsSync(tokenPath)) {
    try {
      const token = JSON.parse(fs.readFileSync(tokenPath, 'utf8'));
      if (token.refresh_token) return token.refresh_token;
    } catch (e) {
      console.error('Failed to parse token.json:', e);
    }
  }
  return process.env.GOOGLE_REFRESH_TOKEN || null;
}

export async function saveTokens(tokens: {
  refresh_token?: string | null;
  access_token?: string | null;
  expiry_date?: number | null;
  scope?: string | null;
}) {
  await acquireTokenLock();
  try {
    const tokenPath = path.join(PROJECT_ROOT, 'token.json');
    const existing = loadFullTokens();
    const merged = { ...existing, ...tokens };
    fs.writeFileSync(tokenPath, JSON.stringify(merged, null, 2));
  } finally {
    releaseTokenLock();
  }
}

export function loadFullTokens(): Record<string, any> {
  const tokenPath = path.join(PROJECT_ROOT, 'token.json');
  if (fs.existsSync(tokenPath)) {
    try {
      return JSON.parse(fs.readFileSync(tokenPath, 'utf8'));
    } catch (e) {
      console.error('Failed to parse token.json:', e);
    }
  }
  return {};
}

export function deleteTokens() {
  const tokenPath = path.join(PROJECT_ROOT, 'token.json');
  if (fs.existsSync(tokenPath)) {
    try {
      fs.unlinkSync(tokenPath);
    } catch (e) {
      console.error('Failed to delete token.json');
    }
  }
}

// Simple mutex for token file operations
let tokenWriteLock = false;
const tokenWriteQueue: Array<() => void> = [];

function acquireTokenLock(): Promise<void> {
  return new Promise((resolve) => {
    if (!tokenWriteLock) {
      tokenWriteLock = true;
      resolve();
    } else {
      tokenWriteQueue.push(resolve);
    }
  });
}

function releaseTokenLock() {
  if (tokenWriteQueue.length > 0) {
    const next = tokenWriteQueue.shift()!;
    next();
  } else {
    tokenWriteLock = false;
  }
}

export function checkScopesValid(): boolean {
  const fullTokens = loadFullTokens();
  if (!fullTokens.scope) return false;
  const tokenScopes = fullTokens.scope.split(/\s+/);
  return SCOPES.every((required) => tokenScopes.includes(required));
}

// ---------------------------------------------------------------------------
// Service Account detection
// ---------------------------------------------------------------------------

export function getServiceAccountPath(): string | null {
  // Check common service account file locations
  const candidates = [
    'service-account.json',
    'sa.json',
    'credentials.json',  // gcloud default
  ];
  for (const name of candidates) {
    const p = path.join(PROJECT_ROOT, name);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export function getImpersonatedUser(): string | null {
  return process.env.GOOGLE_IMPERSONATE_USER || null;
}

// ---------------------------------------------------------------------------
// Auth method detection
// ---------------------------------------------------------------------------

export type AuthMethod = 'oauth' | 'service-account';

export function detectAuthMethod(): AuthMethod {
  if (getServiceAccountPath()) return 'service-account';
  return 'oauth';
}

// ---------------------------------------------------------------------------
// OAuth2 browser authentication
// ---------------------------------------------------------------------------

async function openBrowser(url: string) {
  try {
    const open = (await import('open')).default;
    await open(url, { wait: false });
  } catch {
    console.error(
      `Could not open browser automatically. Please visit:\n${url}`
    );
  }
}

export async function authenticate(forceReauth = false): Promise<string> {
  const { clientId, clientSecret } = loadCredentials();
  if (!forceReauth) {
    const existing = loadRefreshToken();
    if (existing) return existing;
  }

  console.error('Starting browser authentication...');

  return new Promise<string>((resolve, reject) => {
    const oauth2Client = new google.auth.OAuth2(
      clientId,
      clientSecret,
      REDIRECT_URI
    );
    const state = crypto.randomBytes(32).toString('hex');
    const authorizeUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: SCOPES,
      prompt: 'consent',
      state,
    });

    const server = http.createServer(async (req, res) => {
      try {
        if (!req.url) throw new Error('No URL in request');
        const parsedUrl = new URL(
          req.url,
          `http://${req.headers.host || 'localhost'}`
        );
        const code = parsedUrl.searchParams.get('code');
        const returnedState = parsedUrl.searchParams.get('state');

        if (returnedState !== state) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<html><body><h1>Error: Invalid state parameter</h1></body></html>');
          server.close();
          reject(new Error('OAuth state mismatch - possible CSRF attack'));
          return;
        }

        if (code) {
          const { tokens } = await oauth2Client.getToken(code as string);
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
          });
          res.end(
            '<html><body><h1>Authentication Successful!</h1><p>You can close this tab and the terminal. The server will work automatically from now on.</p></body></html>'
          );

          if (tokens.refresh_token) {
            saveTokens(tokens);
            console.error('\n=== SUCCESS ===');
            console.error('Refresh token saved to token.json');
            console.error('================\n');
            server.close();
            resolve(tokens.refresh_token);
          } else {
            saveTokens(tokens);
            res.writeHead(200, {
              'Content-Type': 'text/html; charset=utf-8',
            });
            res.end(
              '<html><body><h1>Partial Success</h1><p>No refresh token received. You may need to re-authorize.</p></body></html>'
            );
            server.close();
            resolve(tokens.access_token || '');
          }
        } else {
          res.writeHead(400, {
            'Content-Type': 'text/html; charset=utf-8',
          });
          res.end(
            '<html><body><h1>Error: No auth code received</h1></body></html>'
          );
        }
      } catch (e: any) {
        res.writeHead(500, {
          'Content-Type': 'text/html; charset=utf-8',
        });
        const escaped = (e.message || 'Unknown error')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
        res.end(
          `<html><body><h1>Error</h1><p>${escaped}</p></body></html>`
        );
        server.close();
        reject(e);
      }
    }).listen(3456, '127.0.0.1', () => {
      console.error('Opening browser for authentication...');
      openBrowser(authorizeUrl);
    });

    server.on('error', reject);

    setTimeout(() => {
      server.close();
      reject(new Error('Authentication timed out after 5 minutes'));
    }, 5 * 60 * 1000);
  });
}

// ---------------------------------------------------------------------------
// Service Account authentication
// ---------------------------------------------------------------------------

export async function authenticateServiceAccount(): Promise<OAuth2Client> {
  const saPath = getServiceAccountPath();
  if (!saPath) {
    throw new Error(
      'No service account key found. Place service-account.json, sa.json, or credentials.json in the project root.'
    );
  }

  console.error(`Using service account: ${saPath}`);

  const saKey = JSON.parse(fs.readFileSync(saPath, 'utf8'));
  const impersonateUser = getImpersonatedUser();

  // Build auth options
  const authOptions: any = {
    keyFile: saPath,
    scopes: SCOPES,
  };

  // Domain-wide delegation: impersonate a specific user
  if (impersonateUser) {
    authOptions.subject = impersonateUser;
    console.error(`Impersonating user: ${impersonateUser}`);
  }

  const auth = new GoogleAuth(authOptions);
  const authClient = await auth.getClient();

  console.error('Service account authentication successful');
  return authClient as unknown as OAuth2Client;
}
