import { startArchiveCronJob } from './dbSetup';

startArchiveCronJob();

// Keep the process alive
setInterval(() => {}, 1 << 30);
