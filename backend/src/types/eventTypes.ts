export enum VisitorEventType {
  PAGEVIEW = 'pageview',
  CLICK = 'click',
  SESSION_END = 'session_end',
}

export type VisitorEventTypeString = `${VisitorEventType}`;

export enum AlertLevel {
  INFO = 'info',
  WARNING = 'warning',
  MILESTONE = 'milestone',
}
