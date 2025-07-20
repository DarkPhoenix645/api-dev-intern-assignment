import { NextFunction, Request, Response } from 'express';

import { broadcastSessionActivity, broadcastVisitorUpdate } from '@controllers/wsController';

import { VisitorEventDTOValidator } from '@custom-types/DTOs/visitorAnalyticsDTOValidator';
import { ServerError, UserError } from '@custom-types/errorResponses';
import SuccessResponse from '@custom-types/successResponses';

import { RequestWithUserData } from '@middleware/requireAuth';
import successHandler from '@middleware/successHandler';

import Session, { ISession } from '@models/Session';
import VisitorEvent from '@models/VisitorEvent';

// Helper to get analytics summary
async function getSummary() {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [totalActive, totalToday, events] = await Promise.all([
    Session.countDocuments({ endedAt: { $exists: false } }),
    VisitorEvent.countDocuments({ timestamp: { $gte: startOfDay } }),
    VisitorEvent.find({ timestamp: { $gte: startOfDay } }),
  ]);
  const pagesVisited: Record<string, number> = {};
  for (const event of events) {
    if (!pagesVisited[event.page]) pagesVisited[event.page] = 0;
    pagesVisited[event.page]++;
  }
  return { totalActive, totalToday, pagesVisited };
}

const postVisitorEvent = async (req: RequestWithUserData, res: Response, next: NextFunction) => {
  try {
    const validation = VisitorEventDTOValidator.safeParse(req.body);
    if (!validation.success) {
      return next(new UserError(validation.error.message));
    }
    const { type, page, timestamp, metadata } = validation.data;
    let { country } = validation.data;
    const sessionId = req.sessionId;
    const session = req.session as ISession;

    // Fallback to country defined in the session if not specified in the request
    country = country ? country : (req.session?.country as string);
    const event = await VisitorEvent.create({
      type,
      page,
      sessionId,
      timestamp: new Date(timestamp),
      country,
      metadata,
    });

    if (!session.pages.includes(page)) {
      session.pages.push(page);
    }
    session.lastActive = new Date(timestamp);
    if (type === 'session_end') session.endedAt = new Date(timestamp);
    await session.save();
    // Broadcast visitor_update and session_activity
    const stats = await getSummary();
    broadcastVisitorUpdate(event, stats);
    broadcastSessionActivity({
      sessionId: session.sessionId,
      journey: session.pages,
      currentPage: page,
      duration: Math.floor((new Date(timestamp).getTime() - session.startedAt.getTime()) / 1000),
      country: session.country,
    });
    successHandler(new SuccessResponse('Event Recorded', '201'), res, { event });
  } catch (err) {
    next(new ServerError(`Failed to record event, ${JSON.stringify(err, null, 2)}`));
  }
};

const getAnalyticsSummary = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const summary = await getSummary();
    successHandler(new SuccessResponse('Successfully fetched summary', '200'), res, { summary });
  } catch (err) {
    next(new ServerError('Failed to get summary'));
  }
};

const getAnalyticsSessions = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sessions = await Session.find({ endedAt: { $exists: false } });
    const now = new Date();
    const sessionInfos = sessions.map((session) => ({
      sessionId: session.sessionId,
      journey: session.pages,
      currentPage: session.pages[session.pages.length - 1],
      duration: Math.floor((now.getTime() - session.startedAt.getTime()) / 1000),
      country: session.country,
    }));
    successHandler(new SuccessResponse('Successfully fetched sessions info', '200'), res, { sessionInfos });
  } catch (err) {
    next(new ServerError('Failed to get sessions info'));
  }
};

export { postVisitorEvent, getAnalyticsSummary, getAnalyticsSessions };
