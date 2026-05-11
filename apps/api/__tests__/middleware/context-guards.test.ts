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
import type {
  OrganizationCategory,
  OrganizationKind,
} from '../../src/models/organization.model';

type TestSessionUser = {
  id: string;
  email: string;
  isPlatformAdmin: boolean;
};

type TestActiveContext = {
  orgId: string;
  membershipId: string;
  kind: OrganizationKind;
  category: OrganizationCategory;
  roles: OrgRole[];
};

const ORGANIZATION_CATEGORY_BY_KIND: Record<
  OrganizationKind,
  OrganizationCategory
> = {
  personal_consumer: 'individual',
  consumer_org: 'company',
  provider_org: 'clinic',
  solo_provider: 'solo',
};

function buildSessionUser(
  overrides: Partial<TestSessionUser> = {}
): TestSessionUser {
  return {
    id: 'user_1',
    email: 'user@example.com',
    isPlatformAdmin: false,
    ...overrides,
  };
}

function buildActiveContext(
  kind: OrganizationKind,
  roles: OrgRole[],
  overrides: Partial<TestActiveContext> = {}
): TestActiveContext {
  return {
    orgId: 'org_1',
    membershipId: 'membership_1',
    kind,
    category: ORGANIZATION_CATEGORY_BY_KIND[kind],
    roles,
    ...overrides,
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
  it('allows a personal consumer member to act as a service recipient', async () => {
    const res = await request(
      buildApp(
        buildSessionUser(),
        buildActiveContext('personal_consumer', ['Member'])
      )
    ).get('/service-recipient');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('allows a consumer org admin with Member role to act as a service recipient', async () => {
    const res = await request(
      buildApp(
        buildSessionUser(),
        buildActiveContext('consumer_org', ['OrgAdmin', 'Member'])
      )
    ).get('/service-recipient');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('allows a consumer org admin with Member role to access consumer admin surfaces', async () => {
    const res = await request(
      buildApp(
        buildSessionUser(),
        buildActiveContext('consumer_org', ['OrgAdmin', 'Member'])
      )
    ).get('/consumer-admin');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('rejects a consumer org admin without Member role from service-recipient actions', async () => {
    const res = await request(
      buildApp(buildSessionUser(), buildActiveContext('consumer_org', ['OrgAdmin']))
    ).get('/service-recipient');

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
    const res = await request(
      buildApp(
        buildSessionUser(),
        buildActiveContext('personal_consumer', ['Member'])
      )
    ).get('/consumer-admin');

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
    const res = await request(
      buildApp(buildSessionUser(), buildActiveContext('provider_org', ['OrgAdmin']))
    ).get('/provider-admin');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('allows a provider org admin who is also a therapist to access provider admin surfaces', async () => {
    const res = await request(
      buildApp(
        buildSessionUser(),
        buildActiveContext('provider_org', ['OrgAdmin', 'Therapist'])
      )
    ).get('/provider-admin');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('allows a provider org admin who is also a therapist to access therapist surfaces', async () => {
    const res = await request(
      buildApp(
        buildSessionUser(),
        buildActiveContext('provider_org', ['OrgAdmin', 'Therapist'])
      )
    ).get('/provider-therapist');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('allows a solo provider therapist to access therapist surfaces', async () => {
    const res = await request(
      buildApp(
        buildSessionUser(),
        buildActiveContext('solo_provider', ['OrgAdmin', 'Therapist'])
      )
    ).get('/provider-therapist');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('rejects a solo provider from provider org admin surfaces', async () => {
    const res = await request(
      buildApp(
        buildSessionUser(),
        buildActiveContext('solo_provider', ['OrgAdmin', 'Therapist'])
      )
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
      const res = await request(
        buildApp(buildSessionUser(), buildActiveContext(kind, ['OrgAdmin']))
      ).get('/managed-org-admin');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    }
  });

  it('rejects personal consumer contexts from managed organization admin surfaces', async () => {
    const res = await request(
      buildApp(
        buildSessionUser(),
        buildActiveContext('personal_consumer', ['Member'])
      )
    ).get('/managed-org-admin');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('MANAGED_ORG_ADMIN_CONTEXT_REQUIRED');
  });

  it('allows invite management for consumer org and provider org admins', async () => {
    for (const kind of ['consumer_org', 'provider_org'] as const) {
      const res = await request(
        buildApp(buildSessionUser(), buildActiveContext(kind, ['OrgAdmin']))
      ).get('/invite-admin');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    }
  });

  it('rejects solo provider contexts from invite management', async () => {
    const res = await request(
      buildApp(
        buildSessionUser(),
        buildActiveContext('solo_provider', ['OrgAdmin', 'Therapist'])
      )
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
    const res = await request(
      buildApp(buildSessionUser(), buildActiveContext('provider_org', ['Member']))
    ).get('/service-recipient');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('SERVICE_RECIPIENT_CONTEXT_REQUIRED');
    expect(res.body.error.details).toEqual({
      requiredKinds: ['personal_consumer', 'consumer_org'],
      requiredRoles: ['Member'],
      activeKind: 'provider_org',
      activeRoles: ['Member'],
    });
  });

  it('rejects users with an incomplete active context', async () => {
    const res = await request(buildApp(buildSessionUser(), null)).get(
      '/service-recipient'
    );

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORG_CONTEXT_REQUIRED');
  });
});