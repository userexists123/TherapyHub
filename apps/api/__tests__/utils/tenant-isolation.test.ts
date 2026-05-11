import type { Request } from 'express';
import { getActiveOrgContext } from '../../src/utils/orgContext';
import { scopedToOrg } from '../../src/utils/orgScope';

describe('tenant isolation helpers', () => {
  it('extracts the active org context from the authenticated session', () => {
    const req = {
      session: {
        user: {
          id: 'user_1',
          email: 'member@example.com',
          isPlatformAdmin: false,
        },
        activeContext: {
          orgId: 'org_1',
          membershipId: 'membership_1',
          kind: 'consumer_org',
          category: 'company',
          roles: ['Member'],
        },
      },
    } as unknown as Request;

    expect(getActiveOrgContext(req)).toEqual({
      userId: 'user_1',
      email: 'member@example.com',
      isPlatformAdmin: false,
      orgId: 'org_1',
      membershipId: 'membership_1',
      kind: 'consumer_org',
      category: 'company',
      roles: ['Member'],
      role: 'Member',
    });
  });

  it('extracts a multi-role active org context from the authenticated session', () => {
    const req = {
      session: {
        user: {
          id: 'user_1',
          email: 'admin-member@example.com',
          isPlatformAdmin: false,
        },
        activeContext: {
          orgId: 'org_1',
          membershipId: 'membership_1',
          kind: 'consumer_org',
          category: 'company',
          roles: ['OrgAdmin', 'Member'],
        },
      },
    } as unknown as Request;

    expect(getActiveOrgContext(req)).toEqual({
      userId: 'user_1',
      email: 'admin-member@example.com',
      isPlatformAdmin: false,
      orgId: 'org_1',
      membershipId: 'membership_1',
      kind: 'consumer_org',
      category: 'company',
      roles: ['OrgAdmin', 'Member'],
      role: 'OrgAdmin',
    });
  });

  it('throws before data access when active org context is missing', () => {
    const req = {
      session: {
        user: {
          id: 'user_1',
          email: 'member@example.com',
          isPlatformAdmin: false,
        },
        activeContext: null,
      },
    } as unknown as Request;

    expect(() => getActiveOrgContext(req)).toThrow(
      'ACTIVE_ORG_CONTEXT_REQUIRED'
    );
  });

  it('throws before data access when roles are missing from the active org context', () => {
    const req = {
      session: {
        user: {
          id: 'user_1',
          email: 'member@example.com',
          isPlatformAdmin: false,
        },
        activeContext: {
          orgId: 'org_1',
          membershipId: 'membership_1',
          kind: 'consumer_org',
          category: 'company',
          roles: [],
        },
      },
    } as unknown as Request;

    expect(() => getActiveOrgContext(req)).toThrow(
      'ACTIVE_ORG_CONTEXT_REQUIRED'
    );
  });

  it('always applies the org filter to scoped query builders', () => {
    const where = jest.fn().mockReturnValue('query-builder');
    const executor = jest.fn().mockReturnValue({ where });

    const query = scopedToOrg(executor as never, 'Appointment', 'org_1');

    expect(executor).toHaveBeenCalledWith('Appointment');
    expect(where).toHaveBeenCalledWith('orgId', 'org_1');
    expect(query).toBe('query-builder');
  });

  it('supports explicit tenant columns for tables scoped by primary id', () => {
    const where = jest.fn().mockReturnValue('query-builder');
    const executor = jest.fn().mockReturnValue({ where });

    scopedToOrg(executor as never, 'Organization', 'org_1', 'id');

    expect(where).toHaveBeenCalledWith('id', 'org_1');
  });
});