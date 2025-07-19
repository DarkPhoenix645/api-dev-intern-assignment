import mongoose from 'mongoose';

export interface ISession extends mongoose.Document {
  sessionId: string;
  country: string;
  pages: string[];
  lastActive: Date;
  startedAt: Date;
  endedAt?: Date;
  metadata?: Record<string, any>;
}

// Static method type
interface SessionModel extends mongoose.Model<ISession> {
  archiveOldSessions(ageInDays?: number): Promise<void>;
}

// Time-series collection options
const sessionSchema = new mongoose.Schema<ISession>(
  {
    sessionId: { type: String, required: true, unique: true },
    country: { type: String, required: true },
    pages: [{ type: String }],
    lastActive: { type: Date, required: true },
    startedAt: { type: Date, required: true },
    endedAt: { type: Date },
    metadata: { type: mongoose.Schema.Types.Mixed },
  },
  {
    timeseries: {
      timeField: 'lastActive',
      metaField: 'sessionId',
      granularity: 'seconds',
    },
    collection: 'sessions',
  },
);

// Archive collection for data older than a year
const ARCHIVE_COLLECTION = 'sessions_archive';

sessionSchema.statics.archiveOldSessions = async function (ageInDays: number = 365) {
  const cutoff = new Date(Date.now() - ageInDays * 24 * 60 * 60 * 1000);
  const oldSessions = await this.find({ lastActive: { $lt: cutoff } });
  if (oldSessions.length > 0) {
    const archiveModel = mongoose.connection.collection(ARCHIVE_COLLECTION);
    await archiveModel.insertMany(oldSessions.map((e) => e.toObject()));
    await this.deleteMany({ _id: { $in: oldSessions.map((e) => e._id) } });
  }
};

const Session = mongoose.model<ISession, SessionModel>('Session', sessionSchema);
export default Session;
