import { VisitorEventType } from '@custom-types/eventTypes';

export interface VisitorEventDTO {
  type: VisitorEventType;
  page: string;
  sessionId: string;
  timestamp: string; // ISO string
  country: string;
  metadata?: Record<string, any>;
}

// Analytics Summary DTO for GET /api/analytics/summary
export interface AnalyticsSummaryDTO {
  totalActive: number;
  totalToday: number;
  pagesVisited: Record<string, number>;
}

// Session Info DTO for GET /api/analytics/sessions
export interface SessionInfoDTO {
  sessionId: string;
  journey: string[];
  currentPage: string;
  duration: number; // seconds
  country: string;
}
