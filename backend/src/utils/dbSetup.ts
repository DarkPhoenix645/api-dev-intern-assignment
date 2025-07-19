import mongoose from 'mongoose';
import cron from 'node-cron';

import DashboardAction from '@models/DashboardAction';
import Session from '@models/Session';
import VisitorEvent from '@models/VisitorEvent';

import logger from './logger';

const ARCHIVE_AGE_DAYS = parseInt(process.env.ARCHIVE_AGE_DAYS || '365', 10);
const SESSION_IDLE_TIMEOUT_MINUTES = parseInt(process.env.SESSION_IDLE_TIMEOUT_MINUTES || '30', 10);

const collections = [
  {
    name: 'visitor_events',
    timeField: 'timestamp',
    metaField: 'sessionId',
    archive: 'visitor_events_archive',
    isTimeSeries: true,
  },
  {
    name: 'sessions',
    archive: 'sessions_archive',
    isTimeSeries: false,
  },
  {
    name: 'dashboard_actions',
    timeField: 'timestamp',
    metaField: 'userId',
    archive: 'dashboard_actions_archive',
    isTimeSeries: true,
  },
];

async function ensureTimeSeriesCollections() {
  const db = mongoose.connection.db;
  if (!db) throw new Error('No MongoDB connection');
  for (const col of collections) {
    const exists = (await db.listCollections({ name: col.name }).toArray()).length > 0;
    if (!exists) {
      if (col.isTimeSeries) {
        await db.createCollection(col.name, {
          timeseries: {
            timeField: col.timeField as string,
            metaField: col.metaField,
            granularity: 'seconds',
          },
        });
        logger.info.SERVER_MSG(`Created time-series collection: ${col.name}`);
      } else {
        await db.createCollection(col.name);
        logger.info.SERVER_MSG(`Created regular collection: ${col.name}`);
      }
    } else {
      logger.info.SERVER_MSG(`${col.isTimeSeries ? 'Time-series' : 'Regular'} collection already exists: ${col.name}`);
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

async function closeInactiveSessions() {
  const now = new Date();
  const idleCutoff = new Date(now.getTime() - SESSION_IDLE_TIMEOUT_MINUTES * 60 * 1000);
  const result = await Session.updateMany(
    {
      endedAt: { $exists: false },
      lastActive: { $lt: idleCutoff },
    },
    { $set: { endedAt: now } },
  );
  if (result.modifiedCount > 0) {
    logger.info.SERVER_MSG(`Closed ${result.modifiedCount} inactive sessions.`);
  }
}

// Start CRON Job on module load
function startArchiveCronJob() {
  cron.schedule('0 0 * * *', async () => {
    logger.info.SERVER_MSG('Running daily archive job...');
    await archiveOldData();
    await closeInactiveSessions();
  });
  // Also run the session closer every 5 minutes
  cron.schedule('*/5 * * * *', async () => {
    logger.info.SERVER_MSG('Checking for inactive sessions to close...');
    await closeInactiveSessions();
  });
  logger.info.SERVER_MSG('Archive cron job scheduled to run once every day at midnight.');
  logger.info.SERVER_MSG('Session closer cron job scheduled to run every 5 minutes.');
}

startArchiveCronJob();

export { ensureTimeSeriesCollections, archiveOldData, startArchiveCronJob, ARCHIVE_AGE_DAYS, closeInactiveSessions };

if (require.main === module) {
  // Run as a script
  mongoose.connect(process.env.MONGODB_HOST as string).then(async () => {
    await ensureTimeSeriesCollections();
    await archiveOldData();
    process.exit(0);
  });
}
