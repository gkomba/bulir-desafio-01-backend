import type { Request } from 'express';
import {
  ACCESS_COOKIE_NAME,
  CLIENT_TYPE_HEADER,
  MOBILE_CLIENT,
} from './auth.constants.js';

/** Cliente que pediu os tokens no corpo (app móvel) em vez de cookies. */
export function isMobileClient(request: Pick<Request, 'headers'>): boolean {
  return request.headers[CLIENT_TYPE_HEADER] === MOBILE_CLIENT;
}

/**
 * O access token vem do cookie http-only (web) ou de `Authorization: Bearer`
 * (app móvel). O cookie tem prioridade.
 */
export function accessTokenFrom(
  request: Pick<Request, 'headers' | 'cookies'>,
): string | undefined {
  const cookie: unknown = request.cookies?.[ACCESS_COOKIE_NAME];
  if (typeof cookie === 'string' && cookie !== '') return cookie;

  const [scheme, token, ...rest] = (request.headers.authorization ?? '').split(
    ' ',
  );
  if (scheme?.toLowerCase() !== 'bearer' || rest.length > 0) return undefined;
  return token === '' ? undefined : token;
}
