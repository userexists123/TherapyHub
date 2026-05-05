import express, { type RequestHandler } from 'express';
import request from 'supertest';
import { requireAuth } from '../../src/middleware/requireAuth';
import { requireAnyRole } from '../../src/middleware/rbac';
import { requireOrg } from '../../src/middleware/requireOrg';
import type { OrgRole } from '../../src/auth/roles';

type TestSessionUser = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
  orgId: string | null;
  roles: OrgRole[];
  role: OrgRole | null;
  membershipId: string | null;
};

function buildApp(sessionUser?: TestSessionUser) {
  const app = express();

  app.use(((req, _res, next) => {
    req.session = {
      user: sessionUser,
    } as unknown as typeof req.session;

    next();
  }) as RequestHandler);

  app.get('/auth-only', requireAuth, (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/org-only', requireOrg, (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/admin-only', requireAnyRole('OrgAdmin'), (_req, res) => {
    res.json({ ok: true });
  });

  return app;
}

const orgAdmin: TestSessionUser = {
  id: 'user_1',
  email: 'admin@example.com',
  isPlatformAdmin: false,
  orgId: 'org_1',
  roles: ['OrgAdmin'],
  role: 'OrgAdmin',
  membershipId: 'membership_1',
};

const member: TestSessionUser = {
  ...orgAdmin,
  roles: ['Member'],
  role: 'Member',
};

describe('auth and RBAC middleware', () => {
  it('returns the standard 401 shape when no authenticated session exists', async () => {
    const res = await request(buildApp()).get('/auth-only');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      ok: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication required.',
      },
    });
  });

  it('requires a complete active organization context on org-scoped routes', async () => {
    const res = await request(
      buildApp({
        ...orgAdmin,
        orgId: null,
        roles: [],
        role: null,
        membershipId: null,
      })
    ).get('/org-only');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORG_CONTEXT_REQUIRED');
  });

  it('allows the required org role through protected route handlers', async () => {
    const res = await request(buildApp(orgAdmin)).get('/admin-only');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('rejects authenticated users with the wrong org role using the standard 403 shape', async () => {
    const res = await request(buildApp(member)).get('/admin-only');

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      ok: false,
      error: {
        code: 'FORBIDDEN',
        message: 'You do not have permission to access this resource.',
        details: {
          requiredRoles: ['OrgAdmin'],
        },
      },
    });
  });

  it('allows a multi-role user through when any required role is present', async () => {
    const res = await request(
      buildApp({
        ...orgAdmin,
        roles: ['OrgAdmin', 'Member'],
        role: 'OrgAdmin',
      })
    ).get('/admin-only');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('lets platform admins bypass org-role checks without an active org context', async () => {
    const res = await request(
      buildApp({
        id: 'platform_admin_1',
        email: 'platform@example.com',
        isPlatformAdmin: true,
        orgId: null,
        roles: [],
        role: null,
        membershipId: null,
      })
    ).get('/admin-only');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});