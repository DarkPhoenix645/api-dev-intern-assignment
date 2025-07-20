import { WEBSOCKET_EVENTS } from '@constants/WEBSOCKETS';

import { AnalyticsSummaryDTO, VisitorEventDTO } from './visitorAnalytics.dto';

// WebSocket Server → Client Event DTOs
export interface VisitorUpdateEvent {
  event_type: typeof WEBSOCKET_EVENTS.VISITOR_UPDATE;
  data: {
    event: VisitorEventDTO;
    stats: AnalyticsSummaryDTO;
  };
}

export interface UserConnectedEvent {
  event_type: typeof WEBSOCKET_EVENTS.USER_CONNECTED;
  data: {
    totalDashboards: number;
    connectedAt: string; // ISO string
  };
}

export interface UserDisconnectedEvent {
  event_type: typeof WEBSOCKET_EVENTS.USER_DISCONNECTED;
  data: {
    totalDashboards: number;
  };
}

export interface SessionActivityEvent {
  event_type: typeof WEBSOCKET_EVENTS.SESSION_ACTIVITY;
  data: {
    sessionId: string;
    currentPage: string;
    journey: string[];
    duration: number;
  };
}

export interface AlertEvent {
  event_type: typeof WEBSOCKET_EVENTS.ALERT;
  data: {
    level: 'info' | 'warning' | 'milestone';
    message: string;
    details?: Record<string, any>;
  };
}

export interface InitialDataEvent {
  event_type: typeof WEBSOCKET_EVENTS.INITIAL_DATA;
  data: {
    totalDashboards: number;
    connectedAt: string;
    connections: Array<{
      id: number;
      connectedAt: string;
      ip?: string;
      userAgent?: string;
      user?: string;
    }>;
    stats: AnalyticsSummaryDTO;
    visitorFeed: VisitorEventDTO[];
    sessions: any[];
    miniChart: { timestamp: number; count: number }[];
  };
}

// WebSocket Client → Server Event DTOs
export interface RequestDetailedStatsEvent {
  event_type: typeof WEBSOCKET_EVENTS.REQUEST_DETAILED_STATS;
  filter?: {
    country?: string;
    page?: string;
  };
}

export interface TrackDashboardActionEvent {
  event_type: typeof WEBSOCKET_EVENTS.TRACK_DASHBOARD_ACTION;
  action: string;
  details?: Record<string, any>;
}

// Union types for easier event handling
export type ServerToClientEvent =
  | VisitorUpdateEvent
  | UserConnectedEvent
  | UserDisconnectedEvent
  | SessionActivityEvent
  | AlertEvent
  | InitialDataEvent;

export type ClientToServerEvent = RequestDetailedStatsEvent | TrackDashboardActionEvent;
