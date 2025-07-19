import mongoose from 'mongoose';
import cron from 'node-cron';
import logger from './logger';
import VisitorEvent from '@models/VisitorEvent';
import Session from '@models/Session';
import DashboardAction from '@models/DashboardAction';

const ARCHIVE_AGE_DAYS = parseInt(process.env.ARCHIVE_AGE_DAYS || '365', 10);

const DB = process.env.MONGODB_DB || 'test';
const collections = [
  {
    name: 'visitor_events',
    timeField: 'timestamp',
    metaField: 'sessionId',
    archive: 'visitor_events_archive',
  },
  {
    name: 'sessions',
    timeField: 'lastActive',
    metaField: 'sessionId',
    archive: 'sessions_archive',
  },
  {
    name: 'dashboard_actions',
    timeField: 'timestamp',
    metaField: 'userId',
    archive: 'dashboard_actions_archive',
  },
];

async function ensureTimeSeriesCollections() {
  const db = mongoose.connection.db;
  if (!db) throw new Error('No MongoDB connection');
  for (const col of collections) {
    const exists = (await db.listCollections({ name: col.name }).toArray()).length > 0;
    if (!exists) {
      await db.createCollection(col.name, {
        timeseries: {
          timeField: col.timeField,
          metaField: col.metaField,
          granularity: 'seconds',
        },
      });
      logger.info.SERVER_MSG(`Created time-series collection: ${col.name}`);
    } else {
      logger.info.SERVER_MSG(`Time-series collection already exists: ${col.name}`);
    }
    // Ensure archive collection exists
    const archiveExists = (await db.listCollections({ name: col.archive }).toArray()).length > 0;
    if (!archiveExists) {
      await db.createCollection(col.archive);
      logger.info.SERVER_MSG(`Created archive collection: ${col.archive}`);
    } else {
      logger.info.SERVER_MSG(`Archive collection already exists: ${col.archive}`);
    }
  }
}

// Archives data older than ARCHIVE_AGE_DAYS
async function archiveOldData() {
  await VisitorEvent.archiveOldEvents(ARCHIVE_AGE_DAYS);
  await Session.archiveOldSessions(ARCHIVE_AGE_DAYS);
  await DashboardAction.archiveOldActions(ARCHIVE_AGE_DAYS);
  logger.info.SERVER_MSG('Archiving complete.');
}

// Start CRON Job on module load
function startArchiveCronJob() {
  cron.schedule('0 0 * * *', async () => {
    logger.info.SERVER_MSG('Running daily archive job...');
    await mongoose.connect(process.env.MONGODB_HOST as string);
    await archiveOldData();
    await mongoose.disconnect();
  });
  logger.info.SERVER_MSG('Archive cron job scheduled to run once every day at midnight.');
}

startArchiveCronJob();

export { ensureTimeSeriesCollections, archiveOldData, startArchiveCronJob, ARCHIVE_AGE_DAYS };

if (require.main === module) {
  // Run as a script
  mongoose.connect(process.env.MONGODB_HOST as string).then(async () => {
    await ensureTimeSeriesCollections();
    await archiveOldData();
    process.exit(0);
  });
}
