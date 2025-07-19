import express, { Router } from 'express';

import routes from '@constants/ROUTER_BOOK';

import {
  getAnalyticsSessions,
  getAnalyticsSummary,
  heartbeat,
  postVisitorEvent,
} from '@controllers/analyticsController';
import {
  genWSTicket,
  generateOTP,
  generateResetOTP,
  getCurrentUser,
  loginUser,
  logoutUser,
  processOTPLogin,
  refreshTokenHandler,
  registerUser,
  resetPassword,
} from '@controllers/userController';

import { AuthLevels, requireAuth } from '@middleware/requireAuth';

const router: Router = express.Router();

/* Some info:
Decided to not use the path methods from the ROUTER_BOOK.ts file for better readability, the path methods are 
still documented in the ROUTER_BOOK.ts file for reference
*/

// Auth routes
router.post(routes.USER_AUTH.REGISTER.path, registerUser);
router.post(routes.USER_AUTH.LOGIN.path, loginUser);
router.post(routes.USER_AUTH.GEN_OTP.path, generateOTP);
router.post(routes.USER_AUTH.LOGIN_OTP.path, processOTPLogin);
router.post(routes.USER_AUTH.GEN_RESET_OTP.path, generateResetOTP);
router.post(routes.USER_AUTH.RESET_PASSWORD.path, resetPassword);
router.post(routes.USER_AUTH.REFRESH_TOKEN.path, refreshTokenHandler);
router.post(routes.USER_AUTH.LOGOUT.path, logoutUser);
router.get(routes.USER_AUTH.ME.path, requireAuth(AuthLevels.USER), getCurrentUser);

// Analytics routes
router.post(routes.VISITOR_ANALYTICS.POST_EVENT.path, requireAuth(AuthLevels.USER), postVisitorEvent);
router.get(routes.VISITOR_ANALYTICS.GET_SUMMARY.path, requireAuth(AuthLevels.ADMIN), getAnalyticsSummary);
router.get(routes.VISITOR_ANALYTICS.GET_SESSIONS.path, requireAuth(AuthLevels.ADMIN), getAnalyticsSessions);
router.post(routes.VISITOR_ANALYTICS.HEARTBEAT.path, requireAuth(AuthLevels.USER), heartbeat);

router.post(routes.USER_AUTH.GEN_WS_TICKET.path, requireAuth(AuthLevels.ADMIN), genWSTicket);

export default router;
