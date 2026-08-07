/**
 * YouTube Reporting API v1 MCP Service Module
 *
 * Provides tools for managing YouTube reporting jobs and retrieving reports:
 * - Report Types: list available report types
 * - Reporting Jobs: create, list, delete reporting jobs
 * - Reports: list and download reports
 */

import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';
import { google } from 'googleapis';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: any;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const YOUTUBE_REPORTING_SCOPES = [
  'https://www.googleapis.com/auth/yt-analytics.readonly',
  'https://www.googleapis.com/auth/yt-analytics-monetary.readonly',
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function ok(data: any) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
}

function fail(message: string): never {
  throw new McpError(ErrorCode.InternalError, message);
}

/**
 * Thin wrapper around oauth2Client.request for YouTube Reporting API v1 REST calls.
 */
async function reportingRequest(
  oauth2Client: any,
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: Record<string, unknown>,
  params?: Record<string, string>,
) {
  try {
    const url = new URL(`https://youtubereporting.googleapis.com/v1${path}`);
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        url.searchParams.set(k, v);
      }
    }
    const res = await oauth2Client.request({
      method,
      url: url.toString(),
      headers: { 'Content-Type': 'application/json' },
      data: body,
    });
    return res.data;
  } catch (err: any) {
    const status = err.code || err.response?.status || 'unknown';
    const detail = err.errors?.[0]?.message || err.message || String(err);
    fail(`YouTube Reporting API error (${status}): ${detail}`);
  }
}

// ---------------------------------------------------------------------------
// Tool Definitions
// ---------------------------------------------------------------------------

const tools: ToolDefinition[] = [
  // ==================== REPORT TYPES ====================
  {
    name: 'youtube_reporting_list_report_types',
    description:
      'List available report types that can be used to create reporting jobs. Report types define the data that will be included in reports (e.g., channel_basic_a2, content_owner_audio_a2). (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        onBehalfOfContentOwner: {
          type: 'string',
          description: 'Content owner ID for delegated access',
        },
      },
      required: [],
    },
  },

  // ==================== REPORTING JOBS ====================
  {
    name: 'youtube_reporting_list_jobs',
    description:
      'List all reporting jobs for the authenticated user or content owner. Reporting jobs define what data is collected and how often. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        onBehalfOfContentOwner: {
          type: 'string',
          description: 'Content owner ID for delegated access',
        },
      },
      required: [],
    },
  },
  {
    name: 'youtube_reporting_create_job',
    description:
      'Create a new reporting job. A reporting job specifies which report type to use and how frequently reports should be generated. Reports are typically generated daily. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        reportTypeId: {
          type: 'string',
          description: 'Report type ID (e.g., "channel_basic_a2" for basic channel analytics, "content_owner_audio_a2" for audio content owner reports)',
        },
        name: {
          type: 'string',
          description: 'Descriptive name for the reporting job',
        },
        onBehalfOfContentOwner: {
          type: 'string',
          description: 'Content owner ID for delegated access',
        },
      },
      required: ['reportTypeId', 'name'],
    },
  },
  {
    name: 'youtube_reporting_get_job',
    description:
      'Get details of a specific reporting job by ID. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        jobId: {
          type: 'string',
          description: 'Reporting job ID',
        },
        onBehalfOfContentOwner: {
          type: 'string',
          description: 'Content owner ID for delegated access',
        },
      },
      required: ['jobId'],
    },
  },
  {
    name: 'youtube_reporting_delete_job',
    description:
      'Delete a reporting job. This stops future reports from being generated for this job. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        jobId: {
          type: 'string',
          description: 'Reporting job ID to delete',
        },
        onBehalfOfContentOwner: {
          type: 'string',
          description: 'Content owner ID for delegated access',
        },
      },
      required: ['jobId'],
    },
  },

  // ==================== REPORTS ====================
  {
    name: 'youtube_reporting_list_reports',
    description:
      'List reports generated by a specific reporting job. Reports are typically generated daily and contain analytics data. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        jobId: {
          type: 'string',
          description: 'Reporting job ID',
        },
        createdAfter: {
          type: 'string',
          description: 'RFC 3339 timestamp - only return reports created after this time',
        },
        onBehalfOfContentOwner: {
          type: 'string',
          description: 'Content owner ID for delegated access',
        },
      },
      required: ['jobId'],
    },
  },
  {
    name: 'youtube_reporting_get_report',
    description:
      'Get metadata for a specific report, including download URL. Use the downloadUrl to download the actual report data as a CSV file. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        jobId: {
          type: 'string',
          description: 'Reporting job ID',
        },
        reportId: {
          type: 'string',
          description: 'Report ID',
        },
        onBehalfOfContentOwner: {
          type: 'string',
          description: 'Content owner ID for delegated access',
        },
      },
      required: ['jobId', 'reportId'],
    },
  },
];

