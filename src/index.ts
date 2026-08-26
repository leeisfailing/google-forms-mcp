#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import { google } from 'googleapis';
import { OAuth2Client } from 'google-auth-library';

// Auth utilities
import {
  loadCredentials,
  loadFullTokens,
  saveTokens,
  deleteTokens,
  checkScopesValid,
  authenticate,
  authenticateServiceAccount,
  detectAuthMethod,
} from './auth.js';

// Service module imports
import * as formsService from './services/forms.js';
import * as sheetsService from './services/sheets.js';
import * as driveService from './services/drive.js';
import * as calendarService from './services/calendar.js';
import * as docsService from './services/docs.js';
import * as slidesService from './services/slides.js';
import * as classroomService from './services/classroom.js';
import * as meetService from './services/meet.js';
import * as labelsService from './services/labels.js';
import * as gmailService from './services/gmail.js';
import * as youtubeService from './services/youtube.js';
import * as youtubeAnalyticsService from './services/youtubeAnalytics.js';
import * as youtubeReportingService from './services/youtubeReporting.js';

// Re-export auth utilities for consumers
export {
  loadCredentials,
  loadFullTokens,
  saveTokens,
  deleteTokens,
  checkScopesValid,
  authenticate,
  authenticateServiceAccount,
  detectAuthMethod,
};

// ---------------------------------------------------------------------------
// Service module type
// ---------------------------------------------------------------------------
interface ServiceModule {
  getTools(): Array<{
    name: string;
    description: string;
    inputSchema: any;
  }>;
  executeTool(name: string, args: any, oauth2Client: any): Promise<any>;
}

// ---------------------------------------------------------------------------
// GoogleMCPServer
// ---------------------------------------------------------------------------

const { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET } =
  loadCredentials();

export class GoogleMCPServer {
  private server: Server;
  private oauth2Client: any;

  // Google API service clients
  private forms: any;
  private sheets: any;
  private drive: any;
  private calendar: any;
  private docs: any;
  private slides: any;
  private classroom: any;
  private youtube: any;
  private youtubeAnalytics: any;
  private youtubeReporting: any;

  // Service modules for tool dispatch
  private services: ServiceModule[] = [];

  // Tool name -> service module lookup
  private toolRegistry: Map<
    string,
    ServiceModule
  > = new Map();

  // Re-auth tracking
  private reauthAttempts = 0;
  private static readonly MAX_REAUTH_ATTEMPTS = 3;
  private isServiceAccount = false;

