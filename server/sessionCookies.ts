import type { Request, Response } from 'express';

const options = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production' && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(process.env.APP_URL ?? ''),
  sameSite: 'strict' as const,
  path: '/api/session',
};

export function saveSessionCookie(res: Response, name: string, token: string) {
  res.cookie('ap_' + name, token, options);
}

export function readSessionCookie(req: Request, name: string) {
  if (req.get('x-aura-session') !== 'restore') return undefined;
  const prefix = 'ap_' + name + '=';
  return req.headers.cookie?.split(';').map(value => value.trim())
    .find(value => value.startsWith(prefix))?.slice(prefix.length);
}
