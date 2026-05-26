import express, { type RequestHandler } from 'express';
import request from 'supertest';
import {
  getContexts,
  me,
  switchContext,
} from '../../src/controllers/auth.controller';
import { requireAuth } from '../../src/middleware/requireAuth';
import {
  listContextsForUser,
  resolveActiveContextForUser,
  resolveCurrentOrDefaultActiveContextForUser,
} from '../../src/models/membership.model';
import { findUserById } from '../../src/models/user.model';

jest.mock('../../src/models/membership.model', () => ({
  listContextsForUser: jest.fn(),
  resolveActiveContextForUser: jest.fn(),
  resolveCurrentOrDefaultActiveContextForUser: jest.fn(),
}));

jest.mock('../../src/models/user.model', () => ({
  findUserById: jest.fn(),
}));

const mockedListContextsForUser = jest.mocked(listContextsForUser);
const mockedResolveActiveContextForUser = jest.mocked(resolveActiveContextForUser);
const mockedResolveCurrentOrDefaultActiveContextForUser = jest.mocked(
  resolveCurrentOrDefaultActiveContextForUser
);
const mockedFindUserById = jest.mocked(findUserById);

const sessionUser = {
  id: 'user_1',
  email: 'user@example.com',
  isPlatformAdmin: false,
  emailVerifiedAt: null,
};

const consumerContext = {
  orgId: 'consumer_org_1',
  membershipId: 'membership_consumer_1',
  kind: 'consumer_org' as const,
  category: 'company' as const,
  roles: ['OrgAdmin', 'Member'] as const,
};

const providerContext = {
  orgId: 'provider_org_1',
  membershipId: 'membership_provider_1',
  kind: 'provider_org' as const,
  category: 'clinic' as const,
  roles: ['OrgAdmin'] as const,
};

function buildApp(options: {
  user?: typeof sessionUser | null;
  activeContext?: typeof consumerContext | typeof providerContext | null;
} = {}) {
  const app = express();

  app.use(express.json());

  app.use(((req, _res, next) => {
    req.session = {
      user: options.user === undefined ? sessionUser : options.user,
      activeContext:
        options.activeContext === undefined ? consumerContext : options.activeContext,
    } as unknown as typeof req.session;

    next();
  }) as RequestHandler);

  app.get('/auth/me', me);
  app.get('/auth/contexts', requireAuth, getContexts);
  app.post('/auth/switch-context', requireAuth, switchContext);

  return app;
}

