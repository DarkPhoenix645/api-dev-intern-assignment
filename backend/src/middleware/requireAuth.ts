import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

import { UserError } from '@custom-types/errorResponses';

import User, { IUser } from '@models/User';

interface RequestWithUser<TParams = {}, TResBody = {}, TReqBody = {}> extends Request<TParams, TResBody, TReqBody> {
  userObj?: IUser;
  sessionId?: string;
}

enum AuthLevels {
  ADMIN = 0,
  USER = 1,
}

function requireAuth(authLevel: AuthLevels) {
  return async (req: RequestWithUser, res: Response, next: NextFunction) => {
    const token = req.cookies.jwt;
    const sessionId = req.cookies.sessionId;

    let decodedTokenVal;
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as {
          id: string;
        };
        decodedTokenVal = decoded.id;
      } catch (err) {
        return next(new UserError('Invalid JWT', '403'));
      }
    } else {
      return next(new UserError('JWT does not exist, please login using your credentials first', '403'));
    }

    const userObj = await User.findOne({ _id: decodedTokenVal });
    if (userObj && userObj._id) {
      if (authLevel < userObj.authLevel) {
        return next(new UserError('You do not have the necessary access level to perform this action', '401'));
      }

      req.userObj = userObj;
      req.sessionId = sessionId;
      return next();
    } else {
      return next(new UserError('Invalid Credentials'));
    }
  };
}

export { requireAuth, RequestWithUser, AuthLevels };
