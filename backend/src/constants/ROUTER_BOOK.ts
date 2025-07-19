const ROUTER_BOOK = {
  USER_AUTH: {
    REGISTER: { method: 'POST', path: '/api/auth/register' },
    ME: { method: 'GET', path: '/api/auth/me' },
    LOGIN: { method: 'POST', path: '/api/auth/login' },
    LOGOUT: { method: 'POST', path: '/api/auth/logout' },
    GEN_OTP: { method: 'POST', path: '/api/auth/gen-otp' },
    LOGIN_OTP: { method: 'POST', path: '/api/auth/login-otp' },
    GEN_RESET_OTP: { method: 'POST', path: '/api/auth/gen-reset-otp' },
    RESET_PASSWORD: { method: 'POST', path: '/api/auth/reset-password' },
    REFRESH_TOKEN: { method: 'POST', path: '/api/auth/refresh' },
    GEN_WS_TICKET: { method: 'POST', path: '/api/auth/gen-ws-ticket' },
  },
  VISITOR_ANALYTICS: {
    POST_EVENT: { method: 'POST', path: '/api/events' },
    GET_SUMMARY: { method: 'GET', path: '/api/analytics/summary' },
    GET_SESSIONS: { method: 'GET', path: '/api/analytics/sessions' },
    HEARTBEAT: { method: 'POST', path: '/api/heartbeat' },
  },
};

export default ROUTER_BOOK;