describe('auth context endpoints', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockedFindUserById.mockResolvedValue({
      id: 'user_1',
      email: 'user@example.com',
      passwordHash: 'hashed-password',
      fullName: 'Test User',
      isPlatformAdmin: false,
      emailVerifiedAt: null,
      createdAt: new Date('2026-05-01T00:00:00.000Z'),
      updatedAt: new Date('2026-05-01T00:00:00.000Z'),
    });
  });

  it('returns all user contexts and marks the active context', async () => {
    mockedListContextsForUser.mockResolvedValue([
      {
        ...consumerContext,
        roles: ['OrgAdmin', 'Member'],
        orgName: 'Acme Company',
        orgSlug: 'acme-company',
        isInternal: false,
        membershipCreatedAt: new Date('2026-05-01T00:00:00.000Z'),
      },
      {
        ...providerContext,
        roles: ['OrgAdmin'],
        orgName: 'Care Clinic',
        orgSlug: 'care-clinic',
        isInternal: false,
        membershipCreatedAt: new Date('2026-05-02T00:00:00.000Z'),
      },
    ]);

    const res = await request(buildApp()).get('/auth/contexts');

    expect(res.status).toBe(200);
    expect(mockedListContextsForUser).toHaveBeenCalledWith('user_1');
    expect(res.body).toEqual({
      ok: true,
      contexts: [
        expect.objectContaining({
          orgId: 'consumer_org_1',
          membershipId: 'membership_consumer_1',
          kind: 'consumer_org',
          category: 'company',
          roles: ['OrgAdmin', 'Member'],
          orgName: 'Acme Company',
          orgSlug: 'acme-company',
          isInternal: false,
          isActive: true,
        }),
        expect.objectContaining({
          orgId: 'provider_org_1',
          membershipId: 'membership_provider_1',
          kind: 'provider_org',
          category: 'clinic',
          roles: ['OrgAdmin'],
          orgName: 'Care Clinic',
          orgSlug: 'care-clinic',
          isInternal: false,
          isActive: false,
        }),
      ],
    });
  });

  it('requires authentication before listing contexts', async () => {
    const res = await request(
      buildApp({
        user: null,
        activeContext: null,
      })
    ).get('/auth/contexts');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(mockedListContextsForUser).not.toHaveBeenCalled();
  });

  it('switches active context when the membership belongs to the current user', async () => {
    mockedResolveActiveContextForUser.mockResolvedValue({
      ...providerContext,
      roles: ['OrgAdmin'],
    });

    const res = await request(buildApp())
      .post('/auth/switch-context')
      .send({ membershipId: 'membership_provider_1' });

    expect(res.status).toBe(200);
    expect(mockedResolveActiveContextForUser).toHaveBeenCalledWith(
      'user_1',
      'membership_provider_1'
    );
    expect(res.body.activeContext).toEqual({
      orgId: 'provider_org_1',
      membershipId: 'membership_provider_1',
      kind: 'provider_org',
      category: 'clinic',
      roles: ['OrgAdmin'],
    });
    expect(res.body.orgContext).toEqual({
      orgId: 'provider_org_1',
      membershipId: 'membership_provider_1',
      kind: 'provider_org',
      category: 'clinic',
      roles: ['OrgAdmin'],
      role: 'OrgAdmin',
    });
  });

  it('accepts contextId as a temporary alias for membershipId', async () => {
    mockedResolveActiveContextForUser.mockResolvedValue({
      ...providerContext,
      roles: ['OrgAdmin'],
    });

    const res = await request(buildApp())
      .post('/auth/switch-context')
      .send({ contextId: 'membership_provider_1' });

    expect(res.status).toBe(200);
    expect(mockedResolveActiveContextForUser).toHaveBeenCalledWith(
      'user_1',
      'membership_provider_1'
    );
  });

  it('rejects switch attempts to contexts the user cannot access', async () => {
    mockedResolveActiveContextForUser.mockResolvedValue(null);

    const res = await request(buildApp())
      .post('/auth/switch-context')
      .send({ membershipId: 'membership_not_owned_by_user' });

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      ok: false,
      error: {
        code: 'CONTEXT_ACCESS_DENIED',
        message: 'You do not have access to that context.',
      },
    });
  });

  it('validates that membershipId is present when switching context', async () => {
    const res = await request(buildApp())
      .post('/auth/switch-context')
      .send({ membershipId: '' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MEMBERSHIP_ID_REQUIRED');
    expect(mockedResolveActiveContextForUser).not.toHaveBeenCalled();
  });

  it('preserves a valid selected active context during /auth/me', async () => {
    mockedResolveCurrentOrDefaultActiveContextForUser.mockResolvedValue({
      ...providerContext,
      roles: ['OrgAdmin'],
    });

    const res = await request(
      buildApp({
        activeContext: providerContext,
      })
    ).get('/auth/me');

    expect(res.status).toBe(200);
    expect(mockedFindUserById).toHaveBeenCalledWith('user_1');
    expect(mockedResolveCurrentOrDefaultActiveContextForUser).toHaveBeenCalledWith(
      'user_1',
      providerContext
    );
    expect(res.body.user).toEqual({
      id: 'user_1',
      email: 'user@example.com',
      isPlatformAdmin: false,
      emailVerifiedAt: null,
    });
    expect(res.body.activeContext).toEqual({
      orgId: 'provider_org_1',
      membershipId: 'membership_provider_1',
      kind: 'provider_org',
      category: 'clinic',
      roles: ['OrgAdmin'],
    });
  });

  it('returns 401 from /auth/me when the session user no longer exists', async () => {
    mockedFindUserById.mockResolvedValueOnce(null);

    const res = await request(buildApp()).get('/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});