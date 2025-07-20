import { Router as WSRouter } from 'websocket-express';

import { WEBSOCKET_EVENTS, WEBSOCKET_PATHS } from '@constants/WEBSOCKETS';

import {
  broadcastAlert,
  getInitialDashboardData,
  requestDashboardStats,
  requestDetailedStats,
  setupWSController,
  trackDashboardAction,
} from '@controllers/wsController';

import type { ClientToServerEvent, ServerToClientEvent } from '@custom-types/DTOs/wsEvents.dto';
import type { JwtPayload } from '@custom-types/JwtPayload';
import { AlertLevel } from '@custom-types/eventTypes';

import { JwtType, verifyToken } from '@utils/helpers';
import logger from '@utils/logger';
import { wsError, wsSuccess } from '@utils/wsResponse';

const wsRouter = new WSRouter();

// Helper: assign a unique id to each ws connection
let nextWsId = 1;

// Define an extended WebSocket type
interface ExtendedWebSocket extends WebSocket {
  _id: number;
  _connectedAt: string;
  _ip?: string;
  _userAgent?: string;
  _user?: JwtPayload;
}

// In-memory state for demonstration (replace with real DB/cache in production)
const connectionsMap: Record<string, Set<ExtendedWebSocket>> = {
  [WEBSOCKET_PATHS.ANALYTICS]: new Set<ExtendedWebSocket>(),
  [WEBSOCKET_PATHS.DASHBOARD_USAGE]: new Set<ExtendedWebSocket>(),
};

function addClientConnection(path: string, ws: ExtendedWebSocket, req: any, wsUser: any) {
  ws._id = nextWsId++;
  ws._connectedAt = new Date().toISOString();
  ws._ip = req.headers['x-forwarded-for']?.toString() || req.socket?.remoteAddress || 'unknown';
  ws._userAgent = req.headers['user-agent']?.toString() || 'unknown';
  ws._user = wsUser || undefined;
  if (!connectionsMap[path]) {
    connectionsMap[path] = new Set<ExtendedWebSocket>();
  }
  connectionsMap[path].add(ws);
}

// Helper: broadcast to all clients for a given path
function broadcast(clients: Set<any>, data: ServerToClientEvent) {
  for (const client of clients) {
    if (client.readyState === 1) {
      client.send(JSON.stringify(data));
    }
  }
}

// Inject broadcast and connectionsMap[ANALYTICS] into wsController (if needed)
setupWSController(broadcast, connectionsMap[WEBSOCKET_PATHS.ANALYTICS]);

// Handler map for client events
const eventHandlers: Record<string, (ws: any, data: any) => void> = {
  [WEBSOCKET_EVENTS.REQUEST_DETAILED_STATS]: requestDetailedStats,
  [WEBSOCKET_EVENTS.TRACK_DASHBOARD_ACTION]: trackDashboardAction,
  [WEBSOCKET_EVENTS.REQUEST_DASHBOARD_STATS]: requestDashboardStats,
};

// Abstracted wsTicket verification
async function verifyWsTicket(req, res, logger, wsError) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const wsTicket = url.searchParams.get('wsTicket');
  if (!wsTicket) {
    const ws = await res.accept();
    logger.warn.WS_AUTH(`Missing wsTicket. Connection refused. IP: ${req.socket?.remoteAddress}`);
    wsError(ws, 'Missing wsTicket. Connection refused.');
    broadcastAlert(AlertLevel.WARNING, 'Missing wsTicket. Connection refused.');
    ws.close();
    return { ws: null, wsUser: null };
  }
  try {
    const decoded = verifyToken(wsTicket, JwtType.WS_TICKET);
    logger.info.WS_AUTH(
      `WebSocket ticket authenticated: ${JSON.stringify({ user: decoded, ip: req.socket?.remoteAddress }, null, 2)}`,
    );
    const ws = await res.accept();
    return { ws, wsUser: decoded };
  } catch (err) {
    const ws = await res.accept();
    logger.warn.WS_AUTH(
      `Invalid or expired wsTicket. Connection refused. Error: ${err}, IP: ${req.socket?.remoteAddress}`,
    );
    wsError(ws, 'Invalid or expired wsTicket. Connection refused.');
    broadcastAlert(AlertLevel.WARNING, 'Invalid or expired wsTicket. Connection refused.');
    ws.close();
    return { ws: null, wsUser: null };
  }
}