  /**
   * Create a GoogleMCPServer.
   * @param authInput - Either a refresh token string OR a pre-configured OAuth2Client
   */
  constructor(authInput: string | OAuth2Client) {
    // MCP Server
    this.server = new Server(
      {
        name: 'google-mcp',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    // Auth client setup
    if (typeof authInput === 'string') {
      // OAuth2 with refresh token
      this.oauth2Client = new google.auth.OAuth2(
        CLIENT_ID,
        CLIENT_SECRET
      );
      this.oauth2Client.setCredentials({
        refresh_token: authInput,
      });

      // Persist refreshed tokens
      this.oauth2Client.on('tokens', (tokens: any) => {
        saveTokens(tokens).catch((e) => {
          console.error('Failed to save tokens');
        });
      });
    } else {
      // Service account or pre-configured client
      this.oauth2Client = authInput;
      this.isServiceAccount = true;
    }

    // Initialise all Google API service clients
    this.forms = google.forms({
      version: 'v1',
      auth: this.oauth2Client,
    });

    this.sheets = google.sheets({
      version: 'v4',
      auth: this.oauth2Client,
    });

    this.drive = google.drive({
      version: 'v3',
      auth: this.oauth2Client,
    });

    this.calendar = google.calendar({
      version: 'v3',
      auth: this.oauth2Client,
    });

    this.docs = google.docs({
      version: 'v1',
      auth: this.oauth2Client,
    });

    this.slides = google.slides({
      version: 'v1',
      auth: this.oauth2Client,
    });

    this.classroom = google.classroom({
      version: 'v1',
      auth: this.oauth2Client,
    });

    this.youtube = google.youtube({
      version: 'v3',
      auth: this.oauth2Client,
    });

    this.youtubeAnalytics = google.youtubeAnalytics({
      version: 'v2',
      auth: this.oauth2Client,
    });

    this.youtubeReporting = google.youtubereporting({
      version: 'v1',
      auth: this.oauth2Client,
    });

    // Register service modules
    this.services = [
      formsService,
      sheetsService,
      driveService,
      calendarService,
      docsService,
      slidesService,
      classroomService,
      meetService,
      labelsService,
      gmailService,
      youtubeService,
      youtubeAnalyticsService,
      youtubeReportingService,
    ];

    // Build the tool -> service registry
    this.buildToolRegistry();

    // Wire up MCP handlers
    this.setupToolHandlers();

    // Error / shutdown handling
    this.server.onerror = (error: Error) =>
      console.error('[MCP Error]', error);
    process.on('SIGINT', async () => {
      await this.server.close();
      process.exit(0);
    });
  }

  // ---------------------------------------------------------------------------
  // Tool registry
  // ---------------------------------------------------------------------------

  private buildToolRegistry() {
    this.toolRegistry.clear();
    for (const service of this.services) {
      for (const tool of service.getTools()) {
        this.toolRegistry.set(tool.name, service);
      }
    }
    console.error(
      `Registered ${this.toolRegistry.size} tools from ${this.services.length} service modules`
    );
  }

  // ---------------------------------------------------------------------------
  // MCP handlers
  // ---------------------------------------------------------------------------

  private setupToolHandlers() {
    // ListTools -- merge all tool definitions from every service
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      const allTools = this.services.flatMap((s) => s.getTools());
      return { tools: allTools };
    });

    // CallTool -- dispatch to the correct service
    this.server.setRequestHandler(
      CallToolRequestSchema,
      async (request: any) => {
        try {
          return await this.executeTool(
            request.params.name,
            request.params.arguments
          );
        } catch (error: any) {
          // ----- Re-auth on invalid / expired grant (OAuth only) -----
          if (
            !this.isServiceAccount &&
            (error.message?.includes('invalid_grant') ||
             error.message?.includes('Token has been expired or revoked'))
          ) {
            if (
              this.reauthAttempts >=
              GoogleMCPServer.MAX_REAUTH_ATTEMPTS
            ) {
              return {
                content: [
                  {
                    type: 'text' as const,
                    text: `Re-authentication failed after ${GoogleMCPServer.MAX_REAUTH_ATTEMPTS} attempts. Please delete token.json manually and restart the server.`,
                  },
                ],
                isError: true,
              };
            }
            this.reauthAttempts++;
            console.error(
              `Refresh token invalid. Starting re-authentication (attempt ${this.reauthAttempts}/${GoogleMCPServer.MAX_REAUTH_ATTEMPTS})...`
            );
            try {
              deleteTokens();
              const newToken = await authenticate(true);
              this.reauthAttempts = 0;
              this.oauth2Client.setCredentials({
                refresh_token: newToken,
              });
              return await this.executeTool(
                request.params.name,
                request.params.arguments
              );
            } catch (reauthError: any) {
              console.error('Re-authentication error:', reauthError);
              return {
                content: [
                  {
                    type: 'text' as const,
                    text: 'Re-authentication failed. Please delete token.json and restart the server.',
                  },
                ],
                isError: true,
              };
            }
          }

          // ----- Known MCP errors -----
          if (error instanceof McpError) {
            return {
              content: [
                { type: 'text' as const, text: `Error: ${error.message}` },
              ],
              isError: true,
            };
          }

          // ----- Catch-all -----
          console.error('Error in tool execution:', error);
          return {
            content: [
              {
                type: 'text' as const,
                text: `Error: ${error.message || 'Unknown error'}`,
              },
            ],
            isError: true,
          };
        }
      }
    );
  }

  // ---------------------------------------------------------------------------
  // Tool execution
  // ---------------------------------------------------------------------------

  private async executeTool(name: string, args: any) {
    // Normalize: accept `title` as alias for `questionTitle` on question tools
    if (
      args?.title &&
      !args.questionTitle &&
      name.startsWith('add_') &&
      name !== 'add_page_break' &&
      name !== 'add_section_header' &&
      name !== 'add_title_description' &&
      name !== 'add_image' &&
      name !== 'add_video'
    ) {
      args = { ...args, questionTitle: args.title };
    }
    const service = this.toolRegistry.get(name);
    if (!service) {
      throw new McpError(
        ErrorCode.MethodNotFound,
        `Unknown tool: ${name}`
      );
    }
    return await service.executeTool(name, args, this.oauth2Client);
  }

  // ---------------------------------------------------------------------------
  // Run
  // ---------------------------------------------------------------------------

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('Google MCP server running on stdio');
  }

  /**
   * Get the underlying MCP Server instance for custom transport binding.
   */
  getMcpServer(): Server {
    return this.server;
  }

  /**
   * Get the OAuth2 client for token management.
   */
  getOAuth2Client(): any {
    return this.oauth2Client;
  }
}

// ---------------------------------------------------------------------------
// Main — auto-detect auth method and start
// ---------------------------------------------------------------------------

(async () => {
  try {
    const method = detectAuthMethod();

    if (method === 'service-account') {
      // Service account — no browser, no refresh token
      const authClient = await authenticateServiceAccount();
      const server = new GoogleMCPServer(authClient);
      await server.run();
    } else {
      // OAuth2 — browser consent flow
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
