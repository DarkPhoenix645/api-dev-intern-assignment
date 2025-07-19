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
