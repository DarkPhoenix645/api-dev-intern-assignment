const WEBSOCKET_EVENTS = {
  // Server → Client Events
  VISITOR_UPDATE: 'visitor_update',
  USER_CONNECTED: 'user_connected',
  USER_DISCONNECTED: 'user_disconnected',
  SESSION_ACTIVITY: 'session_activity',
  ALERT: 'alert',

  // Client → Server Events
  REQUEST_DETAILED_STATS: 'request_detailed_stats',
  TRACK_DASHBOARD_ACTION: 'track_dashboard_action',
};

export default WEBSOCKET_EVENTS;
