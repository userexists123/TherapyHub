import express from 'express';
import request from 'supertest';
import { requireEmailVerified } from '../../src/middleware/requireEmailVerified';

function buildApp(emailVerifiedAt: string | null | undefined) {
  const app = express();

  app.use((req, _res, next) => {
    req.session = {
      user:
        emailVerifiedAt === undefined
          ? undefined
          : {
              id: 'user_1',
              email: 'member@example.com',
              isPlatformAdmin: false,
              emailVerifiedAt,
            },
    } as unknown as typeof req.session;

    next();
  });

  app.post('/sensitive', requireEmailVerified, (_req, res) => {
    res.json({ ok: true });
  });

  return app;
}

describe('requireEmailVerified', () => {
  it('rejects unauthenticated requests', async () => {
    const res = await request(buildApp(undefined)).post('/sensitive');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('blocks unverified users from sensitive actions', async () => {
    const res = await request(buildApp(null)).post('/sensitive');

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      ok: false,
      error: {
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Please verify your email before continuing.',
      },
    });
  });

  it('allows verified users to continue', async () => {
    const res = await request(buildApp('2026-05-21T10:00:00.000Z')).post(
      '/sensitive'
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});