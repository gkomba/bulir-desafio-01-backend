import type { Response } from 'express';
import {
  ACCESS_COOKIE_NAME,
  ACCESS_TOKEN_TTL_MS,
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
  REFRESH_TOKEN_TTL_MS,
} from './auth.constants.js';

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

const base = (secure: boolean) =>
  ({ httpOnly: true, sameSite: 'strict', secure }) as const;

export function setAuthCookies(
  res: Response,
  tokens: SessionTokens,
  secure: boolean,
): void {
  res.cookie(ACCESS_COOKIE_NAME, tokens.accessToken, {
    ...base(secure),
    path: '/',
    maxAge: ACCESS_TOKEN_TTL_MS,
  });
  res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
    ...base(secure),
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
}

export function clearAuthCookies(res: Response, secure: boolean): void {
  res.clearCookie(ACCESS_COOKIE_NAME, { ...base(secure), path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, {
    ...base(secure),
    path: REFRESH_COOKIE_PATH,
  });
}
