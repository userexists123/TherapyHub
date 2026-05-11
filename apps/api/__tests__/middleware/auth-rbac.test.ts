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
};

type TestActiveContext = {
  orgId: string;
  membershipId: string;
  kind: 'consumer_org';
  category: 'company';
  roles: OrgRole[];
};

function buildActiveContext(roles: OrgRole[]): TestActiveContext {
  return {
    orgId: 'org_1',
    membershipId: 'membership_1',
    kind: 'consumer_org',
    category: 'company',
    roles,
  };
}

function buildApp(
  sessionUser?: TestSessionUser,
  activeContext?: TestActiveContext | null
) {
  const app = express();

  app.use(((req, _res, next) => {
    req.session = {
      user: sessionUser,
      activeContext: activeContext ?? null,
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
};

const member: TestSessionUser = {
  id: 'user_2',
  email: 'member@example.com',
  isPlatformAdmin: false,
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
    const res = await request(buildApp(orgAdmin, null)).get('/org-only');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORG_CONTEXT_REQUIRED');
  });

  it('allows the required org role through protected route handlers', async () => {
    const res = await request(
      buildApp(orgAdmin, buildActiveContext(['OrgAdmin']))
    ).get('/admin-only');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('rejects authenticated users with the wrong org role using the standard 403 shape', async () => {
    const res = await request(
      buildApp(member, buildActiveContext(['Member']))
    ).get('/admin-only');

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
      buildApp(orgAdmin, buildActiveContext(['OrgAdmin', 'Member']))
    ).get('/admin-only');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('lets platform admins bypass org-role checks without an active org context', async () => {
    const res = await request(
      buildApp(
        {
          id: 'platform_admin_1',
          email: 'platform@example.com',
          isPlatformAdmin: true,
        },
        null
      )
    ).get('/admin-only');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});