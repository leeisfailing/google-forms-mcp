/**
 * YouTube Data API v3 MCP Service Module
 *
 * Provides tools for managing YouTube content including:
 * - Videos: list, get, update, delete, rate, report
 * - Playlists: list, get, create, update, delete, items
 * - Channels: list, get, update
 * - Comments: list, insert, update, delete, set moderation status
 * - Comment Threads: list, insert, update
 * - Subscriptions: list, insert, delete
 * - Search: videos, channels, playlists
 * - Live Streaming: broadcasts, streams, chat messages
 * - Captions: list, get, insert, update, delete, download
 * - Video Categories: list
 * - Thumbnails: set
 * - i18n: languages, regions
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

const YOUTUBE_SCOPES = [
  'https://www.googleapis.com/auth/youtube',
  'https://www.googleapis.com/auth/youtube.force-ssl',
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/youtubepartner',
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
 * Thin wrapper around oauth2Client.request for YouTube Data API v3 REST calls.
 */
async function youtubeRequest(
  oauth2Client: any,
  method: 'GET' | 'POST' | 'DELETE' | 'PATCH' | 'PUT',
  path: string,
  body?: Record<string, unknown>,
  params?: Record<string, string>,
) {
  try {
    const url = new URL(`https://www.googleapis.com/youtube/v3${path}`);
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
    fail(`YouTube API error (${status}): ${detail}`);
  }
}

// ---------------------------------------------------------------------------
// Tool Definitions
// ---------------------------------------------------------------------------

