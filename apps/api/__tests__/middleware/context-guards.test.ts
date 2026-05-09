import express, { type RequestHandler } from 'express';
import request from 'supertest';
import type { OrgRole } from '../../src/auth/roles';
import {
  requireConsumerAdmin,
  requireInviteManagingAdmin,
  requireManagedOrganizationAdmin,
  requireProviderAdmin,
  requireProviderTherapist,
  requireServiceRecipient,
} from '../../src/middleware/contextGuards';
import { requireAuth } from '../../src/middleware/requireAuth';
import { requireOrg } from '../../src/middleware/requireOrg';
import {
  getOrganizationById,
  type Organization,
  type OrganizationKind,
  type OrganizationType,
  type OrganizationCategory,
} from '../../src/models/organization.model';

jest.mock('../../src/models/organization.model', () => ({
  getOrganizationById: jest.fn(),
}));

const getOrganizationByIdMock = getOrganizationById as jest.MockedFunction<
  typeof getOrganizationById
>;

type TestSessionUser = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
  orgId: string | null;
  roles: OrgRole[];
  role: OrgRole | null;
  membershipId: string | null;
};

type OrganizationContextDefaults = {
  type: OrganizationType;
  category: OrganizationCategory;
  name: string;
};

const ORGANIZATION_CONTEXT_DEFAULTS: Record<OrganizationKind, OrganizationContextDefaults> = {
  personal_consumer: {
    type: 'solo',
    category: 'individual',
    name: 'Personal Consumer Context',
  },
  consumer_org: {
    type: 'company',
    category: 'company',
    name: 'Consumer Organization',
  },
  provider_org: {
    type: 'clinic',
    category: 'clinic',
    name: 'Provider Organization',
  },
  solo_provider: {
    type: 'solo',
    category: 'solo',
    name: 'Solo Provider Context',
  },
};

function buildOrganization(kind: OrganizationKind): Organization {
  const defaults = ORGANIZATION_CONTEXT_DEFAULTS[kind];

  return {
    id: 'org_1',
    name: defaults.name,
    slug: defaults.name.toLowerCase().split(' ').join('-'),
    type: defaults.type,
    kind,
    category: defaults.category,
    isInternal: false,
    createdAt: new Date('2026-05-09T00:00:00.000Z'),
    updatedAt: new Date('2026-05-09T00:00:00.000Z'),
  };
}

function buildSessionUser(
  roles: OrgRole[],
  overrides: Partial<TestSessionUser> = {}
): TestSessionUser {
  return {
    id: 'user_1',
    email: 'user@example.com',
    isPlatformAdmin: false,
    orgId: 'org_1',
    roles,
    role: roles[0] ?? null,
    membershipId: 'membership_1',
    ...overrides,
  };
}

function buildApp(sessionUser?: TestSessionUser) {
  const app = express();

  app.use(((req, _res, next) => {
    req.session = {
      user: sessionUser,
    } as unknown as typeof req.session;

    next();
  }) as RequestHandler);

  app.get(
    '/service-recipient',
    requireAuth,
    requireOrg,
    requireServiceRecipient,
    (_req, res) => {
      res.json({ ok: true });
    }
  );

  app.get(
    '/consumer-admin',
    requireAuth,
    requireOrg,
    requireConsumerAdmin,
    (_req, res) => {
      res.json({ ok: true });
    }
  );

  app.get(
    '/provider-admin',
    requireAuth,
    requireOrg,
    requireProviderAdmin,
    (_req, res) => {
      res.json({ ok: true });
    }
  );

  app.get(
    '/provider-therapist',
    requireAuth,
    requireOrg,
    requireProviderTherapist,
    (_req, res) => {
      res.json({ ok: true });
    }
  );

  app.get(
    '/managed-org-admin',
    requireAuth,
    requireOrg,
    requireManagedOrganizationAdmin,
    (_req, res) => {
      res.json({ ok: true });
    }
  );

  app.get(
    '/invite-admin',
    requireAuth,
    requireOrg,
    requireInviteManagingAdmin,
    (_req, res) => {
      res.json({ ok: true });
    }
  );

  return app;
}

