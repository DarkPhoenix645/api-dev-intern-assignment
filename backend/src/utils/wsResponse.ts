import WEBSOCKET_EVENTS from '@constants/WEBSOCKET_EVENTS';
import { AlertLevel } from '@custom-types/eventTypes';

// Utility to send a structured success response over WebSocket
const wsSuccess = (ws: WebSocket, message: string, details?: Record<string, any>) => {
  ws.send(
    JSON.stringify({
      event_type: WEBSOCKET_EVENTS.ALERT,
      data: { level: AlertLevel.INFO, message, details },
    }),
  );
};

// Utility to send a structured error response over WebSocket
const wsError = (
  ws: WebSocket,
  message: string,
  details?: Record<string, any>,
  level: AlertLevel = AlertLevel.WARNING,
) => {
  ws.send(
    JSON.stringify({
      event_type: WEBSOCKET_EVENTS.ALERT,
      data: { level, message, details },
    }),
  );
};

export { wsSuccess, wsError };
