import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

import {
  UserAuthDTOValidator,
  UserEmailDTOValidator,
  UserOTPAuthDTOValidator,
  UserRegisterDTOValidator,
  UserResetPassDTOValidator,
} from '@custom-types/DTOs/userDTOValidator';
import { JwtPayload } from '@custom-types/JwtPayload';
import { ServerError, UserError } from '@custom-types/errorResponses';
import SuccessResponse from '@custom-types/successResponses';

import { RequestWithUserData } from '@middleware/requireAuth';
import successHandler from '@middleware/successHandler';

import Session, { ISession } from '@models/Session';
import User, { IUser } from '@models/User';

import {
  JwtType,
  createJwtToken,
  createRefreshToken,
  createUserSession,
  genSendOTPEmail,
  setCookies,
  verifyToken,
} from '@utils/helpers';
import logger from '@utils/logger';

const WS_TICKET_SECRET = process.env.WS_TICKET_SECRET || 'ws-ticket-secret';
const WS_TICKET_EXPIRES_IN = 2 * 60; // 2 minutes in seconds

const redactUser = (user: IUser) => {
  const { _id, __v, password, otp, otpExpires, ...redactedUser } = user.toObject();
  return redactedUser;
};

const registerUser = async (req: Request, res: Response, next: NextFunction) => {
  const validation = UserRegisterDTOValidator.safeParse(req.body);
  if (!validation.success) {
    return next(new UserError(validation.error.message));
  }

  const { name, email, password, authLevel } = validation.data;
  logger.info.USER_REQ(`Creating a new user: ${name} (${email})`);

  try {
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      logger.warn.USER_ERR(`Attempt to register with existing email: ${email}`);
      return next(new UserError('A user with this email already exists.'));
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User({
      name,
      email,
      password: hashedPassword,
      authLevel,
    });

    await newUser.save();

    const redactedUser = redactUser(newUser);
    logger.info.USER_REQ(`User registered successfully: ${name} (${email})`);
    successHandler(new SuccessResponse('User registered successfully', '201'), res, { redactedUser });
  } catch (err) {
    logger.error.SERVER_ERR(`Error registering user: ${JSON.stringify(err, null, 2)}`);
    next(new ServerError('Failed to register user.'));
  }
};

const loginUser = async (req: Request, res: Response, next: NextFunction) => {
  const validation = UserAuthDTOValidator.safeParse(req.body);
  if (!validation.success) {
    return next(new UserError(validation.error.message));
  }

  const { email, password } = validation.data;
  logger.info.USER_REQ(`Login attempt for user: ${email}`);

  try {
    const user = await User.findOne({ email });
    if (!user) {
      logger.warn.USER_ERR(`Login failed: user not found (${email})`);
      return next(new UserError('Invalid email or password.'));
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      logger.warn.USER_ERR(`Login failed: incorrect password (${email})`);
      return next(new UserError('Invalid email or password.'));
    }

    const redactedUser = redactUser(user);

    const payload: JwtPayload = {
      id: user._id as string,
      email: user.email,
      hash: user.password,
    };

    const sessionId = await createUserSession(req, user);
    const jwtToken = createJwtToken(payload);
    const refreshToken = createRefreshToken(payload);
    setCookies(jwtToken, refreshToken, sessionId, res);

    logger.info.USER_REQ(`User logged in successfully: ${email}`);
    successHandler(new SuccessResponse('Login successful', '200'), res, {
      redactedUser,
    });
  } catch (err) {
    logger.error.SERVER_ERR(`Error logging in user: ${JSON.stringify(err, null, 2)}`);
    next(new ServerError('Failed to login user.'));
  }
};

const generateOTP = async (req: Request, res: Response, next: NextFunction) => {
  const validation = UserEmailDTOValidator.safeParse(req.body);
  if (!validation.success) {
    return next(new UserError(validation.error.message));
  }
  const { email } = validation.data;

  try {
    const user = await User.findOne({ email });
    if (!user) {
      return next(new UserError('User not found.'));
    }

    await genSendOTPEmail(user, 6);

    logger.info.USER_REQ(`OTP sent to ${email}`);
    successHandler(new SuccessResponse('OTP sent to your email', '200'), res);
  } catch (err) {
    logger.error.SERVER_ERR(`Error generating OTP: ${JSON.stringify(err, null, 2)}`);
    next(new ServerError('Failed to generate OTP.'));
  }
};

const processOTPLogin = async (req: Request, res: Response, next: NextFunction) => {
  const validation = UserOTPAuthDTOValidator.safeParse(req.body);
  if (!validation.success) {
    return next(new UserError(validation.error.message));
  }
  const { email, otp } = validation.data;

  try {
    const user = await User.findOne({ email });
    if (!user || !user.otp || !user.otpExpires) {
      return next(new UserError('OTP not found or expired.'));
    }
    if (user.otp !== otp) {
      return next(new UserError('Invalid OTP.'));
    }
    if (Date.now() > user.otpExpires) {
      return next(new UserError('OTP has expired.'));
    }

    const redactedUser = redactUser(user);

    // Clear OTP fields
    user.otp = '';
    user.otpExpires = 0;
    await user.save();

    const sessionId = await createUserSession(req, user);

    // Generate tokens
    const payload: JwtPayload = {
      id: user._id as string,
      email: user.email,
      hash: user.password,
    };

    const jwtToken = createJwtToken(payload);
    const refreshToken = createRefreshToken(payload);
    setCookies(jwtToken, refreshToken, sessionId, res);

    logger.info.USER_REQ(`OTP login successful for ${email}`);

    successHandler(new SuccessResponse('Login successful', '200'), res, {
      redactedUser,
    });
  } catch (err) {
    logger.error.SERVER_ERR(`Error processing OTP login: ${JSON.stringify(err, null, 2)}`);
    next(new ServerError('Failed to process OTP login.'));
  }
};

