import WEBSOCKET_EVENTS from '@constants/WEBSOCKET_EVENTS';

import type { ServerToClientEvent } from '@custom-types/DTOs/wsEvents.dto';
import {
  RequestDetailedStatsEventValidator,
  TrackDashboardActionEventValidator,
} from '@custom-types/DTOs/wsEventsDTOValidator';
import { AlertLevel } from '@custom-types/eventTypes';
import { EventType } from '@custom-types/logger';

import DashboardAction from '@models/DashboardAction';
import Session from '@models/Session';
import VisitorEvent from '@models/VisitorEvent';

import logger from '@utils/logger';
import { wsError, wsSuccess } from '@utils/wsResponse';

// These will be injected from wsRoutes
let broadcast: ((clients: Set<any>, data: ServerToClientEvent) => void) | null = null;
let connectedClients: Set<any> | null = null;

// Call this once from wsRoutes to inject broadcast and connectedClients
const setupWSController = (broadcastFn: typeof broadcast, clientsSet: Set<any>) => {
  broadcast = broadcastFn;
  connectedClients = clientsSet;
};

// Broadcast a visitor_update event to all dashboards
const broadcastVisitorUpdate = async (event: any, stats: any) => {
  if (!broadcast || !connectedClients) return;
  const payload: ServerToClientEvent = {
    event_type: WEBSOCKET_EVENTS.VISITOR_UPDATE,
    data: { event, stats },
  };
  logger.info.WS_MSG(`Broadcasting visitor_update: ${JSON.stringify({ event, stats }, null, 2)}`);
  broadcast(connectedClients, payload);
};

// Broadcast a session_activity event to all dashboards
const broadcastSessionActivity = async (session: any) => {
  if (!broadcast || !connectedClients) return;
  const payload: ServerToClientEvent = {
    event_type: WEBSOCKET_EVENTS.SESSION_ACTIVITY,
    data: session,
  };
  logger.info.WS_MSG(`Broadcasting session_activity: ${JSON.stringify(session, null, 2)}`);
  broadcast(connectedClients, payload);
};

// Broadcast an alert event to all dashboards
const broadcastAlert = (level: AlertLevel, message: string, details?: Record<string, any>) => {
  if (!broadcast || !connectedClients) return;
  const payload: ServerToClientEvent = {
    event_type: WEBSOCKET_EVENTS.ALERT,
    data: { level, message, details },
  };
  logger.info.WS_MSG(`Broadcasting alert: ${JSON.stringify({ level, message, details }, null, 2)}`);
  broadcast(connectedClients, payload);
};

// Handle request_detailed_stats from dashboard client
const requestDetailedStats = async (ws: WebSocket, data: any) => {
  const result = RequestDetailedStatsEventValidator.safeParse(data);
  if (!result.success) {
    logger.warn.WS_ERROR(`Invalid request_detailed_stats event: ${JSON.stringify(result.error.issues, null, 2)}`);
    wsError(ws, 'Invalid request_detailed_stats event', result.error.issues);
    return;
  }
  try {
    const filter = result.data.filter || {};
    // Filter VisitorEvents and Sessions
    const eventQuery: any = {};
    if (filter.country) eventQuery.country = filter.country;
    if (filter.page) eventQuery.page = filter.page;
    const events = await VisitorEvent.find(eventQuery);
    const sessions = await Session.find(filter.country ? { country: filter.country } : {});
    // Compose stats
    const pagesVisited: Record<string, number> = {};
    for (const event of events) {
      if (!pagesVisited[event.page]) pagesVisited[event.page] = 0;
      pagesVisited[event.page]++;
    }
    const stats = {
      totalActive: await Session.countDocuments({ endedAt: { $exists: false }, ...filter }),
      totalToday: events.length,
      pagesVisited,
    };
    wsSuccess(ws, 'Detailed stats', { stats });
    logger.info.WS_MSG(
      `Handled request_detailed_stats: ${JSON.stringify({ filter: result.data.filter, stats }, null, 2)}`,
    );
  } catch (err) {
    logger.warn.WS_ERROR(`Failed to get detailed stats: ${String(err)}`);
    wsError(ws, 'Failed to get detailed stats', { error: String(err) });
  }
  logger.info.WS_MSG(`Handled request_detailed_stats: ${JSON.stringify({ filter: result.data.filter }, null, 2)}`);
};

// Handle track_dashboard_action from dashboard client
const trackDashboardAction = async (ws: WebSocket, data: any) => {
  const result = TrackDashboardActionEventValidator.safeParse(data);
  if (!result.success) {
    logger.warn.WS_ERROR(`Invalid track_dashboard_action event: ${JSON.stringify(result.error.issues, null, 2)}`);
    wsError(ws, 'Invalid track_dashboard_action event', result.error.issues);
    return;
  }
  try {
    await DashboardAction.create({
      action: result.data.action,
      details: result.data.details,
      timestamp: new Date(),
    });
    wsSuccess(ws, 'Dashboard action tracked', result.data.details);
    logger.info.WS_MSG(
      `Handled track_dashboard_action: ${JSON.stringify(
        { action: result.data.action, details: result.data.details },
        null,
        2,
      )}`,
    );
  } catch (err) {
    logger.warn.WS_ERROR(`Failed to track dashboard action: ${String(err)}`);
    wsError(ws, 'Failed to track dashboard action', { error: String(err) });
  }
  logger.info.WS_MSG(
    `Handled track_dashboard_action: ${JSON.stringify(
      { action: result.data.action, details: result.data.details },
      null,
      2,
    )}`,
  );
};

export {
  setupWSController,
  broadcastVisitorUpdate,
  broadcastSessionActivity,
  broadcastAlert,
  requestDetailedStats,
  trackDashboardAction,
};
