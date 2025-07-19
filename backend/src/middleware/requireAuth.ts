import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

import { NotFoundError, UserError } from '@custom-types/errorResponses';

import Session, { ISession } from '@models/Session';
import User, { IUser } from '@models/User';

import { JwtType, verifyToken } from '@utils/helpers';
import logger from '@utils/logger';

interface RequestWithUserData<TParams = {}, TResBody = {}, TReqBody = {}> extends Request<TParams, TResBody, TReqBody> {
  userObj?: IUser;
  sessionId?: string;
  session?: ISession;
}

enum AuthLevels {
  ADMIN = 0,
  USER = 1,
}

function requireAuth(authLevel: AuthLevels) {
  return async (req: RequestWithUserData, res: Response, next: NextFunction) => {
    const token = req.cookies.jwtToken;
    const sessionId = req.cookies.sessionId;
    let session;

    let decodedTokenVal;
    if (token) {
      try {
        const decoded = verifyToken(token, JwtType.SESSION) as { id: string };
        decodedTokenVal = decoded.id;
      } catch (err) {
        return next(new UserError('Invalid JWT', '403'));
      }
    } else {
      return next(new UserError('JWT does not exist, please login using your credentials first', '403'));
    }

    if (sessionId) {
      session = await Session.findOne({ sessionId });
      if (!session || session.endedAt < Date.now()) {
        return next(new NotFoundError('Invalid Session ID'));
      }
    } else {
      return next(new UserError('Session ID does not exist, please login using your credentials first', '403'));
    }

    const userObj = await User.findOne({ _id: decodedTokenVal });
    if (userObj && userObj._id) {
      if (authLevel < userObj.authLevel) {
        return next(new UserError('You do not have the necessary access level to perform this action', '401'));
      }

      req.userObj = userObj;
      req.sessionId = sessionId;
      req.session = session;
      return next();
    } else {
      return next(new UserError('Invalid Credentials'));
    }
  };
}

export { requireAuth, RequestWithUserData, AuthLevels };
