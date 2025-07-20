import z from 'zod';

import { WEBSOCKET_EVENTS } from '@constants/WEBSOCKETS';

import {
  AnalyticsSummaryDTOValidator,
  VisitorEventDTOValidator,
} from '@custom-types/DTOs/visitorAnalyticsDTOValidator';

export const VisitorUpdateEventValidator = z.object({
  event_type: z.literal(WEBSOCKET_EVENTS.VISITOR_UPDATE),
  data: z.object({
    event: VisitorEventDTOValidator,
    stats: AnalyticsSummaryDTOValidator,
  }),
});

export const UserConnectedEventValidator = z.object({
  event_type: z.literal(WEBSOCKET_EVENTS.USER_CONNECTED),
  data: z.object({
    totalDashboards: z.number(),
    connectedAt: z.string(), // ISO string
  }),
});

export const UserDisconnectedEventValidator = z.object({
  event_type: z.literal(WEBSOCKET_EVENTS.USER_DISCONNECTED),
  data: z.object({
    totalDashboards: z.number(),
  }),
});

export const SessionActivityEventValidator = z.object({
  event_type: z.literal(WEBSOCKET_EVENTS.SESSION_ACTIVITY),
  data: z.object({
    sessionId: z.string(),
    currentPage: z.string(),
    journey: z.array(z.string()),
    duration: z.number(),
  }),
});

export const AlertEventValidator = z.object({
  event_type: z.literal(WEBSOCKET_EVENTS.ALERT),
  data: z.object({
    level: z.enum(['info', 'warning', 'milestone']),
    message: z.string(),
    details: z.record(z.string(), z.any()).optional(),
  }),
});

export const RequestDetailedStatsEventValidator = z.object({
  event_type: z.literal(WEBSOCKET_EVENTS.REQUEST_DETAILED_STATS),
  filter: z
    .object({
      country: z.string().optional(),
      page: z.string().optional(),
    })
    .optional(),
});

export const TrackDashboardActionEventValidator = z.object({
  event_type: z.literal(WEBSOCKET_EVENTS.TRACK_DASHBOARD_ACTION),
  action: z.string(),
  details: z.record(z.string(), z.any()).optional(),
});

export const RequestDashboardStatsEventValidator = z.object({
  event_type: z.literal(WEBSOCKET_EVENTS.REQUEST_DASHBOARD_STATS),
});
