const WEBSOCKET_EVENTS = {
  // Server → Client Events
  INITIAL_DATA: 'initial_data',
  VISITOR_UPDATE: 'visitor_update',
  USER_CONNECTED: 'user_connected',
  USER_DISCONNECTED: 'user_disconnected',
  SESSION_ACTIVITY: 'session_activity',
  ALERT: 'alert',

  // Client → Server Events
  REQUEST_DETAILED_STATS: 'request_detailed_stats',
  TRACK_DASHBOARD_ACTION: 'track_dashboard_action',
  REQUEST_DASHBOARD_STATS: 'request_dashboard_stats',
};

const WEBSOCKET_PATHS = {
  ANALYTICS: '/ws/analytics',
  DASHBOARD_USAGE: '/ws/dashboard-usage',
};

export { WEBSOCKET_EVENTS, WEBSOCKET_PATHS };
