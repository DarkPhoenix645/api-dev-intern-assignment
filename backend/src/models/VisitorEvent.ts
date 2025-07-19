import mongoose from 'mongoose';

import { VisitorEventType } from '@custom-types/eventTypes';

export interface IVisitorEvent extends mongoose.Document {
  type: VisitorEventType;
  page: string;
  sessionId: string;
  timestamp: Date;
  country: string;
  metadata?: Record<string, any>;
}

// Static method type
interface VisitorEventModel extends mongoose.Model<IVisitorEvent> {
  archiveOldEvents(ageInDays?: number): Promise<void>;
}

// Time-series collection options
const visitorEventSchema = new mongoose.Schema<IVisitorEvent>(
  {
    type: { type: String, required: true, enum: Object.values(VisitorEventType) },
    page: { type: String, required: true },
    sessionId: { type: String, required: true, index: true },
    timestamp: { type: Date, required: true },
    country: { type: String, required: true },
    metadata: { type: mongoose.Schema.Types.Mixed },
  },
  {
    timeseries: {
      timeField: 'timestamp',
      metaField: 'sessionId',
      granularity: 'seconds',
    },
    collection: 'visitor_events',
  },
);

// Archive collection for data older than a year
const ARCHIVE_COLLECTION = 'visitor_events_archive';

visitorEventSchema.statics.archiveOldEvents = async function (ageInDays: number = 365) {
  const cutoff = new Date(Date.now() - ageInDays * 24 * 60 * 60 * 1000);
  const oldEvents = await this.find({ timestamp: { $lt: cutoff } });
  if (oldEvents.length > 0) {
    const archiveModel = mongoose.connection.collection(ARCHIVE_COLLECTION);
    await archiveModel.insertMany(oldEvents.map((e) => e.toObject()));
    await this.deleteMany({ _id: { $in: oldEvents.map((e) => e._id) } });
  }
};

const VisitorEvent = mongoose.model<IVisitorEvent, VisitorEventModel>('VisitorEvent', visitorEventSchema);
export default VisitorEvent;
