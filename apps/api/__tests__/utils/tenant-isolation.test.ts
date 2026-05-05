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
          orgId: 'org_1',
          roles: ['Member'],
          role: 'Member',
          membershipId: 'membership_1',
        },
      },
    } as unknown as Request;

    expect(getActiveOrgContext(req)).toEqual({
      userId: 'user_1',
      email: 'member@example.com',
      isPlatformAdmin: false,
      orgId: 'org_1',
      roles: ['Member'],
      role: 'Member',
      membershipId: 'membership_1',
    });
  });

  it('extracts a multi-role active org context from the authenticated session', () => {
    const req = {
      session: {
        user: {
          id: 'user_1',
          email: 'admin-member@example.com',
          isPlatformAdmin: false,
          orgId: 'org_1',
          roles: ['OrgAdmin', 'Member'],
          role: 'OrgAdmin',
          membershipId: 'membership_1',
        },
      },
    } as unknown as Request;

    expect(getActiveOrgContext(req)).toEqual({
      userId: 'user_1',
      email: 'admin-member@example.com',
      isPlatformAdmin: false,
      orgId: 'org_1',
      roles: ['OrgAdmin', 'Member'],
      role: 'OrgAdmin',
      membershipId: 'membership_1',
    });
  });

  it('throws before data access when active org context is missing', () => {
    const req = {
      session: {
        user: {
          id: 'user_1',
          email: 'member@example.com',
          isPlatformAdmin: false,
          orgId: null,
          roles: [],
          role: null,
          membershipId: null,
        },
      },
    } as unknown as Request;

    expect(() => getActiveOrgContext(req)).toThrow('ACTIVE_ORG_CONTEXT_REQUIRED');
  });

  it('throws before data access when roles are missing from the active org context', () => {
    const req = {
      session: {
        user: {
          id: 'user_1',
          email: 'member@example.com',
          isPlatformAdmin: false,
          orgId: 'org_1',
          roles: [],
          role: null,
          membershipId: 'membership_1',
        },
      },
    } as unknown as Request;

    expect(() => getActiveOrgContext(req)).toThrow('ACTIVE_ORG_CONTEXT_REQUIRED');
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