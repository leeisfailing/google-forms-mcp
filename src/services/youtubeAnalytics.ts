/**
 * YouTube Analytics API v2 MCP Service Module
 *
 * Provides tools for retrieving YouTube channel and video analytics:
 * - Reports: query channel and video metrics
 * - Groups: manage asset and channel groups
 * - Group Items: list items in groups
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

const YOUTUBE_ANALYTICS_SCOPES = [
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
 * Thin wrapper around oauth2Client.request for YouTube Analytics API v2 REST calls.
 */
async function analyticsRequest(
  oauth2Client: any,
  method: 'GET' | 'POST' | 'DELETE' | 'PUT',
  path: string,
  body?: Record<string, unknown>,
  params?: Record<string, string>,
) {
  try {
    const url = new URL(`https://youtubeanalytics.googleapis.com/v2${path}`);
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
    fail(`YouTube Analytics API error (${status}): ${detail}`);
  }
}

// ---------------------------------------------------------------------------
// Tool Definitions
// ---------------------------------------------------------------------------

const tools: ToolDefinition[] = [
  // ==================== REPORTS ====================
  {
    name: 'youtube_analytics_query_channel_report',
    description:
      'Query YouTube Analytics for a channel. Returns metrics like views, watch time, subscribers, revenue, and engagement. Supports date ranges, dimensions, filters, and sorting. (Cost: ~1-5 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        startDate: {
          type: 'string',
          description: 'Start date in YYYY-MM-DD format',
        },
        endDate: {
          type: 'string',
          description: 'End date in YYYY-MM-DD format',
        },
        metrics: {
          type: 'string',
          description:
            'Comma-separated metrics: views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost,likes,dislikes,shares,comments,redViews,estimatedRevenue,estimatedAdRevenue,estimatedRedPartnerRevenue,grossRevenue',
          default: 'views,estimatedMinutesWatched,subscribersGained',
        },
        dimensions: {
          type: 'string',
          description: 'Comma-separated dimensions: video,playlist,country,city,insightDemographicAge,insightDemographicGender,insightTrafficSource,insightPlaybackLocation,day,week,month',
        },
        filters: {
          type: 'string',
          description: 'Filter expression (e.g., "video==VIDEO_ID", "country==US", "insightTrafficSource==YOUTUBE_SEARCH")',
        },
        sort: {
          type: 'string',
          description: 'Sort expression (e.g., "-views" for descending views, "day" for chronological)',
        },
        maxResults: {
          type: 'number',
          description: 'Maximum results (0-200)',
        },
        currency: {
          type: 'string',
          description: 'ISO 4217 currency code for revenue metrics (default: USD)',
        },
        startIndex: {
          type: 'number',
          description: 'Starting index for pagination (1-based)',
        },
      },
      required: ['startDate', 'endDate', 'metrics'],
    },
  },
  {
    name: 'youtube_analytics_query_video_report',
    description:
      'Query YouTube Analytics for a specific video. Returns video-level metrics including views, watch time, engagement, and revenue. (Cost: ~1-5 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: {
          type: 'string',
          description: 'Video ID to query',
        },
        startDate: {
          type: 'string',
          description: 'Start date in YYYY-MM-DD format',
        },
        endDate: {
          type: 'string',
          description: 'End date in YYYY-MM-DD format',
        },
        metrics: {
          type: 'string',
          description:
            'Comma-separated metrics: views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,dislikes,shares,comments',
          default: 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage',
        },
        dimensions: {
          type: 'string',
          description: 'Comma-separated dimensions: day,week,month,insightTrafficSource,insightPlaybackLocation',
        },
        filters: {
          type: 'string',
          description: 'Additional filters',
        },
        sort: {
          type: 'string',
          description: 'Sort expression',
        },
        maxResults: {
          type: 'number',
          description: 'Maximum results (0-200)',
        },
      },
      required: ['videoId', 'startDate', 'endDate', 'metrics'],
    },
  },
  {
    name: 'youtube_analytics_query_playlist_report',
    description:
      'Query YouTube Analytics for a specific playlist. Returns playlist-level metrics. (Cost: ~1-5 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        playlistId: {
          type: 'string',
          description: 'Playlist ID to query',
        },
        startDate: {
          type: 'string',
          description: 'Start date in YYYY-MM-DD format',
        },
        endDate: {
          type: 'string',
          description: 'End date in YYYY-MM-DD format',
        },
        metrics: {
          type: 'string',
          description:
            'Comma-separated metrics: views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,playlistStarts,playlistSavesAdded,playlistRemoves,viewsPerPlaylistStart',
          default: 'views,estimatedMinutesWatched,playlistStarts',
        },
        dimensions: {
          type: 'string',
          description: 'Comma-separated dimensions: day,week,month',
        },
        filters: {
          type: 'string',
          description: 'Additional filters',
        },
        sort: {
          type: 'string',
          description: 'Sort expression',
        },
        maxResults: {
          type: 'number',
          description: 'Maximum results (0-200)',
        },
      },
      required: ['playlistId', 'startDate', 'endDate', 'metrics'],
    },
  },
  {
    name: 'youtube_analytics_get_demographics',
    description:
      'Get demographic breakdown (age and gender) for a channel within a date range. (Cost: ~1-5 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        startDate: {
          type: 'string',
          description: 'Start date in YYYY-MM-DD format',
        },
        endDate: {
          type: 'string',
          description: 'End date in YYYY-MM-DD format',
        },
        metric: {
          type: 'string',
          description: 'Metric to use (default: estimatedMinutesWatched)',
          default: 'estimatedMinutesWatched',
        },
      },
      required: ['startDate', 'endDate'],
    },
  },
  {
    name: 'youtube_analytics_get_traffic_sources',
    description:
      'Get traffic source breakdown for a channel. Shows how viewers found your videos. (Cost: ~1-5 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        startDate: {
          type: 'string',
          description: 'Start date in YYYY-MM-DD format',
        },
        endDate: {
          type: 'string',
          description: 'End date in YYYY-MM-DD format',
        },
        metrics: {
          type: 'string',
          description: 'Metrics (default: views)',
          default: 'views',
        },
        filters: {
          type: 'string',
          description: 'Additional filters (e.g., "video==VIDEO_ID")',
        },
      },
      required: ['startDate', 'endDate'],
    },
  },
  {
    name: 'youtube_analytics_get_geography',
    description:
      'Get geographic breakdown (country, region, city) for a channel. (Cost: ~1-5 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        startDate: {
          type: 'string',
          description: 'Start date in YYYY-MM-DD format',
        },
        endDate: {
          type: 'string',
          description: 'End date in YYYY-MM-DD format',
        },
        metrics: {
          type: 'string',
          description: 'Metrics (default: views,estimatedMinutesWatched)',
          default: 'views,estimatedMinutesWatched',
        },
        dimensions: {
          type: 'string',
          description: 'Dimensions (default: country)',
          default: 'country',
        },
        maxResults: {
          type: 'number',
          description: 'Maximum results (0-200)',
        },
      },
      required: ['startDate', 'endDate'],
    },
  },
  {
    name: 'youtube_analytics_get_device_types',
    description:
      'Get device type breakdown (desktop, mobile, tablet, TV, game console, etc.) for a channel. (Cost: ~1-5 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        startDate: {
          type: 'string',
          description: 'Start date in YYYY-MM-DD format',
        },
        endDate: {
          type: 'string',
          description: 'End date in YYYY-MM-DD format',
        },
        metrics: {
          type: 'string',
          description: 'Metrics (default: views)',
          default: 'views',
        },
      },
      required: ['startDate', 'endDate'],
    },
  },
  {
    name: 'youtube_analytics_get_operating_systems',
    description:
      'Get operating system breakdown (Windows, macOS, iOS, Android, Linux, etc.) for a channel. (Cost: ~1-5 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        startDate: {
          type: 'string',
          description: 'Start date in YYYY-MM-DD format',
        },
        endDate: {
          type: 'string',
          description: 'End date in YYYY-MM-DD format',
        },
        metrics: {
          type: 'string',
          description: 'Metrics (default: views)',
          default: 'views',
        },
      },
      required: ['startDate', 'endDate'],
    },
  },
  {
    name: 'youtube_analytics_get_browsers',
    description:
      'Get browser breakdown (Chrome, Firefox, Safari, Edge, etc.) for a channel. (Cost: ~1-5 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        startDate: {
          type: 'string',
          description: 'Start date in YYYY-MM-DD format',
        },
        endDate: {
          type: 'string',
          description: 'End date in YYYY-MM-DD format',
        },
        metrics: {
          type: 'string',
          description: 'Metrics (default: views)',
          default: 'views',
        },
      },
      required: ['startDate', 'endDate'],
    },
  },

  // ==================== GROUPS ====================
  {
    name: 'youtube_analytics_list_groups',
    description:
      'List asset groups or channel groups for the authenticated user. (Cost: ~1-5 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        groupTypeId: {
          type: 'string',
          description: 'Group type ID: "dfY3lVAO" for asset groups, "619q3qyV" for channel groups',
        },
        pageToken: {
          type: 'string',
          description: 'Page token for pagination',
        },
        maxResults: {
          type: 'number',
          description: 'Maximum results (0-200)',
        },
      },
      required: ['groupTypeId'],
    },
  },
  {
    name: 'youtube_analytics_create_group',
    description:
      'Create a new asset or channel group. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        groupTypeId: {
          type: 'string',
          description: 'Group type ID: "dfY3lVAO" for asset groups, "619q3qyV" for channel groups',
        },
        title: {
          type: 'string',
          description: 'Group title',
        },
      },
      required: ['groupTypeId', 'title'],
    },
  },
  {
    name: 'youtube_analytics_update_group',
    description:
      'Update an existing asset or channel group title. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        groupId: {
          type: 'string',
          description: 'Group ID to update',
        },
        title: {
          type: 'string',
          description: 'New group title',
        },
      },
      required: ['groupId', 'title'],
    },
  },
  {
    name: 'youtube_analytics_delete_group',
    description:
      'Delete an asset or channel group. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        groupId: {
          type: 'string',
          description: 'Group ID to delete',
        },
      },
      required: ['groupId'],
    },
  },

  // ==================== GROUP ITEMS ====================
  {
    name: 'youtube_analytics_list_group_items',
    description:
      'List items (videos, channels, or assets) in a group. (Cost: ~1-5 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        groupId: {
          type: 'string',
          description: 'Group ID to list items for',
        },
        pageToken: {
          type: 'string',
          description: 'Page token for pagination',
        },
        maxResults: {
          type: 'number',
          description: 'Maximum results (0-200)',
        },
      },
      required: ['groupId'],
    },
  },
  {
    name: 'youtube_analytics_add_group_items',
    description:
      'Add items (videos, channels, or assets) to a group. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        groupId: {
          type: 'string',
          description: 'Group ID to add items to',
        },
        items: {
          type: 'string',
          description: 'Comma-separated item IDs (video IDs, channel IDs, or asset IDs)',
        },
      },
      required: ['groupId', 'items'],
    },
  },
  {
    name: 'youtube_analytics_delete_group_items',
    description:
      'Remove items from a group. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'string',
          description: 'Channel ID in format "channel==MINE" or "channel==CHANNEL_ID"',
          default: 'channel==MINE',
        },
        groupId: {
          type: 'string',
          description: 'Group ID to remove items from',
        },
        items: {
          type: 'string',
          description: 'Comma-separated item IDs to remove',
        },
      },
      required: ['groupId', 'items'],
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
    // ==================== REPORTS ====================
    case 'youtube_analytics_query_channel_report': {
      const params: Record<string, string> = {
        ids: args.ids || 'channel==MINE',
        startDate: args.startDate,
        endDate: args.endDate,
        metrics: args.metrics || 'views,estimatedMinutesWatched,subscribersGained',
      };
      if (args.dimensions) params.dimensions = args.dimensions;
      if (args.filters) params.filters = args.filters;
      if (args.sort) params.sort = args.sort;
      if (args.maxResults) params.maxResults = String(args.maxResults);
      if (args.currency) params.currency = args.currency;
      if (args.startIndex) params.startIndex = String(args.startIndex);
      return ok(await analyticsRequest(oauth2Client, 'GET', '/reports', undefined, params));
    }
    case 'youtube_analytics_query_video_report': {
      if (!args.videoId) throw new McpError(ErrorCode.InvalidParams, 'videoId is required');
      if (!/^[a-zA-Z0-9_-]+$/.test(args.videoId)) {
        throw new McpError(ErrorCode.InvalidParams, 'videoId contains invalid characters');
      }
      const params: Record<string, string> = {
        ids: args.ids || 'channel==MINE',
        startDate: args.startDate,
        endDate: args.endDate,
        metrics: args.metrics || 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage',
        filters: `video==${args.videoId}`,
      };
      if (args.dimensions) params.dimensions = args.dimensions;
      if (args.sort) params.sort = args.sort;
      if (args.maxResults) params.maxResults = String(args.maxResults);
      return ok(await analyticsRequest(oauth2Client, 'GET', '/reports', undefined, params));
    }
    case 'youtube_analytics_query_playlist_report': {
      if (!args.playlistId) throw new McpError(ErrorCode.InvalidParams, 'playlistId is required');
      if (!/^[a-zA-Z0-9_-]+$/.test(args.playlistId)) {
        throw new McpError(ErrorCode.InvalidParams, 'playlistId contains invalid characters');
      }
      const params: Record<string, string> = {
        ids: args.ids || 'channel==MINE',
        startDate: args.startDate,
        endDate: args.endDate,
        metrics: args.metrics || 'views,estimatedMinutesWatched,playlistStarts',
        filters: `playlist==${args.playlistId}`,
      };
      if (args.dimensions) params.dimensions = args.dimensions;
      if (args.sort) params.sort = args.sort;
      if (args.maxResults) params.maxResults = String(args.maxResults);
      return ok(await analyticsRequest(oauth2Client, 'GET', '/reports', undefined, params));
    }
    case 'youtube_analytics_get_demographics': {
      const params: Record<string, string> = {
        ids: args.ids || 'channel==MINE',
        startDate: args.startDate,
        endDate: args.endDate,
        metrics: args.metric || 'estimatedMinutesWatched',
        dimensions: 'age,gender',
      };
      return ok(await analyticsRequest(oauth2Client, 'GET', '/reports', undefined, params));
    }
    case 'youtube_analytics_get_traffic_sources': {
      const params: Record<string, string> = {
        ids: args.ids || 'channel==MINE',
        startDate: args.startDate,
        endDate: args.endDate,
        metrics: args.metrics || 'views',
        dimensions: 'insightTrafficSource',
      };
      if (args.filters) params.filters = args.filters;
      return ok(await analyticsRequest(oauth2Client, 'GET', '/reports', undefined, params));
    }
    case 'youtube_analytics_get_geography': {
      const params: Record<string, string> = {
        ids: args.ids || 'channel==MINE',
        startDate: args.startDate,
        endDate: args.endDate,
        metrics: args.metrics || 'views,estimatedMinutesWatched',
        dimensions: args.dimensions || 'country',
      };
      if (args.maxResults) params.maxResults = String(args.maxResults);
      return ok(await analyticsRequest(oauth2Client, 'GET', '/reports', undefined, params));
    }
    case 'youtube_analytics_get_device_types': {
      const params: Record<string, string> = {
        ids: args.ids || 'channel==MINE',
        startDate: args.startDate,
        endDate: args.endDate,
        metrics: args.metrics || 'views',
        dimensions: 'deviceType',
      };
      return ok(await analyticsRequest(oauth2Client, 'GET', '/reports', undefined, params));
    }
    case 'youtube_analytics_get_operating_systems': {
      const params: Record<string, string> = {
        ids: args.ids || 'channel==MINE',
        startDate: args.startDate,
        endDate: args.endDate,
        metrics: args.metrics || 'views',
        dimensions: 'operatingSystem',
      };
      return ok(await analyticsRequest(oauth2Client, 'GET', '/reports', undefined, params));
    }
    case 'youtube_analytics_get_browsers': {
      const params: Record<string, string> = {
        ids: args.ids || 'channel==MINE',
        startDate: args.startDate,
        endDate: args.endDate,
        metrics: args.metrics || 'views',
        dimensions: 'browser',
      };
      return ok(await analyticsRequest(oauth2Client, 'GET', '/reports', undefined, params));
    }

    // ==================== GROUPS ====================
    case 'youtube_analytics_list_groups': {
      const params: Record<string, string> = {
        ids: args.ids || 'channel==MINE',
        groupTypeId: args.groupTypeId,
      };
      if (args.pageToken) params.pageToken = args.pageToken;
      if (args.maxResults) params.maxResults = String(args.maxResults);
      return ok(await analyticsRequest(oauth2Client, 'GET', '/groups', undefined, params));
    }
    case 'youtube_analytics_create_group': {
      const body: any = {
        snippet: {
          title: args.title,
          type: args.groupTypeId,
        },
      };
      const params = { ids: args.ids || 'channel==MINE' };
      return ok(await analyticsRequest(oauth2Client, 'POST', '/groups', body, params));
    }
    case 'youtube_analytics_update_group': {
      const body: any = {
        id: args.groupId,
        snippet: {
          title: args.title,
        },
      };
      const params = { ids: args.ids || 'channel==MINE' };
      return ok(await analyticsRequest(oauth2Client, 'PUT', '/groups', body, params));
    }
    case 'youtube_analytics_delete_group': {
      const params = {
        ids: args.ids || 'channel==MINE',
        groupId: args.groupId,
      };
      return ok(await analyticsRequest(oauth2Client, 'DELETE', '/groups', undefined, params));
    }

    // ==================== GROUP ITEMS ====================
    case 'youtube_analytics_list_group_items': {
      const params: Record<string, string> = {
        ids: args.ids || 'channel==MINE',
        groupId: args.groupId,
      };
      if (args.pageToken) params.pageToken = args.pageToken;
      if (args.maxResults) params.maxResults = String(args.maxResults);
      return ok(await analyticsRequest(oauth2Client, 'GET', '/groups/items', undefined, params));
    }
    case 'youtube_analytics_add_group_items': {
      const items = args.items.split(',').map((id: string) => ({ id: id.trim() }));
      const body: any = {
        items,
      };
      const params = {
        ids: args.ids || 'channel==MINE',
        groupId: args.groupId,
      };
      return ok(await analyticsRequest(oauth2Client, 'POST', '/groups/items', body, params));
    }
    case 'youtube_analytics_delete_group_items': {
      const items = args.items.split(',').map((id: string) => ({ id: id.trim() }));
      const body: any = {
        items,
      };
      const params = {
        ids: args.ids || 'channel==MINE',
        groupId: args.groupId,
      };
      return ok(await analyticsRequest(oauth2Client, 'DELETE', '/groups/items', body, params));
    }

    default:
      fail(`Unknown YouTube Analytics tool: ${name}`);
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function getTools(): ToolDefinition[] {
  return tools;
}

export { YOUTUBE_ANALYTICS_SCOPES };