const tools: ToolDefinition[] = [
  // ==================== VIDEOS ====================
  {
    name: 'youtube_list_videos',
    description: 'Retrieve a list of videos that match the API request parameters. Returns video metadata including titles, descriptions, thumbnails, and statistics. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        chart: { type: 'string', enum: ['mostPopular'], description: 'Chart to return (mostPopular for trending videos)' },
        myRating: { type: 'string', enum: ['like', 'dislike'], description: 'Videos rated by the authenticated user' },
        id: { type: 'string', description: 'Comma-separated list of video IDs (max 50)' },
        part: { type: 'string', description: 'Comma-separated list of resource properties (snippet,contentDetails,statistics,status,topicDetails)', default: 'snippet,contentDetails,statistics' },
        maxResults: { type: 'number', description: 'Maximum results (0-50)', default: 5 },
        pageToken: { type: 'string', description: 'Page token for pagination' },
        regionCode: { type: 'string', description: 'ISO 3166-1 alpha-2 country code' },
        videoCategoryId: { type: 'string', description: 'Video category ID' },
      },
      required: [],
    },
  },
  {
    name: 'youtube_get_video',
    description: 'Retrieve detailed information about a specific video by ID. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: 'Video ID' },
        part: { type: 'string', description: 'Comma-separated resource properties', default: 'snippet,contentDetails,statistics,status,topicDetails' },
      },
      required: ['videoId'],
    },
  },
  {
    name: 'youtube_search_videos',
    description: 'Search for videos, channels, and playlists matching a query. (Cost: ~100 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: 'Search query term' },
        type: { type: 'string', description: 'Comma-separated resource types: video,channel,playlist', default: 'video' },
        part: { type: 'string', default: 'snippet' },
        maxResults: { type: 'number', description: 'Maximum results (0-50)', default: 5 },
        order: { type: 'string', enum: ['date', 'rating', 'relevance', 'title', 'viewCount'], default: 'relevance' },
        pageToken: { type: 'string', description: 'Page token for pagination' },
        videoDuration: { type: 'string', enum: ['short', 'medium', 'long'], description: 'Filter by duration' },
        videoCategoryId: { type: 'string', description: 'Filter by category' },
        publishedAfter: { type: 'string', description: 'RFC 3339 date (e.g., 2024-01-01T00:00:00Z)' },
        publishedBefore: { type: 'string', description: 'RFC 3339 date' },
        regionCode: { type: 'string', description: 'ISO 3166-1 alpha-2 country code' },
        relevanceLanguage: { type: 'string', description: 'Language code (e.g., en)' },
        safeSearch: { type: 'string', enum: ['moderate', 'none', 'strict'], default: 'moderate' },
        channelId: { type: 'string', description: 'Restrict results to specific channel' },
        forContentOwner: { type: 'boolean', description: 'Only for content owners' },
        forDeveloper: { type: 'boolean', description: 'Only for developers' },
        forMine: { type: 'boolean', description: 'Only for authenticated user' },
        location: { type: 'string', description: 'Geolocation (e.g., 37.42307,-122.08427)' },
        locationRadius: { type: 'string', description: 'Radius for location search (e.g., 5km)' },
      },
      required: ['q'],
    },
  },
  {
    name: 'youtube_update_video',
    description: 'Update a video\'s metadata (title, description, tags, categoryId, privacyStatus). (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: 'Video ID' },
        title: { type: 'string', description: 'Video title' },
        description: { type: 'string', description: 'Video description' },
        tags: { type: 'string', description: 'Comma-separated tags' },
        categoryId: { type: 'string', description: 'Category ID' },
        privacyStatus: { type: 'string', enum: ['private', 'public', 'unlisted'], description: 'Privacy status' },
        part: { type: 'string', default: 'snippet,status' },
      },
      required: ['videoId'],
    },
  },
  {
    name: 'youtube_delete_video',
    description: 'Delete a video owned by the authenticated user. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: 'Video ID to delete' },
      },
      required: ['videoId'],
    },
  },
  {
    name: 'youtube_rate_video',
    description: 'Like or dislike a video. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: 'Video ID' },
        rating: { type: 'string', enum: ['like', 'dislike', 'none'], description: 'Rating to set' },
      },
      required: ['videoId', 'rating'],
    },
  },
  {
    name: 'youtube_get_video_rating',
    description: 'Get the authenticated user\'s rating for a video. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: 'Video ID' },
      },
      required: ['videoId'],
    },
  },
  {
    name: 'youtube_report_video',
    description: 'Report a video for abuse. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: 'Video ID to report' },
        reasonId: { type: 'string', description: 'Reason ID for the report' },
        comments: { type: 'string', description: 'Additional comments for the report' },
      },
      required: ['videoId', 'reasonId'],
    },
  },
  {
    name: 'youtube_list_video_categories',
    description: 'Retrieve a list of YouTube video categories. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Comma-separated category IDs' },
        part: { type: 'string', default: 'snippet' },
        regionCode: { type: 'string', description: 'ISO 3166-1 alpha-2 country code' },
        hl: { type: 'string', description: 'Language code for language used in category names' },
      },
      required: [],
    },
  },
  {
    name: 'youtube_set_video_thumbnail',
    description: 'Set the thumbnail image for a video. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: 'Video ID' },
        thumbnailUrl: { type: 'string', description: 'URL of the thumbnail image (must be publicly accessible)' },
      },
      required: ['videoId', 'thumbnailUrl'],
    },
  },

  // ==================== PLAYLISTS ====================
  {
    name: 'youtube_list_playlists',
    description: 'Retrieve a list of playlists. Can list by playlist ID, channel ID, or the authenticated user\'s playlists. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Comma-separated playlist IDs' },
        channelId: { type: 'string', description: 'Channel ID to list playlists from' },
        mine: { type: 'boolean', description: 'List playlists owned by authenticated user' },
        part: { type: 'string', default: 'snippet,contentDetails,status' },
        maxResults: { type: 'number', description: 'Maximum results (0-50)', default: 5 },
        pageToken: { type: 'string', description: 'Page token for pagination' },
      },
      required: [],
    },
  },
  {
    name: 'youtube_get_playlist',
    description: 'Retrieve a playlist by ID. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        playlistId: { type: 'string', description: 'Playlist ID' },
        part: { type: 'string', default: 'snippet,contentDetails,status' },
      },
      required: ['playlistId'],
    },
  },
  {
    name: 'youtube_create_playlist',
    description: 'Create a new playlist for the authenticated user. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Playlist title' },
        description: { type: 'string', description: 'Playlist description' },
        privacyStatus: { type: 'string', enum: ['private', 'public', 'unlisted'], default: 'private' },
        part: { type: 'string', default: 'snippet,status' },
      },
      required: ['title'],
    },
  },
  {
    name: 'youtube_update_playlist',
    description: 'Update a playlist\'s title, description, or privacy status. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        playlistId: { type: 'string', description: 'Playlist ID' },
        title: { type: 'string', description: 'New title' },
        description: { type: 'string', description: 'New description' },
        privacyStatus: { type: 'string', enum: ['private', 'public', 'unlisted'] },
        part: { type: 'string', default: 'snippet,status' },
      },
      required: ['playlistId'],
    },
  },
  {
    name: 'youtube_delete_playlist',
    description: 'Delete a playlist. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        playlistId: { type: 'string', description: 'Playlist ID to delete' },
      },
      required: ['playlistId'],
    },
  },
  {
    name: 'youtube_list_playlist_items',
    description: 'Retrieve items (videos) in a playlist. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        playlistId: { type: 'string', description: 'Playlist ID' },
        id: { type: 'string', description: 'Comma-separated playlist item IDs' },
        part: { type: 'string', default: 'snippet,contentDetails,status' },
        maxResults: { type: 'number', description: 'Maximum results (0-50)', default: 5 },
        pageToken: { type: 'string', description: 'Page token for pagination' },
      },
      required: ['playlistId'],
    },
  },
  {
    name: 'youtube_add_video_to_playlist',
    description: 'Add a video to a playlist. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        playlistId: { type: 'string', description: 'Playlist ID' },
        videoId: { type: 'string', description: 'Video ID to add' },
        part: { type: 'string', default: 'snippet,contentDetails' },
      },
      required: ['playlistId', 'videoId'],
    },
  },
  {
    name: 'youtube_remove_video_from_playlist',
    description: 'Remove a video from a playlist. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        playlistId: { type: 'string', description: 'Playlist ID' },
        playlistItemId: { type: 'string', description: 'Playlist item ID to remove' },
      },
      required: ['playlistId', 'playlistItemId'],
    },
  },

  // ==================== CHANNELS ====================
  {
    name: 'youtube_list_channels',
    description: 'Retrieve a list of channels. Can list by channel ID or the authenticated user\'s channels. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Comma-separated channel IDs' },
        mine: { type: 'boolean', description: 'List channels owned by authenticated user' },
        forUsername: { type: 'string', description: 'Channel username' },
        part: { type: 'string', default: 'snippet,contentDetails,statistics,status,topicDetails,brandingSettings' },
        maxResults: { type: 'number', description: 'Maximum results (0-50)', default: 5 },
        pageToken: { type: 'string', description: 'Page token for pagination' },
      },
      required: [],
    },
  },
  {
    name: 'youtube_get_channel',
    description: 'Retrieve detailed information about a specific channel. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        channelId: { type: 'string', description: 'Channel ID' },
        forUsername: { type: 'string', description: 'Channel username' },
        part: { type: 'string', default: 'snippet,contentDetails,statistics,status,topicDetails,brandingSettings' },
      },
      required: [],
    },
  },
  {
    name: 'youtube_update_channel',
    description: 'Update the authenticated user\'s channel metadata (title, description, keywords). (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Channel title' },
        description: { type: 'string', description: 'Channel description' },
        keywords: { type: 'string', description: 'Comma-separated keywords' },
        defaultLanguage: { type: 'string', description: 'Default language code' },
        part: { type: 'string', default: 'snippet,brandingSettings' },
      },
      required: [],
    },
  },
  {
    name: 'youtube_list_channel_sections',
    description: 'List channel sections for a channel. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        channelId: { type: 'string', description: 'Channel ID' },
        mine: { type: 'boolean', description: 'List sections for authenticated user' },
        part: { type: 'string', default: 'snippet,contentDetails' },
      },
      required: [],
    },
  },

  // ==================== COMMENTS ====================
  {
    name: 'youtube_list_comments',
    description: 'Retrieve comments for a video. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: 'Video ID to list comments for' },
        part: { type: 'string', default: 'snippet' },
        maxResults: { type: 'number', description: 'Maximum results (0-100)', default: 20 },
        pageToken: { type: 'string', description: 'Page token for pagination' },
        order: { type: 'string', enum: ['time', 'relevance'], default: 'relevance' },
        textFormat: { type: 'string', enum: ['html', 'plainText'], default: 'html' },
      },
      required: ['videoId'],
    },
  },
  {
    name: 'youtube_get_comment',
    description: 'Get a specific comment by ID. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Comment ID' },
        part: { type: 'string', default: 'snippet' },
        textFormat: { type: 'string', enum: ['html', 'plainText'], default: 'html' },
      },
      required: ['id'],
    },
  },
  {
    name: 'youtube_insert_comment',
    description: 'Post a comment on a video. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: 'Video ID to comment on' },
        text: { type: 'string', description: 'Comment text (max 10,000 characters)' },
        part: { type: 'string', default: 'snippet' },
      },
      required: ['videoId', 'text'],
    },
  },
  {
    name: 'youtube_update_comment',
    description: 'Update an existing comment. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Comment ID' },
        text: { type: 'string', description: 'Updated comment text' },
        part: { type: 'string', default: 'snippet' },
      },
      required: ['id', 'text'],
    },
  },
  {
    name: 'youtube_delete_comment',
    description: 'Delete a comment. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Comment ID to delete' },
      },
      required: ['id'],
    },
  },
  {
    name: 'youtube_set_comment_moderation_status',
    description: 'Set the moderation status of a comment (approve, reject, hold for review, spam). (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Comment ID' },
        moderationStatus: { type: 'string', enum: ['heldForReview', 'published', 'rejected', 'spam'], description: 'Moderation status' },
        part: { type: 'string', default: 'snippet' },
      },
      required: ['id', 'moderationStatus'],
    },
  },

  // ==================== COMMENT THREADS ====================
  {
    name: 'youtube_list_comment_threads',
    description: 'Retrieve a list of comment threads for a video. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: 'Video ID' },
        channelId: { type: 'string', description: 'Channel ID' },
        part: { type: 'string', default: 'snippet,replies' },
        maxResults: { type: 'number', description: 'Maximum results (0-100)', default: 20 },
        pageToken: { type: 'string', description: 'Page token for pagination' },
        order: { type: 'string', enum: ['time', 'relevance'], default: 'relevance' },
        textFormat: { type: 'string', enum: ['html', 'plainText'], default: 'html' },
        searchTerms: { type: 'string', description: 'Search term to filter comments' },
        allThreadsRelatedToChannelId: { type: 'string', description: 'Channel ID to get all threads related to' },
      },
      required: [],
    },
  },
  {
    name: 'youtube_insert_comment_thread',
    description: 'Create a new comment thread on a video. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: 'Video ID' },
        text: { type: 'string', description: 'Comment text' },
        part: { type: 'string', default: 'snippet' },
      },
      required: ['videoId', 'text'],
    },
  },
  {
    name: 'youtube_update_comment_thread',
    description: 'Update a comment thread (change top-level comment). (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Comment thread ID' },
        text: { type: 'string', description: 'Updated comment text' },
        part: { type: 'string', default: 'snippet' },
      },
      required: ['id', 'text'],
    },
  },

  // ==================== SUBSCRIPTIONS ====================
  {
    name: 'youtube_list_subscriptions',
    description: 'Retrieve a list of subscriptions. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        mine: { type: 'boolean', description: 'List subscriptions for authenticated user' },
        channelId: { type: 'string', description: 'Channel ID to list subscriptions for' },
        forChannelId: { type: 'string', description: 'Comma-separated channel IDs to check subscription status' },
        id: { type: 'string', description: 'Comma-separated subscription IDs' },
        part: { type: 'string', default: 'snippet,contentDetails' },
        maxResults: { type: 'number', description: 'Maximum results (0-50)', default: 5 },
        pageToken: { type: 'string', description: 'Page token for pagination' },
        order: { type: 'string', enum: ['alphabetical', 'relevance', 'subscriberCount'], default: 'relevance' },
      },
      required: [],
    },
  },
  {
    name: 'youtube_subscribe',
    description: 'Subscribe to a channel. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        channelId: { type: 'string', description: 'Channel ID to subscribe to' },
        part: { type: 'string', default: 'snippet' },
      },
      required: ['channelId'],
    },
  },
  {
    name: 'youtube_unsubscribe',
    description: 'Unsubscribe from a channel. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        subscriptionId: { type: 'string', description: 'Subscription ID to delete' },
      },
      required: ['subscriptionId'],
    },
  },

  // ==================== LIVE STREAMING ====================
  {
    name: 'youtube_list_broadcasts',
    description: 'List live broadcasts. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        broadcastStatus: { type: 'string', enum: ['active', 'all', 'completed', 'upcoming'], default: 'all' },
        broadcastType: { type: 'string', enum: ['all', 'event', 'persistent'], default: 'all' },
        id: { type: 'string', description: 'Comma-separated broadcast IDs' },
        mine: { type: 'boolean', description: 'List broadcasts for authenticated user' },
        part: { type: 'string', default: 'id,snippet,contentDetails,status' },
        maxResults: { type: 'number', description: 'Maximum results (0-50)', default: 5 },
        pageToken: { type: 'string', description: 'Page token for pagination' },
      },
      required: [],
    },
  },
  {
    name: 'youtube_create_broadcast',
    description: 'Create a new live broadcast. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Broadcast title' },
        description: { type: 'string', description: 'Broadcast description' },
        scheduledStartTime: { type: 'string', description: 'RFC 3339 start time (e.g., 2024-12-01T19:00:00Z)' },
        scheduledEndTime: { type: 'string', description: 'RFC 3339 end time' },
        privacyStatus: { type: 'string', enum: ['private', 'public', 'unlisted'], default: 'private' },
        part: { type: 'string', default: 'id,snippet,contentDetails,status' },
      },
      required: ['title'],
    },
  },
  {
    name: 'youtube_update_broadcast',
    description: 'Update a live broadcast. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        broadcastId: { type: 'string', description: 'Broadcast ID' },
        title: { type: 'string', description: 'New title' },
        description: { type: 'string', description: 'New description' },
        scheduledStartTime: { type: 'string', description: 'New scheduled start time' },
        privacyStatus: { type: 'string', enum: ['private', 'public', 'unlisted'] },
        status: { type: 'string', enum: ['complete', 'live', 'revoked'], description: 'Broadcast status' },
        part: { type: 'string', default: 'id,snippet,contentDetails,status' },
      },
      required: ['broadcastId'],
    },
  },
  {
    name: 'youtube_delete_broadcast',
    description: 'Delete a live broadcast. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        broadcastId: { type: 'string', description: 'Broadcast ID to delete' },
      },
      required: ['broadcastId'],
    },
  },
  {
    name: 'youtube_bind_broadcast',
    description: 'Bind a broadcast to a stream. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        broadcastId: { type: 'string', description: 'Broadcast ID' },
        streamId: { type: 'string', description: 'Stream ID to bind' },
        part: { type: 'string', default: 'id,contentDetails,status' },
      },
      required: ['broadcastId', 'streamId'],
    },
  },
  {
    name: 'youtube_transition_broadcast',
    description: 'Transition a broadcast to a new status (live, testing, complete). (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        broadcastId: { type: 'string', description: 'Broadcast ID' },
        status: { type: 'string', enum: ['live', 'testing', 'complete'], description: 'New status' },
        part: { type: 'string', default: 'id,status' },
      },
      required: ['broadcastId', 'status'],
    },
  },
  {
    name: 'youtube_list_streams',
    description: 'List live streams. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Comma-separated stream IDs' },
        mine: { type: 'boolean', description: 'List streams for authenticated user' },
        part: { type: 'string', default: 'id,snippet,contentDetails,status' },
        maxResults: { type: 'number', description: 'Maximum results (0-50)', default: 5 },
        pageToken: { type: 'string', description: 'Page token for pagination' },
      },
      required: [],
    },
  },
  {
    name: 'youtube_create_stream',
    description: 'Create a new live stream. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Stream title' },
        description: { type: 'string', description: 'Stream description' },
        streamType: { type: 'string', enum: ['persistent', 'event'], default: 'persistent' },
        part: { type: 'string', default: 'id,snippet,contentDetails,status' },
      },
      required: ['title'],
    },
  },
  {
    name: 'youtube_delete_stream',
    description: 'Delete a live stream. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        streamId: { type: 'string', description: 'Stream ID to delete' },
      },
      required: ['streamId'],
    },
  },
  {
    name: 'youtube_list_live_chat_messages',
    description: 'List live chat messages during a live broadcast. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        liveChatId: { type: 'string', description: 'Live chat ID' },
        part: { type: 'string', default: 'id,snippet,authorDetails' },
        maxResults: { type: 'number', description: 'Maximum results (0-2000)', default: 50 },
        pageToken: { type: 'string', description: 'Page token' },
      },
      required: ['liveChatId'],
    },
  },
  {
    name: 'youtube_insert_live_chat_message',
    description: 'Send a message to a live chat. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        liveChatId: { type: 'string', description: 'Live chat ID' },
        text: { type: 'string', description: 'Message text (max 200 characters)' },
        part: { type: 'string', default: 'id,snippet' },
      },
      required: ['liveChatId', 'text'],
    },
  },
  {
    name: 'youtube_list_live_chat_moderators',
    description: 'List moderators for a live chat. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        liveChatId: { type: 'string', description: 'Live chat ID' },
        part: { type: 'string', default: 'id,snippet' },
        maxResults: { type: 'number', description: 'Maximum results (0-50)', default: 5 },
        pageToken: { type: 'string', description: 'Page token' },
      },
      required: ['liveChatId'],
    },
  },
  {
    name: 'youtube_insert_live_chat_moderator',
    description: 'Add a moderator to a live chat. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        liveChatId: { type: 'string', description: 'Live chat ID' },
        moderatorChannelId: { type: 'string', description: 'Channel ID of user to add as moderator' },
        part: { type: 'string', default: 'id,snippet' },
      },
      required: ['liveChatId', 'moderatorChannelId'],
    },
  },
  {
    name: 'youtube_delete_live_chat_moderator',
    description: 'Remove a moderator from a live chat. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Moderator ID to remove' },
      },
      required: ['id'],
    },
  },
  {
    name: 'youtube_ban_live_chat_user',
    description: 'Ban a user from a live chat. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        liveChatId: { type: 'string', description: 'Live chat ID' },
        bannedChannelId: { type: 'string', description: 'Channel ID to ban' },
        part: { type: 'string', default: 'id,snippet' },
      },
      required: ['liveChatId', 'bannedChannelId'],
    },
  },
  {
    name: 'youtube_remove_live_chat_ban',
    description: 'Remove a ban from a live chat user. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Ban ID to remove' },
      },
      required: ['id'],
    },
  },

  // ==================== CAPTIONS ====================
  {
    name: 'youtube_list_captions',
    description: 'List captions for a video. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: 'Video ID' },
        part: { type: 'string', default: 'id,snippet' },
      },
      required: ['videoId'],
    },
  },
  {
    name: 'youtube_get_caption',
    description: 'Get a specific caption by ID. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Caption ID' },
        part: { type: 'string', default: 'id,snippet' },
      },
      required: ['id'],
    },
  },
  {
    name: 'youtube_download_caption',
    description: 'Download a caption track as text. (Cost: ~200 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Caption ID' },
        lang: { type: 'string', default: 'en', description: 'Language code' },
        fmt: { type: 'string', enum: ['srt', 'vtt'], default: 'srt', description: 'Format (srt or vtt)' },
      },
      required: ['id'],
    },
  },
  {
    name: 'youtube_insert_caption',
    description: 'Upload a caption track for a video. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        videoId: { type: 'string', description: 'Video ID' },
        language: { type: 'string', description: 'Language code (e.g., en, es)' },
        name: { type: 'string', description: 'Caption track name' },
        isDraft: { type: 'boolean', description: 'Whether this is a draft', default: false },
        part: { type: 'string', default: 'id,snippet' },
      },
      required: ['videoId', 'language'],
    },
  },
  {
    name: 'youtube_update_caption',
    description: 'Update caption track metadata. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Caption ID' },
        name: { type: 'string', description: 'New track name' },
        isDraft: { type: 'boolean', description: 'Whether this is a draft' },
        part: { type: 'string', default: 'id,snippet' },
      },
      required: ['id'],
    },
  },
  {
    name: 'youtube_delete_caption',
    description: 'Delete a caption track. (Cost: ~50 units per request)',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Caption ID to delete' },
      },
      required: ['id'],
    },
  },

  // ==================== i18n ====================
  {
    name: 'youtube_list_i18n_languages',
    description: 'List supported i18n languages. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        part: { type: 'string', default: 'snippet' },
        hl: { type: 'string', description: 'Language for language names' },
      },
      required: [],
    },
  },
  {
    name: 'youtube_list_i18n_regions',
    description: 'List supported i18n regions. (Cost: ~1 unit per request)',
    inputSchema: {
      type: 'object',
      properties: {
        part: { type: 'string', default: 'snippet' },
        hl: { type: 'string', description: 'Language for region names' },
      },
      required: [],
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
    // ==================== VIDEOS ====================
    case 'youtube_list_videos': {
      const params: Record<string, string> = { part: args.part || 'snippet,contentDetails,statistics' };
      if (args.chart) params.chart = args.chart;
      if (args.myRating) params.myRating = args.myRating;
      if (args.id) params.id = args.id;
      if (args.maxResults) params.maxResults = String(args.maxResults);
      if (args.pageToken) params.pageToken = args.pageToken;
      if (args.regionCode) params.regionCode = args.regionCode;
      if (args.videoCategoryId) params.videoCategoryId = args.videoCategoryId;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/videos', undefined, params));
    }
    case 'youtube_get_video': {
      const params: Record<string, string> = {
        part: args.part || 'snippet,contentDetails,statistics,status,topicDetails',
        id: args.videoId,
      };
      return ok(await youtubeRequest(oauth2Client, 'GET', '/videos', undefined, params));
    }
    case 'youtube_search_videos': {
      const params: Record<string, string> = {
        q: args.q,
        type: args.type || 'video',
        part: args.part || 'snippet',
      };
      if (args.maxResults) params.maxResults = String(args.maxResults);
      if (args.order) params.order = args.order;
      if (args.pageToken) params.pageToken = args.pageToken;
      if (args.videoDuration) params.videoDuration = args.videoDuration;
      if (args.videoCategoryId) params.videoCategoryId = args.videoCategoryId;
      if (args.publishedAfter) params.publishedAfter = args.publishedAfter;
      if (args.publishedBefore) params.publishedBefore = args.publishedBefore;
      if (args.regionCode) params.regionCode = args.regionCode;
      if (args.relevanceLanguage) params.relevanceLanguage = args.relevanceLanguage;
      if (args.safeSearch) params.safeSearch = args.safeSearch;
      if (args.channelId) params.channelId = args.channelId;
      if (args.forContentOwner) params.forContentOwner = String(args.forContentOwner);
      if (args.forDeveloper) params.forDeveloper = String(args.forDeveloper);
      if (args.forMine) params.forMine = String(args.forMine);
      if (args.location) params.location = args.location;
      if (args.locationRadius) params.locationRadius = args.locationRadius;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/search', undefined, params));
    }
    case 'youtube_update_video': {
      const body: any = { id: args.videoId };
      if (args.title || args.description || args.tags || args.categoryId) {
        body.snippet = {};
        if (args.title) body.snippet.title = args.title;
        if (args.description) body.snippet.description = args.description;
        if (args.tags) body.snippet.tags = args.tags.split(',').map((t: string) => t.trim());
        if (args.categoryId) body.snippet.categoryId = args.categoryId;
      }
      if (args.privacyStatus) {
        body.status = { privacyStatus: args.privacyStatus };
      }
      const params = { part: args.part || 'snippet,status' };
      return ok(await youtubeRequest(oauth2Client, 'PUT', '/videos', body, params));
    }
    case 'youtube_delete_video': {
      const params = { id: args.videoId };
      return ok(await youtubeRequest(oauth2Client, 'DELETE', '/videos', undefined, params));
    }
    case 'youtube_rate_video': {
      const params = { id: args.videoId, rating: args.rating };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/videos/rate', undefined, params));
    }
    case 'youtube_get_video_rating': {
      const params = { id: args.videoId };
      return ok(await youtubeRequest(oauth2Client, 'GET', '/videos/getRating', undefined, params));
    }
    case 'youtube_report_video': {
      const body: any = {
        snippet: {
          reasonId: args.reasonId,
          videoId: args.videoId,
          comments: args.comments || '',
        },
      };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/videos/reportAbuse', body));
    }
    case 'youtube_list_video_categories': {
      const params: Record<string, string> = { part: args.part || 'snippet' };
      if (args.id) params.id = args.id;
      if (args.regionCode) params.regionCode = args.regionCode;
      if (args.hl) params.hl = args.hl;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/videoCategories', undefined, params));
    }
    case 'youtube_set_video_thumbnail': {
      const params = { videoId: args.videoId };
      const body = { imageUrl: args.thumbnailUrl };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/thumbnails/set', body, params));
    }

    // ==================== PLAYLISTS ====================
    case 'youtube_list_playlists': {
      const params: Record<string, string> = { part: args.part || 'snippet,contentDetails,status' };
      if (args.id) params.id = args.id;
      if (args.channelId) params.channelId = args.channelId;
      if (args.mine) params.mine = String(args.mine);
      if (args.maxResults) params.maxResults = String(args.maxResults);
      if (args.pageToken) params.pageToken = args.pageToken;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/playlists', undefined, params));
    }
    case 'youtube_get_playlist': {
      const params = { part: args.part || 'snippet,contentDetails,status', id: args.playlistId };
      return ok(await youtubeRequest(oauth2Client, 'GET', '/playlists', undefined, params));
    }
    case 'youtube_create_playlist': {
      const body: any = {
        snippet: {
          title: args.title,
          description: args.description || '',
        },
        status: {
          privacyStatus: args.privacyStatus || 'private',
        },
      };
      const params = { part: args.part || 'snippet,status' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/playlists', body, params));
    }
    case 'youtube_update_playlist': {
      const body: any = { id: args.playlistId };
      if (args.title || args.description) {
        body.snippet = {};
        if (args.title) body.snippet.title = args.title;
        if (args.description) body.snippet.description = args.description;
      }
      if (args.privacyStatus) {
        body.status = { privacyStatus: args.privacyStatus };
      }
      const params = { part: args.part || 'snippet,status' };
      return ok(await youtubeRequest(oauth2Client, 'PUT', '/playlists', body, params));
    }
    case 'youtube_delete_playlist': {
      const params = { id: args.playlistId };
      return ok(await youtubeRequest(oauth2Client, 'DELETE', '/playlists', undefined, params));
    }
    case 'youtube_list_playlist_items': {
      const params: Record<string, string> = { part: args.part || 'snippet,contentDetails,status', playlistId: args.playlistId };
      if (args.id) params.id = args.id;
      if (args.maxResults) params.maxResults = String(args.maxResults);
      if (args.pageToken) params.pageToken = args.pageToken;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/playlistItems', undefined, params));
    }
    case 'youtube_add_video_to_playlist': {
      const body: any = {
        snippet: {
          playlistId: args.playlistId,
          resourceId: {
            kind: 'youtube#video',
            videoId: args.videoId,
          },
        },
      };
      const params = { part: args.part || 'snippet,contentDetails' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/playlistItems', body, params));
    }
    case 'youtube_remove_video_from_playlist': {
      const params = { id: args.playlistItemId };
      return ok(await youtubeRequest(oauth2Client, 'DELETE', '/playlistItems', undefined, params));
    }

    // ==================== CHANNELS ====================
    case 'youtube_list_channels': {
      const params: Record<string, string> = { part: args.part || 'snippet,contentDetails,statistics,status,topicDetails,brandingSettings' };
      if (args.id) params.id = args.id;
      if (args.mine) params.mine = String(args.mine);
      if (args.forUsername) params.forUsername = args.forUsername;
      if (args.maxResults) params.maxResults = String(args.maxResults);
      if (args.pageToken) params.pageToken = args.pageToken;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/channels', undefined, params));
    }
    case 'youtube_get_channel': {
      const params: Record<string, string> = { part: args.part || 'snippet,contentDetails,statistics,status,topicDetails,brandingSettings' };
      if (args.channelId) params.id = args.channelId;
      if (args.forUsername) params.forUsername = args.forUsername;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/channels', undefined, params));
    }
    case 'youtube_update_channel': {
      const body: any = {};
      if (args.title || args.description || args.keywords || args.defaultLanguage) {
        body.snippet = {};
        if (args.title) body.snippet.title = args.title;
        if (args.description) body.snippet.description = args.description;
        if (args.keywords) body.snippet.keywords = args.keywords;
        if (args.defaultLanguage) body.snippet.defaultLanguage = args.defaultLanguage;
      }
      const params = { part: args.part || 'snippet,brandingSettings' };
      return ok(await youtubeRequest(oauth2Client, 'PUT', '/channels', body, params));
    }
    case 'youtube_list_channel_sections': {
      const params: Record<string, string> = { part: args.part || 'snippet,contentDetails' };
      if (args.channelId) params.channelId = args.channelId;
      if (args.mine) params.mine = String(args.mine);
      return ok(await youtubeRequest(oauth2Client, 'GET', '/channelSections', undefined, params));
    }

    // ==================== COMMENTS ====================
    case 'youtube_list_comments': {
      const params: Record<string, string> = {
        part: args.part || 'snippet',
        videoId: args.videoId,
      };
      if (args.maxResults) params.maxResults = String(args.maxResults);
      if (args.pageToken) params.pageToken = args.pageToken;
      if (args.order) params.order = args.order;
      if (args.textFormat) params.textFormat = args.textFormat;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/comments', undefined, params));
    }
    case 'youtube_get_comment': {
      const params: Record<string, string> = { part: args.part || 'snippet', id: args.id };
      if (args.textFormat) params.textFormat = args.textFormat;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/comments', undefined, params));
    }
    case 'youtube_insert_comment': {
      const body: any = {
        snippet: {
          videoId: args.videoId,
          textOriginal: args.text,
        },
      };
      const params = { part: args.part || 'snippet' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/comments', body, params));
    }
    case 'youtube_update_comment': {
      const body: any = {
        id: args.id,
        snippet: {
          textOriginal: args.text,
        },
      };
      const params = { part: args.part || 'snippet' };
      return ok(await youtubeRequest(oauth2Client, 'PUT', '/comments', body, params));
    }
    case 'youtube_delete_comment': {
      const params = { id: args.id };
      return ok(await youtubeRequest(oauth2Client, 'DELETE', '/comments', undefined, params));
    }
    case 'youtube_set_comment_moderation_status': {
      const body: any = {
        id: args.id,
        snippet: {
          moderationStatus: args.moderationStatus,
        },
      };
      const params = { part: args.part || 'snippet' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/comments/setModerationStatus', body, params));
    }

    // ==================== COMMENT THREADS ====================
    case 'youtube_list_comment_threads': {
      const params: Record<string, string> = { part: args.part || 'snippet,replies' };
      if (args.videoId) params.videoId = args.videoId;
      if (args.channelId) params.channelId = args.channelId;
      if (args.maxResults) params.maxResults = String(args.maxResults);
      if (args.pageToken) params.pageToken = args.pageToken;
      if (args.order) params.order = args.order;
      if (args.textFormat) params.textFormat = args.textFormat;
      if (args.searchTerms) params.searchTerms = args.searchTerms;
      if (args.allThreadsRelatedToChannelId) params.allThreadsRelatedToChannelId = args.allThreadsRelatedToChannelId;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/commentThreads', undefined, params));
    }
    case 'youtube_insert_comment_thread': {
      const body: any = {
        snippet: {
          topLevelComment: {
            snippet: {
              videoId: args.videoId,
              textOriginal: args.text,
            },
          },
        },
      };
      const params = { part: args.part || 'snippet' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/commentThreads', body, params));
    }
    case 'youtube_update_comment_thread': {
      const body: any = {
        id: args.id,
        snippet: {
          topLevelComment: {
            snippet: {
              textOriginal: args.text,
            },
          },
        },
      };
      const params = { part: args.part || 'snippet' };
      return ok(await youtubeRequest(oauth2Client, 'PUT', '/commentThreads', body, params));
    }

    // ==================== SUBSCRIPTIONS ====================
    case 'youtube_list_subscriptions': {
      const params: Record<string, string> = { part: args.part || 'snippet,contentDetails' };
      if (args.mine) params.mine = String(args.mine);
      if (args.channelId) params.channelId = args.channelId;
      if (args.forChannelId) params.forChannelId = args.forChannelId;
      if (args.id) params.id = args.id;
      if (args.maxResults) params.maxResults = String(args.maxResults);
      if (args.pageToken) params.pageToken = args.pageToken;
      if (args.order) params.order = args.order;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/subscriptions', undefined, params));
    }
    case 'youtube_subscribe': {
      const body: any = {
        snippet: {
          resourceId: {
            kind: 'youtube#channel',
            channelId: args.channelId,
          },
        },
      };
      const params = { part: args.part || 'snippet' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/subscriptions', body, params));
    }
    case 'youtube_unsubscribe': {
      const params = { id: args.subscriptionId };
      return ok(await youtubeRequest(oauth2Client, 'DELETE', '/subscriptions', undefined, params));
    }

    // ==================== LIVE STREAMING ====================
    case 'youtube_list_broadcasts': {
      const params: Record<string, string> = {
        broadcastStatus: args.broadcastStatus || 'all',
        broadcastType: args.broadcastType || 'all',
        part: args.part || 'id,snippet,contentDetails,status',
      };
      if (args.id) params.id = args.id;
      if (args.mine) params.mine = String(args.mine);
      if (args.maxResults) params.maxResults = String(args.maxResults);
      if (args.pageToken) params.pageToken = args.pageToken;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/liveBroadcasts', undefined, params));
    }
    case 'youtube_create_broadcast': {
      const body: any = {
        snippet: {
          title: args.title,
          description: args.description || '',
          scheduledStartTime: args.scheduledStartTime,
          scheduledEndTime: args.scheduledEndTime,
        },
        status: {
          privacyStatus: args.privacyStatus || 'private',
        },
        contentDetails: {
          enableContentEncryption: true,
          enableDvr: true,
          enableEmbed: true,
          recordFromStart: true,
          enableAutoStart: false,
          enableAutoStop: false,
        },
      };
      const params = { part: args.part || 'id,snippet,contentDetails,status' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/liveBroadcasts', body, params));
    }
    case 'youtube_update_broadcast': {
      const body: any = { id: args.broadcastId };
      if (args.title || args.description || args.scheduledStartTime) {
        body.snippet = {};
        if (args.title) body.snippet.title = args.title;
        if (args.description) body.snippet.description = args.description;
        if (args.scheduledStartTime) body.snippet.scheduledStartTime = args.scheduledStartTime;
      }
      if (args.privacyStatus || args.status) {
        body.status = {};
        if (args.privacyStatus) body.status.privacyStatus = args.privacyStatus;
        if (args.status) body.status.broadcastStatus = args.status;
      }
      const params = { part: args.part || 'id,snippet,contentDetails,status' };
      return ok(await youtubeRequest(oauth2Client, 'PUT', '/liveBroadcasts', body, params));
    }
    case 'youtube_delete_broadcast': {
      const params = { id: args.broadcastId };
      return ok(await youtubeRequest(oauth2Client, 'DELETE', '/liveBroadcasts', undefined, params));
    }
    case 'youtube_bind_broadcast': {
      const body: any = { id: args.broadcastId, streamId: args.streamId };
      const params = { part: args.part || 'id,contentDetails,status' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/liveBroadcasts/bind', body, params));
    }
    case 'youtube_transition_broadcast': {
      const body: any = { id: args.broadcastId, status: args.status };
      const params = { part: args.part || 'id,status' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/liveBroadcasts/transitions', body, params));
    }
    case 'youtube_list_streams': {
      const params: Record<string, string> = { part: args.part || 'id,snippet,contentDetails,status' };
      if (args.id) params.id = args.id;
      if (args.mine) params.mine = String(args.mine);
      if (args.maxResults) params.maxResults = String(args.maxResults);
      if (args.pageToken) params.pageToken = args.pageToken;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/liveStreams', undefined, params));
    }
    case 'youtube_create_stream': {
      const body: any = {
        snippet: { title: args.title, description: args.description || '' },
        contentDetails: {
          isReusable: args.streamType === 'persistent',
        },
      };
      const params = { part: args.part || 'id,snippet,contentDetails,status' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/liveStreams', body, params));
    }
    case 'youtube_delete_stream': {
      const params = { id: args.streamId };
      return ok(await youtubeRequest(oauth2Client, 'DELETE', '/liveStreams', undefined, params));
    }
    case 'youtube_list_live_chat_messages': {
      const params: Record<string, string> = {
        liveChatId: args.liveChatId,
        part: args.part || 'id,snippet,authorDetails',
      };
      if (args.maxResults) params.maxResults = String(args.maxResults);
      if (args.pageToken) params.pageToken = args.pageToken;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/liveChat/messages', undefined, params));
    }
    case 'youtube_insert_live_chat_message': {
      const body: any = {
        snippet: {
          liveChatId: args.liveChatId,
          type: 'textMessageEvent',
          textMessageDetails: {
            messageText: args.text,
          },
        },
      };
      const params = { part: args.part || 'id,snippet' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/liveChat/messages', body, params));
    }
    case 'youtube_list_live_chat_moderators': {
      const params: Record<string, string> = {
        liveChatId: args.liveChatId,
        part: args.part || 'id,snippet',
      };
      if (args.maxResults) params.maxResults = String(args.maxResults);
      if (args.pageToken) params.pageToken = args.pageToken;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/liveChat/moderators', undefined, params));
    }
    case 'youtube_insert_live_chat_moderator': {
      const body: any = {
        snippet: {
          liveChatId: args.liveChatId,
          moderatorDetails: {
            channelId: args.moderatorChannelId,
          },
        },
      };
      const params = { part: args.part || 'id,snippet' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/liveChat/moderators', body, params));
    }
    case 'youtube_delete_live_chat_moderator': {
      const params = { id: args.id };
      return ok(await youtubeRequest(oauth2Client, 'DELETE', '/liveChat/moderators', undefined, params));
    }
    case 'youtube_ban_live_chat_user': {
      const body: any = {
        snippet: {
          liveChatId: args.liveChatId,
          bannedUserDetails: {
            channelId: args.bannedChannelId,
          },
        },
      };
      const params = { part: args.part || 'id,snippet' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/liveChat/bans', body, params));
    }
    case 'youtube_remove_live_chat_ban': {
      const params = { id: args.id };
      return ok(await youtubeRequest(oauth2Client, 'DELETE', '/liveChat/bans', undefined, params));
    }

    // ==================== CAPTIONS ====================
    case 'youtube_list_captions': {
      const params = { part: args.part || 'id,snippet', videoId: args.videoId };
      return ok(await youtubeRequest(oauth2Client, 'GET', '/captions', undefined, params));
    }
    case 'youtube_get_caption': {
      const params = { part: args.part || 'id,snippet', id: args.id };
      return ok(await youtubeRequest(oauth2Client, 'GET', '/captions', undefined, params));
    }
    case 'youtube_download_caption': {
      const params: Record<string, string> = {
        id: args.id,
        lang: args.lang || 'en',
        fmt: args.fmt || 'srt',
      };
      return ok(await youtubeRequest(oauth2Client, 'GET', '/captions/download', undefined, params));
    }
    case 'youtube_insert_caption': {
      const body: any = {
        snippet: {
          videoId: args.videoId,
          language: args.language,
          name: args.name || `${args.language} captions`,
          isDraft: args.isDraft || false,
        },
      };
      const params = { part: args.part || 'id,snippet' };
      return ok(await youtubeRequest(oauth2Client, 'POST', '/captions', body, params));
    }
    case 'youtube_update_caption': {
      const body: any = { id: args.id };
      if (args.name !== undefined || args.isDraft !== undefined) {
        body.snippet = {};
        if (args.name !== undefined) body.snippet.name = args.name;
        if (args.isDraft !== undefined) body.snippet.isDraft = args.isDraft;
      }
      const params = { part: args.part || 'id,snippet' };
      return ok(await youtubeRequest(oauth2Client, 'PUT', '/captions', body, params));
    }
    case 'youtube_delete_caption': {
      const params = { id: args.id };
      return ok(await youtubeRequest(oauth2Client, 'DELETE', '/captions', undefined, params));
    }

    // ==================== i18n ====================
    case 'youtube_list_i18n_languages': {
      const params: Record<string, string> = { part: args.part || 'snippet' };
      if (args.hl) params.hl = args.hl;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/i18nLanguages', undefined, params));
    }
    case 'youtube_list_i18n_regions': {
      const params: Record<string, string> = { part: args.part || 'snippet' };
      if (args.hl) params.hl = args.hl;
      return ok(await youtubeRequest(oauth2Client, 'GET', '/i18nRegions', undefined, params));
    }

    default:
      fail(`Unknown YouTube tool: ${name}`);
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function getTools(): ToolDefinition[] {
  return tools;
}

export { YOUTUBE_SCOPES };
