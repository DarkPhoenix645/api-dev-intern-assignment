import { VisitorEventType } from '@custom-types/eventTypes';

export interface VisitorEventDTO {
  type: VisitorEventType;
  page: string;
  sessionId: string;
  timestamp: string; // ISO string
  country: string;
  metadata?: Record<string, any>;
}