const generateResetOTP = async (req: Request, res: Response, next: NextFunction) => {
  const validation = UserEmailDTOValidator.safeParse(req.body);
  if (!validation.success) {
    return next(new UserError(validation.error.message));
  }
  const { email } = validation.data;

  try {
    const user = await User.findOne({ email });
    if (!user) {
      return next(new UserError('User not found.'));
    }

    await genSendOTPEmail(user, 6);

    logger.info.USER_REQ(`OTP sent to ${email}`);
    successHandler(new SuccessResponse('OTP sent to your email', '200'), res);
  } catch (err) {
    logger.error.SERVER_ERR(`Error generating OTP: ${JSON.stringify(err, null, 2)}`);
    next(new ServerError('Failed to generate OTP.'));
  }
};

const resetPassword = async (req: Request, res: Response, next: NextFunction) => {
  const validation = UserResetPassDTOValidator.safeParse(req.body);
  if (!validation.success) {
    return next(new UserError(validation.error.message));
  }
  const { email, otp, newPassword } = validation.data;

  try {
    const user = await User.findOne({ email });
    if (!user || !user.otp || !user.otpExpires) {
      return next(new UserError('OTP not found or expired.'));
    }
    if (user.otp !== otp) {
      return next(new UserError('Invalid OTP.'));
    }
    if (Date.now() > user.otpExpires) {
      return next(new UserError('OTP has expired.'));
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    user.otp = '';
    user.otpExpires = 0;
    user.password = hashedPassword;
    await user.save();

    logger.info.USER_REQ(`Password change successful for ${email}`);

    successHandler(new SuccessResponse('Password changed successfully', '200'), res);
  } catch (err) {
    logger.error.SERVER_ERR(`Error processing OTP login: ${JSON.stringify(err, null, 2)}`);
    next(new ServerError('Failed to process OTP login.'));
  }
};

const refreshTokenHandler = async (req: Request, res: Response, next: NextFunction) => {
  const refreshToken = req.cookies?.refreshToken;

  if (!refreshToken) {
    return next(new UserError('Refresh token is required.', '403'));
  }

  try {
    const decoded = verifyToken(refreshToken, JwtType.REFRESH);

    const user = await User.findOne({ _id: decoded.id });

    /*
    Check if the user we are refreshing the token for meets the conditions:
        1. Exists
        2. Has an active account
        3, The hashed password and the hash stored in the signed refresh token match (passwords have not been changed)
    */
    if (user && !user.deactivated && user.password === decoded.hash) {
      const payload: JwtPayload = {
        id: decoded.id,
        email: decoded.email,
        hash: decoded.hash,
      };
      const jwtToken = createJwtToken(payload);
      const refreshToken = createRefreshToken(payload);
      const sessionId = await createUserSession(req, user);

      setCookies(jwtToken, refreshToken, sessionId, res);

      logger.info.USER_REQ(`Refresh token successful for user: ${decoded.email}`);

      successHandler(new SuccessResponse('Token refreshed', '200'), res);
    } else {
      logger.warn.USER_ERR(`Deactivated user account (${decoded.email}) refresh token attempt`);
      return next(new UserError('Your account has been deactivated', '403'));
    }
  } catch (err) {
    logger.warn.USER_ERR(`Invalid or expired refresh token: ${JSON.stringify(err, null, 2)}`);
    return next(new UserError('Invalid or expired refresh token.'));
  }
};

const logoutUser = async (req: RequestWithUserData, res: Response) => {
  const session = req.session;
  if (session) {
    session.endedAt = new Date();
    await session.save();
  }

  res.clearCookie('jwtToken');
  res.clearCookie('refreshToken');
  res.clearCookie('sessionId');
  successHandler(new SuccessResponse('Logged out successfully', '200'), res);
};

const getCurrentUser = async (req: RequestWithUserData, res: Response) => {
  const user = req.userObj as IUser;
  const redactedUser = redactUser(user);
  successHandler(new SuccessResponse('Successfully fetched user', '200'), res, { redactedUser });
};

const genWSTicket = async (req: RequestWithUserData, res: Response, next: NextFunction) => {
  if (!req.userObj) {
    return next(new UserError('Not authenticated', '401'));
  }
  try {
    const wsTicket = jwt.sign({ id: req.userObj._id, email: req.userObj.email }, WS_TICKET_SECRET, {
      expiresIn: WS_TICKET_EXPIRES_IN,
    });
    logger.info.USER_REQ(`WS ticket generated for user: ${req.userObj.email}`);
    successHandler(new SuccessResponse('WS ticket generated', '200'), res, { wsTicket });
  } catch (err) {
    logger.warn.USER_ERR(`Failed to generate ws-ticket: ${JSON.stringify(err, null, 2)}`);
    return next(new ServerError('Failed to generate ws-ticket'));
  }
};

const heartbeat = async (req: RequestWithUserData, res: Response, next: NextFunction) => {
  try {
    const session = req.session as ISession;
    if (!session) {
      return next(new UserError('No active sessions', '401'));
    }
    session.lastActive = new Date();
    await session.save();
    return successHandler(new SuccessResponse('Heartbeat received', '200'), res);
  } catch (err) {
    next(new ServerError('Failed to process heartbeat'));
  }
};

export {
  registerUser,
  loginUser,
  generateOTP,
  processOTPLogin,
  generateResetOTP,
  resetPassword,
  refreshTokenHandler,
  logoutUser,
  getCurrentUser,
  genWSTicket,
  heartbeat,
};
