import { Router as WSRouter } from 'websocket-express';
import WEBSOCKET_EVENTS from '@constants/WEBSOCKET_EVENTS';
import type { ClientToServerEvent, ServerToClientEvent } from '@custom-types/DTOs/wsEvents.dto';
import {
  requestDetailedStats,
  trackDashboardAction,
  setupWSController,
  broadcastAlert,
} from '@controllers/wsController';
import { AlertLevel } from '@custom-types/eventTypes';
import jwt from 'jsonwebtoken';
import type { JwtPayload as MyJwtPayload } from '@custom-types/JwtPayload';
import { verifyToken, JwtType } from '@utils/helpers';
import { wsSuccess, wsError } from '@utils/wsResponse';
import logger from '@utils/logger';
import { EventType } from '@custom-types/logger';

const WS_TICKET_SECRET = process.env.WS_TICKET_SECRET || 'ws-ticket-secret';

const wsRouter = new WSRouter();

// Define an extended WebSocket type
interface ExtendedWebSocket extends WebSocket {
  _id: number;
  _connectedAt: string;
  _ip?: string;
  _userAgent?: string;
  _user?: MyJwtPayload;
}

// In-memory state for demonstration (replace with real DB/cache in production)
const connectedClients = new Set<ExtendedWebSocket>();

// Helper: assign a unique id to each ws connection
let nextWsId = 1;

// Helper: broadcast to all clients
function broadcast(clients: Set<any>, data: ServerToClientEvent) {
  for (const client of clients) {
    if (client.readyState === 1) {
      client.send(JSON.stringify(data));
    }
  }
}

// Inject broadcast and connectedClients into wsController
setupWSController(broadcast, connectedClients);

// Handler map for client events
const eventHandlers: Record<string, (ws: any, data: any) => void> = {
  [WEBSOCKET_EVENTS.REQUEST_DETAILED_STATS]: requestDetailedStats,
  [WEBSOCKET_EVENTS.TRACK_DASHBOARD_ACTION]: trackDashboardAction,
};

wsRouter.ws('/ws/analytics', async (req, res) => {
  // Parse wsTicket from query string
  const url = new URL(req.url, `http://${req.headers.host}`);
  const wsTicket = url.searchParams.get('wsTicket');
  let wsUser: MyJwtPayload | null = null;
  if (!wsTicket) {
    const ws = await res.accept();
    logger.warn.WS_AUTH(`Missing wsTicket. Connection refused. IP: ${req.socket?.remoteAddress}`);
    wsError(ws as unknown as WebSocket, 'Missing wsTicket. Connection refused.');
    ws.close();
    return;
  }
  try {
    const decoded = verifyToken(wsTicket, JwtType.WS_TICKET);
    wsUser = decoded as MyJwtPayload;
    logger.info.WS_AUTH(
      `WebSocket ticket authenticated: ${JSON.stringify({ user: wsUser, ip: req.socket?.remoteAddress }, null, 2)}`,
    );
  } catch (err) {
    const ws = await res.accept();
    logger.warn.WS_AUTH(
      `Invalid or expired wsTicket. Connection refused. Error: ${err}, IP: ${req.socket?.remoteAddress}`,
    );
    wsError(ws as unknown as WebSocket, 'Invalid or expired wsTicket. Connection refused.');
    ws.close();
    return;
  }
  const ws = (await res.accept()) as unknown as ExtendedWebSocket;
  ws._id = nextWsId++;
  ws._connectedAt = new Date().toISOString();
  ws._ip = req.headers['x-forwarded-for']?.toString() || req.socket?.remoteAddress || 'unknown';
  ws._userAgent = req.headers['user-agent']?.toString() || 'unknown';
  ws._user = wsUser || undefined;
  connectedClients.add(ws);

  // Send a success message to the client
  wsSuccess(ws as unknown as WebSocket, 'WebSocket connection authenticated.');
  logger.info.WS_CONNECT(
    `WebSocket client connected: ${JSON.stringify({ id: ws._id, ip: ws._ip, user: ws._user }, null, 2)}`,
  );

  // Prepare details for all active connections
  const connectionDetails = Array.from(connectedClients).map((client) => ({
    id: client._id,
    connectedAt: client._connectedAt,
    ip: client._ip,
    userAgent: client._userAgent,
    user: client._user?.email,
  }));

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

  ws.addEventListener('message', (event: MessageEvent) => {
    const msg = typeof event.data === 'string' ? event.data : '';
    let parsed: ClientToServerEvent;
    try {
      parsed = JSON.parse(msg);
      logger.info.WS_MSG(`WebSocket message received: ${JSON.stringify({ id: ws._id, user: ws._user, msg }, null, 2)}`);
    } catch {
      logger.warn.WS_ERROR(
        `Invalid JSON received: ${JSON.stringify({ id: ws._id, user: ws._user, raw: msg }, null, 2)}`,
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
          { id: ws._id, user: ws._user, eventType: parsed.event_type },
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
      `WebSocket client disconnected: ${JSON.stringify({ id: ws._id, ip: ws._ip, user: ws._user }, null, 2)}`,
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
  });

  // Send initial state to the dashboard
  ws.send(
    JSON.stringify({
      event_type: WEBSOCKET_EVENTS.USER_CONNECTED,
      data: {
        totalDashboards: connectedClients.size,
        connectedAt: ws._connectedAt,
        connections: connectionDetails,
      },
    } as ServerToClientEvent),
  );
});

export default wsRouter;
