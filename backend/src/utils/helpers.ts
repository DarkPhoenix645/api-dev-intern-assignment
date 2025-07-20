import crypto from 'crypto';
import { CookieOptions, Response } from 'express';
import { Request } from 'express';
import geoip from 'geoip-lite';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';

import { JwtPayload } from '@custom-types/JwtPayload';

import Session from '@models/Session';
import { IUser } from '@models/User';

import logger from './logger';

const JWT_SECRET = process.env.JWT_SECRET || 'changeme';
const REFRESH_SECRET = process.env.REFRESH_SECRET || 'changeme';
const WS_TICKET_SECRET = process.env.WS_TICKET_SECRET || 'ws-ticket-secret';

// Session JWT is valid for one day
const JWT_EXPIRES_IN = (Number(process.env.JWT_EXPIRES_IN_DAYS) || 1) * 24 * 60 * 60 * 1000;

// Session Refresh JWT is valid for 14 days
const REFRESH_TOKEN_EXPIRES_IN = (Number(process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS) || 14) * 24 * 60 * 60 * 1000;

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GOOGLE_APP_PASSWORD,
  },
});

function createJwtToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET as string, { expiresIn: JWT_EXPIRES_IN });
}

function createRefreshToken(payload: JwtPayload): string {
  return jwt.sign(payload, REFRESH_SECRET as string, {
    expiresIn: REFRESH_TOKEN_EXPIRES_IN,
  });
}

enum JwtType {
  SESSION = 'SESSION',
  REFRESH = 'REFRESH',
  WS_TICKET = 'WS_TICKET',
}

function verifyToken(token: string, type: JwtType): JwtPayload {
  let secret: string;
  switch (type) {
    case JwtType.SESSION:
      secret = JWT_SECRET;
      break;
    case JwtType.REFRESH:
      secret = REFRESH_SECRET;
      break;
    case JwtType.WS_TICKET:
      secret = WS_TICKET_SECRET;
      break;
    default:
      throw new Error('Invalid JWT type');
  }
  return jwt.verify(token, secret) as JwtPayload;
}

async function genSendOTPEmail(user, length: number = 6) {
  try {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let otp = '';
    for (let i = 0; i < length; i++) {
      otp += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    const otpExpires = Date.now() + 10 * 60 * 1000; // 10 minutes

    user.otp = otp;
    user.otpExpires = otpExpires;
    await user.save();

    // Email template
    const mailOptions = {
      from: process.env.GMAIL_USER,
      to: user.email,
      subject: 'Your OTP Code',
      html: `
          <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto;">
            <h2>Verify your email address</h2>
            <p>You need to verify your email address to continue. Enter the following code to continue your action:</p>
            <h1 style="letter-spacing: 2px;">${otp}</h1>
            <p style="color: #888; font-size: 0.9em;">This code will expire in 10 minutes.</p>
          </div>
        `,
    };

    await transporter.sendMail(mailOptions);
  } catch (error) {
    logger.error.SERVER_ERR('Email could not be sent', { error });
    throw error;
  }
}

function setCookies(jwtToken: string, refreshToken: string, sessionId: string, res: Response) {
  const isProd = process.env.NODE_ENV === 'production';

  res.cookie('jwtToken', jwtToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: JWT_EXPIRES_IN,
  });

  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: REFRESH_TOKEN_EXPIRES_IN,
  });

  res.cookie('sessionId', sessionId, {
    httpOnly: false,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    // maxAge is omitted so this becomes a session cookie
  });
}

async function createUserSession(req: Request, user: IUser) {
  const sessionId = crypto.randomBytes(16).toString('hex');
  const country = getCountryFromRequest(req);

  await Session.create({
    sessionId,
    country,
    pages: [],
    lastActive: new Date(),
    startedAt: new Date(),
    metadata: { userId: user._id },
  });

  return sessionId;
}

function getCountryFromRequest(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  const ip = (typeof xff === 'string' ? xff.split(',')[0] : undefined) || req.socket?.remoteAddress || '';

  const geo = ip ? geoip.lookup(ip) : null;
  return geo && geo.country ? geo.country : 'IN'; // fallback to 'IN'
}

export {
  createJwtToken,
  createRefreshToken,
  verifyToken,
  genSendOTPEmail,
  setCookies,
  createUserSession,
  JWT_EXPIRES_IN,
  REFRESH_TOKEN_EXPIRES_IN,
  JwtType,
};