describe('context-specific authorization guards', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('allows a personal consumer member to act as a service recipient', async () => {
    getOrganizationByIdMock.mockResolvedValue(buildOrganization('personal_consumer'));

    const res = await request(buildApp(buildSessionUser(['Member']))).get(
      '/service-recipient'
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(getOrganizationByIdMock).toHaveBeenCalledWith('org_1');
  });

  it('allows a consumer org admin with Member role to act as a service recipient', async () => {
    getOrganizationByIdMock.mockResolvedValue(buildOrganization('consumer_org'));

    const res = await request(
      buildApp(buildSessionUser(['OrgAdmin', 'Member']))
    ).get('/service-recipient');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('allows a consumer org admin with Member role to access consumer admin surfaces', async () => {
    getOrganizationByIdMock.mockResolvedValue(buildOrganization('consumer_org'));

    const res = await request(
      buildApp(buildSessionUser(['OrgAdmin', 'Member']))
    ).get('/consumer-admin');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('rejects a consumer org admin without Member role from service-recipient actions', async () => {
    getOrganizationByIdMock.mockResolvedValue(buildOrganization('consumer_org'));

    const res = await request(buildApp(buildSessionUser(['OrgAdmin']))).get(
      '/service-recipient'
    );

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      ok: false,
      error: {
        code: 'SERVICE_RECIPIENT_CONTEXT_REQUIRED',
        message: 'A service recipient context is required for this action.',
        details: {
          requiredKinds: ['personal_consumer', 'consumer_org'],
          requiredRoles: ['Member'],
          activeKind: 'consumer_org',
          activeRoles: ['OrgAdmin'],
        },
      },
    });
  });

  it('rejects a personal consumer member from consumer admin surfaces', async () => {
    getOrganizationByIdMock.mockResolvedValue(buildOrganization('personal_consumer'));

    const res = await request(buildApp(buildSessionUser(['Member']))).get(
      '/consumer-admin'
    );

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CONSUMER_ADMIN_CONTEXT_REQUIRED');
    expect(res.body.error.details).toEqual({
      requiredKinds: ['consumer_org'],
      requiredRoles: ['OrgAdmin'],
      activeKind: 'personal_consumer',
      activeRoles: ['Member'],
    });
  });

  it('allows a provider org admin to access provider admin surfaces', async () => {
    getOrganizationByIdMock.mockResolvedValue(buildOrganization('provider_org'));

    const res = await request(buildApp(buildSessionUser(['OrgAdmin']))).get(
      '/provider-admin'
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('allows a provider org admin who is also a therapist to access provider admin surfaces', async () => {
    getOrganizationByIdMock.mockResolvedValue(buildOrganization('provider_org'));

    const res = await request(
      buildApp(buildSessionUser(['OrgAdmin', 'Therapist']))
    ).get('/provider-admin');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('allows a provider org admin who is also a therapist to access therapist surfaces', async () => {
    getOrganizationByIdMock.mockResolvedValue(buildOrganization('provider_org'));

    const res = await request(
      buildApp(buildSessionUser(['OrgAdmin', 'Therapist']))
    ).get('/provider-therapist');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('allows a solo provider therapist to access therapist surfaces', async () => {
    getOrganizationByIdMock.mockResolvedValue(buildOrganization('solo_provider'));

    const res = await request(
      buildApp(buildSessionUser(['OrgAdmin', 'Therapist']))
    ).get('/provider-therapist');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('rejects a solo provider from provider org admin surfaces', async () => {
    getOrganizationByIdMock.mockResolvedValue(buildOrganization('solo_provider'));

    const res = await request(
      buildApp(buildSessionUser(['OrgAdmin', 'Therapist']))
    ).get('/provider-admin');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PROVIDER_ADMIN_CONTEXT_REQUIRED');
    expect(res.body.error.details).toEqual({
      requiredKinds: ['provider_org'],
      requiredRoles: ['OrgAdmin'],
      activeKind: 'solo_provider',
      activeRoles: ['OrgAdmin', 'Therapist'],
    });
  });

  it('allows managed organization settings for consumer org, provider org, and solo provider admins', async () => {
    for (const kind of ['consumer_org', 'provider_org', 'solo_provider'] as const) {
      getOrganizationByIdMock.mockResolvedValue(buildOrganization(kind));

      const res = await request(buildApp(buildSessionUser(['OrgAdmin']))).get(
        '/managed-org-admin'
      );

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    }

    expect(getOrganizationByIdMock).toHaveBeenCalledTimes(3);
  });

  it('rejects personal consumer contexts from managed organization admin surfaces', async () => {
    getOrganizationByIdMock.mockResolvedValue(buildOrganization('personal_consumer'));

    const res = await request(buildApp(buildSessionUser(['Member']))).get(
      '/managed-org-admin'
    );

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('MANAGED_ORG_ADMIN_CONTEXT_REQUIRED');
  });

  it('allows invite management for consumer org and provider org admins', async () => {
    for (const kind of ['consumer_org', 'provider_org'] as const) {
      getOrganizationByIdMock.mockResolvedValue(buildOrganization(kind));

      const res = await request(buildApp(buildSessionUser(['OrgAdmin']))).get(
        '/invite-admin'
      );

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    }

    expect(getOrganizationByIdMock).toHaveBeenCalledTimes(2);
  });

  it('rejects solo provider contexts from invite management', async () => {
    getOrganizationByIdMock.mockResolvedValue(buildOrganization('solo_provider'));

    const res = await request(
      buildApp(buildSessionUser(['OrgAdmin', 'Therapist']))
    ).get('/invite-admin');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('INVITE_ADMIN_CONTEXT_REQUIRED');
    expect(res.body.error.details).toEqual({
      requiredKinds: ['consumer_org', 'provider_org'],
      requiredRoles: ['OrgAdmin'],
      activeKind: 'solo_provider',
      activeRoles: ['OrgAdmin', 'Therapist'],
    });
  });

  it('rejects provider contexts from service-recipient actions even when the user has Member role', async () => {
    getOrganizationByIdMock.mockResolvedValue(buildOrganization('provider_org'));

    const res = await request(buildApp(buildSessionUser(['Member']))).get(
      '/service-recipient'
    );

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('SERVICE_RECIPIENT_CONTEXT_REQUIRED');
    expect(res.body.error.details).toEqual({
      requiredKinds: ['personal_consumer', 'consumer_org'],
      requiredRoles: ['Member'],
      activeKind: 'provider_org',
      activeRoles: ['Member'],
    });
  });

  it('rejects users with an incomplete active context before querying organization kind', async () => {
    const res = await request(
      buildApp(
        buildSessionUser([], {
          orgId: null,
          role: null,
          membershipId: null,
        })
      )
    ).get('/service-recipient');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORG_CONTEXT_REQUIRED');
    expect(getOrganizationByIdMock).not.toHaveBeenCalled();
  });

  it('rejects active contexts whose organization no longer exists', async () => {
    getOrganizationByIdMock.mockResolvedValue(null);

    const res = await request(buildApp(buildSessionUser(['Member']))).get(
      '/service-recipient'
    );

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORG_CONTEXT_REQUIRED');
  });
});