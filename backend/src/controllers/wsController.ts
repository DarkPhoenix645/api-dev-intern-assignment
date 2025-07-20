import { WEBSOCKET_EVENTS } from '@constants/WEBSOCKETS';

import type { ServerToClientEvent } from '@custom-types/DTOs/wsEvents.dto';
import {
  RequestDashboardStatsEventValidator,
  RequestDetailedStatsEventValidator,
  TrackDashboardActionEventValidator,
} from '@custom-types/DTOs/wsEventsDTOValidator';
import { AlertLevel } from '@custom-types/eventTypes';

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

const broadcastVisitorUpdate = async (event: any, stats: any) => {
  if (!broadcast || !connectedClients) return;
  const payload: ServerToClientEvent = {
    event_type: WEBSOCKET_EVENTS.VISITOR_UPDATE,
    data: { event, stats },
  };
  logger.info.WS_MSG(`Broadcasting visitor_update: ${JSON.stringify({ event, stats }, null, 2)}`);
  broadcast(connectedClients, payload);
};

const broadcastSessionActivity = async (session: any) => {
  if (!broadcast || !connectedClients) return;
  const payload: ServerToClientEvent = {
    event_type: WEBSOCKET_EVENTS.SESSION_ACTIVITY,
    data: session,
  };
  logger.info.WS_MSG(`Broadcasting session_activity: ${JSON.stringify(session, null, 2)}`);
  broadcast(connectedClients, payload);
};

const broadcastAlert = (level: AlertLevel, message: string, details?: Record<string, any>) => {
  if (!broadcast || !connectedClients) return;
  const payload: ServerToClientEvent = {
    event_type: WEBSOCKET_EVENTS.ALERT,
    data: { level, message, details },
  };
  logger.info.WS_MSG(`Broadcasting alert: ${JSON.stringify({ level, message, details }, null, 2)}`);
  broadcast(connectedClients, payload);
};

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

const requestDashboardStats = async (ws: WebSocket, data: any) => {
  const result = RequestDashboardStatsEventValidator.safeParse(data);

  if (!result.success) {
    logger.warn.WS_ERROR(`Invalid request_dashboard_stats event: ${JSON.stringify(result.error.issues, null, 2)}`);
    wsError(ws, 'Invalid request_dashboard_stats event', result.error.issues);
    return;
  }

  try {
    // Aggregate dashboard actions
    const totalActions = await DashboardAction.countDocuments();
    const actionsByTypeAgg = await DashboardAction.aggregate([{ $group: { _id: '$action', count: { $sum: 1 } } }]);
    const actionsByType: Record<string, number> = {};
    actionsByTypeAgg.forEach((row) => {
      actionsByType[row._id] = row.count;
    });
    const recentActionsRaw = await DashboardAction.find({}).sort({ timestamp: -1 }).limit(10).lean();
    // Remove _id and __v fields from each action
    const recentActions = recentActionsRaw.map(({ _id, __v, ...rest }) => rest);

    const stats = {
      totalActions,
      actionsByType,
      recentActions,
    };
    wsSuccess(ws, 'Dashboard stats', { stats });
    logger.info.WS_MSG(`Handled request_dashboard_stats: ${JSON.stringify(stats, null, 2)}`);
  } catch (err) {
    logger.warn.WS_ERROR(`Failed to get dashboard stats: ${String(err)}`);
    wsError(ws, 'Failed to get dashboard stats', { error: String(err) });
  }
};

export {
  setupWSController,
  broadcastVisitorUpdate,
  broadcastSessionActivity,
  broadcastAlert,
  requestDetailedStats,
  trackDashboardAction,
  requestDashboardStats,
};
