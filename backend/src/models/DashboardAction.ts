import mongoose, { ObjectId } from 'mongoose';

export interface IDashboardAction extends mongoose.Document {
  userId?: ObjectId;
  action: string;
  details: Record<string, any>;
  timestamp: Date;
}

// Static method type
interface DashboardActionModel extends mongoose.Model<IDashboardAction> {
  archiveOldActions(ageInDays?: number): Promise<void>;
}

// Time-series collection options
const dashboardActionSchema = new mongoose.Schema<IDashboardAction>(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    action: { type: String, required: true },
    details: { type: mongoose.Schema.Types.Mixed, required: true },
    timestamp: { type: Date, default: Date.now },
  },
  {
    timeseries: {
      timeField: 'timestamp',
      metaField: 'userId',
      granularity: 'seconds',
    },
    collection: 'dashboard_actions',
  },
);

// Archive collection for data older than a year
const ARCHIVE_COLLECTION = 'dashboard_actions_archive';

dashboardActionSchema.statics.archiveOldActions = async function (ageInDays: number = 365) {
  const cutoff = new Date(Date.now() - ageInDays * 24 * 60 * 60 * 1000);
  const oldActions = await this.find({ timestamp: { $lt: cutoff } });
  if (oldActions.length > 0) {
    const archiveModel = mongoose.connection.collection(ARCHIVE_COLLECTION);
    await archiveModel.insertMany(oldActions.map((e) => e.toObject()));
    await this.deleteMany({ _id: { $in: oldActions.map((e) => e._id) } });
  }
};

const DashboardAction = mongoose.model<IDashboardAction, DashboardActionModel>(
  'DashboardAction',
  dashboardActionSchema,
);
export default DashboardAction;