wsRouter.ws(WEBSOCKET_PATHS.ANALYTICS, async (req, res) => {
  const { ws, wsUser } = await verifyWsTicket(req, res, logger, wsError);
  if (!ws) return;

  addClientConnection(WEBSOCKET_PATHS.ANALYTICS, ws, req, wsUser);
  const connectedClients = connectionsMap[WEBSOCKET_PATHS.ANALYTICS];

  // Milestone alert for user connect
  broadcastAlert(AlertLevel.MILESTONE, `User connected: ${ws._user?.email || ws._id}`);

  // Send a success message to the client
  wsSuccess(ws as unknown as WebSocket, 'WebSocket connection authenticated.');
  logger.info.WS_CONNECT(
    `WebSocket client connected: ${JSON.stringify({ id: ws._id, ip: ws._ip, user: ws._user.email }, null, 2)}`,
  );

  // Prepare details for all active connections
  const connectionDetails = Array.from(connectedClients).map((client) => ({
    id: client._id,
    connectedAt: client._connectedAt,
    ip: client._ip,
    userAgent: client._userAgent,
    user: client._user?.email,
  }));

  // Get real initial dashboard data
  const initialData = await getInitialDashboardData();

  ws.send(
    JSON.stringify({
      event_type: WEBSOCKET_EVENTS.INITIAL_DATA,
      data: {
        totalDashboards: connectedClients.size,
        connectedAt: ws._connectedAt,
        connections: connectionDetails,
        ...initialData,
      },
    } as ServerToClientEvent),
  );

  // Broadcast user_connected to all dashboards
  const userConnectedEvent = {
    event_type: WEBSOCKET_EVENTS.USER_CONNECTED,
    data: {
      totalDashboards: connectedClients.size,
      connectedAt: ws._connectedAt,
      connections: connectionDetails,
    },
  };

  broadcast(connectedClients, userConnectedEvent);

  ws.addEventListener('close', () => {
    connectedClients.delete(ws);
    logger.info.WS_DISCONNECT(
      `WebSocket client disconnected: ${JSON.stringify({ id: ws._id, ip: ws._ip, user: ws._user.email }, null, 2)}`,
    );
    const connectionDetails = Array.from(connectedClients).map((client) => ({
      id: client._id,
      connectedAt: client._connectedAt,
      ip: client._ip,
      userAgent: client._userAgent,
    }));
    const userDisconnectedEvent = {
      event_type: WEBSOCKET_EVENTS.USER_DISCONNECTED,
      data: {
        totalDashboards: connectedClients.size,
        connections: connectionDetails,
      },
    };
    broadcast(connectedClients, userDisconnectedEvent);
    // Milestone alert for user disconnect
    broadcastAlert(AlertLevel.MILESTONE, `User disconnected: ${ws._user?.email || ws._id}`);
  });
});

wsRouter.ws(WEBSOCKET_PATHS.DASHBOARD_USAGE, async (req, res) => {
  const { ws, wsUser } = await verifyWsTicket(req, res, logger, wsError);
  if (!ws) return;
  addClientConnection(WEBSOCKET_PATHS.DASHBOARD_USAGE, ws, req, wsUser);
  const connectedClients = connectionsMap[WEBSOCKET_PATHS.DASHBOARD_USAGE];

  // Milestone alert for user connect
  broadcastAlert(AlertLevel.MILESTONE, `User connected: ${ws._user?.email || ws._id}`);

  // Send a success message to the client
  wsSuccess(ws as unknown as WebSocket, 'WebSocket connection authenticated.');
  logger.info.WS_CONNECT(
    `WebSocket client connected: ${JSON.stringify({ id: ws._id, ip: ws._ip, user: ws._user.email }, null, 2)}`,
  );

  ws.addEventListener('message', (event: MessageEvent) => {
    const msg = typeof event.data === 'string' ? event.data : '';
    let parsed: ClientToServerEvent;
    try {
      parsed = JSON.parse(msg);
      logger.info.WS_MSG(
        `WebSocket message received: ${JSON.stringify({ id: ws._id, user: ws._user.email, msg: parsed }, null, 2)}`,
      );
    } catch {
      logger.warn.WS_ERROR(
        `Invalid JSON received: ${JSON.stringify({ id: ws._id, user: ws._user.email, raw: msg }, null, 2)}`,
      );
      wsError(ws as unknown as WebSocket, 'Invalid JSON');
      return;
    }

    const handler = eventHandlers[parsed.event_type];

    if (handler) {
      handler(ws, parsed);
    } else {
      logger.warn.WS_ERROR(
        `Unknown event type received: ${JSON.stringify(
          { id: ws._id, user: ws._user.email, eventType: parsed.event_type },
          null,
          2,
        )}`,
      );
      wsError(ws as unknown as WebSocket, 'Unknown event type');
    }
  });

  ws.addEventListener('close', () => {
    connectedClients.delete(ws);
    logger.info.WS_DISCONNECT(
      `WebSocket client disconnected: ${JSON.stringify({ id: ws._id, ip: ws._ip, user: ws._user.email }, null, 2)}`,
    );
    const connectionDetails = Array.from(connectedClients).map((client) => ({
      id: client._id,
      connectedAt: client._connectedAt,
      ip: client._ip,
      userAgent: client._userAgent,
    }));
    const userDisconnectedEvent = {
      event_type: WEBSOCKET_EVENTS.USER_DISCONNECTED,
      data: {
        totalDashboards: connectedClients.size,
        connections: connectionDetails,
      },
    };
    broadcast(connectedClients, userDisconnectedEvent);
    // Milestone alert for user disconnect
    broadcastAlert(AlertLevel.MILESTONE, `User disconnected: ${ws._user?.email || ws._id}`);
  });
});

export default wsRouter;
