import cookieParser from 'cookie-parser';
import cors from 'cors';
import { configDotenv } from 'dotenv';
import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { WebSocketExpress } from 'websocket-express';

import { UserError } from '@custom-types/errorResponses';

import errorHandler from '@middleware/errorHandler';

import userRouter from '@routes/userRoutes';
import wsRouter from '@routes/wsRoutes';

import { ensureTimeSeriesCollections } from '@utils/dbSetup';
import logger from '@utils/logger';

configDotenv();

const app = new WebSocketExpress();
const port = process.env.PORT || 8080;
const ENV = process.env.NODE_ENV;

app.use(wsRouter);

if (ENV == 'production') {
  logger.info.SERVER_MSG('Runnning in Production Mode');
  logger.info.SERVER_MSG(`SITE_URL: ${process.env.SITE_URL}`);
  app.use(
    '/api',
    cors({
      origin: process.env.SITE_URL,
      credentials: true,
    }),
  );
} else {
  logger.info.SERVER_MSG('Runnning in Dev Mode');
  app.use(
    '/api',
    cors({
      origin: true,
      credentials: true,
    }),
  );
}

app.use(cookieParser());
app.use(WebSocketExpress.json());
app.use((err: any, req: Request, res: Response, next: Function) => {
  if (err instanceof SyntaxError && 'body' in err) {
    logger.info.USER_ERR(`Malformed JSON in request body: ${JSON.stringify(err, null, 2)}`);
    next(new UserError('Malformed JSON in the request body'));
  } else {
    next(err);
  }
});

app.get('/api', async (req: Request, res: Response) => {
  res.send('Hello World!');
});

app.use(userRouter);
app.use(errorHandler);

const startServer = async () => {
  await mongoose.connect(process.env.MONGODB_HOST as string);
  logger.info.SERVER_MSG('Connected to database');
  await ensureTimeSeriesCollections();
  const server = app.createServer();
  server.listen(port, () => {
    logger.info.SERVER_MSG(`Server is running at http://localhost:${port}`);
  });
};

startServer();
