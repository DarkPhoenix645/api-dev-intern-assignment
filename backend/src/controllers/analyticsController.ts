import { NextFunction, Request, Response } from 'express';

import { broadcastSessionActivity, broadcastVisitorUpdate } from '@controllers/wsController';

import { VisitorEventDTOValidator } from '@custom-types/DTOs/visitorAnalyticsDTOValidator';
import { UserError } from '@custom-types/errorResponses';

import { RequestWithUser } from '@middleware/requireAuth';

import Session from '@models/Session';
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

const postVisitorEvent = async (req: RequestWithUser, res: Response, next: NextFunction) => {
  try {
    const validation = VisitorEventDTOValidator.safeParse(req.body);
    if (!validation.success) {
      return next(new UserError(validation.error.message));
    }
    const { type, page, timestamp, country, metadata } = validation.data;
    const sessionId = req.sessionId;
    const event = await VisitorEvent.create({
      type,
      page,
      sessionId,
      timestamp: new Date(timestamp),
      country,
      metadata,
    });

    // Update or create session
    let session = await Session.findOne({ sessionId });
    if (!session) {
      session = await Session.create({
        sessionId,
        country,
        pages: [page],
        lastActive: new Date(timestamp),
        startedAt: new Date(timestamp),
        metadata,
      });
    } else {
      session.pages.push(page);
      session.lastActive = new Date(timestamp);
      if (type === 'session_end') session.endedAt = new Date(timestamp);
      await session.save();
    }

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
    res.status(201).json({ message: 'Event recorded', event });
  } catch (err) {
    res.status(500).json({ message: 'Failed to record event', error: err });
  }
};

const getAnalyticsSummary = async (req: Request, res: Response) => {
  try {
    const summary = await getSummary();
    res.json(summary);
  } catch (err) {
    res.status(500).json({ message: 'Failed to get summary', error: err });
  }
};

const getAnalyticsSessions = async (req: Request, res: Response) => {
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
    res.json(sessionInfos);
  } catch (err) {
    res.status(500).json({ message: 'Failed to get sessions', error: err });
  }
};

export { postVisitorEvent, getAnalyticsSummary, getAnalyticsSessions };