// ---------------------------------------------------------------------------
// Execute Tool
// ---------------------------------------------------------------------------

export async function executeTool(
  name: string,
  args: any,
  oauth2Client: any,
): Promise<any> {
  switch (name) {
    // ==================== REPORT TYPES ====================
    case 'youtube_reporting_list_report_types': {
      const params: Record<string, string> = {};
      if (args.onBehalfOfContentOwner) params.onBehalfOfContentOwner = args.onBehalfOfContentOwner;
      return ok(await reportingRequest(oauth2Client, 'GET', '/reportTypes', undefined, params));
    }

    // ==================== REPORTING JOBS ====================
    case 'youtube_reporting_list_jobs': {
      const params: Record<string, string> = {};
      if (args.onBehalfOfContentOwner) params.onBehalfOfContentOwner = args.onBehalfOfContentOwner;
      return ok(await reportingRequest(oauth2Client, 'GET', '/jobs', undefined, params));
    }
    case 'youtube_reporting_create_job': {
      const body: any = {
        reportTypeId: args.reportTypeId,
        name: args.name,
      };
      const params: Record<string, string> = {};
      if (args.onBehalfOfContentOwner) params.onBehalfOfContentOwner = args.onBehalfOfContentOwner;
      return ok(await reportingRequest(oauth2Client, 'POST', '/jobs', body, params));
    }
    case 'youtube_reporting_get_job': {
      const params: Record<string, string> = {};
      if (args.onBehalfOfContentOwner) params.onBehalfOfContentOwner = args.onBehalfOfContentOwner;
      return ok(await reportingRequest(oauth2Client, 'GET', `/jobs/${args.jobId}`, undefined, params));
    }
    case 'youtube_reporting_delete_job': {
      const params: Record<string, string> = {};
      if (args.onBehalfOfContentOwner) params.onBehalfOfContentOwner = args.onBehalfOfContentOwner;
      return ok(await reportingRequest(oauth2Client, 'DELETE', `/jobs/${args.jobId}`, undefined, params));
    }

    // ==================== REPORTS ====================
    case 'youtube_reporting_list_reports': {
      const params: Record<string, string> = {};
      if (args.createdAfter) params.createdAfter = args.createdAfter;
      if (args.onBehalfOfContentOwner) params.onBehalfOfContentOwner = args.onBehalfOfContentOwner;
      return ok(await reportingRequest(oauth2Client, 'GET', `/jobs/${args.jobId}/reports`, undefined, params));
    }
    case 'youtube_reporting_get_report': {
      const params: Record<string, string> = {};
      if (args.onBehalfOfContentOwner) params.onBehalfOfContentOwner = args.onBehalfOfContentOwner;
      return ok(await reportingRequest(oauth2Client, 'GET', `/jobs/${args.jobId}/reports/${args.reportId}`, undefined, params));
    }

    default:
      fail(`Unknown YouTube Reporting tool: ${name}`);
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function getTools(): ToolDefinition[] {
  return tools;
}

export { YOUTUBE_REPORTING_SCOPES };
