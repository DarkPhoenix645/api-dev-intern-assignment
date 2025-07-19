import z from 'zod';

const VisitorEventTypeEnum = z.enum(['pageview', 'click', 'session_end']);

export const VisitorEventDTOValidator = z.object({
  type: VisitorEventTypeEnum,
  page: z.string(),
  sessionId: z.string(),
  timestamp: z.string().refine((val) => !isNaN(Date.parse(val)), { message: 'Invalid ISO date string' }),
  country: z.string(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const AnalyticsSummaryDTOValidator = z.object({
  totalActive: z.number(),
  totalToday: z.number(),
  pagesVisited: z.record(z.string(), z.number()),
});

export const SessionInfoDTOValidator = z.object({
  sessionId: z.string(),
  journey: z.array(z.string()),
  currentPage: z.string(),
  duration: z.number(),
  country: z.string(),
});
