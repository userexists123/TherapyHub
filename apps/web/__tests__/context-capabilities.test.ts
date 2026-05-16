import {
  canAccessProtectedPath,
  getContextCapabilities,
  getPrimaryDashboardMode,
} from '@/lib/context-capabilities';
import type { ActiveContext } from '@/types/auth';

function context(overrides: Partial<ActiveContext>): ActiveContext {
  return {
    orgId: 'org_1',
    membershipId: 'membership_1',
    kind: 'consumer_org',
    category: 'company',
    roles: ['Member'],
    ...overrides,
  };
}

describe('context capabilities', () => {
  it('allows personal consumers to search providers but hides org-only benefits/admin navigation', () => {
    const capabilities = getContextCapabilities(
      context({
        kind: 'personal_consumer',
        category: 'individual',
        roles: ['Member'],
      })
    );

    expect(capabilities.memberDashboard).toBe(true);
    expect(capabilities.findTherapists).toBe(true);
    expect(capabilities.viewBenefits).toBe(false);
    expect(capabilities.manageInvites).toBe(false);
  });

  it('allows consumer admins with Member role to receive services and manage consumer-org benefits', () => {
    const activeContext = context({
      kind: 'consumer_org',
      category: 'company',
      roles: ['OrgAdmin', 'Member'],
    });

    const capabilities = getContextCapabilities(activeContext);

    expect(capabilities.memberDashboard).toBe(true);
    expect(capabilities.findTherapists).toBe(true);
    expect(capabilities.viewBenefits).toBe(true);
    expect(capabilities.manageBenefits).toBe(true);
    expect(capabilities.manageInvites).toBe(true);
    expect(getPrimaryDashboardMode(activeContext)).toBe('member');
  });

  it('allows solo providers to manage therapist surfaces but hides team-admin pages', () => {
    const activeContext = context({
      kind: 'solo_provider',
      category: 'solo',
      roles: ['OrgAdmin', 'Therapist'],
    });

    const capabilities = getContextCapabilities(activeContext);

    expect(capabilities.therapistDashboard).toBe(true);
    expect(capabilities.manageTherapistProfile).toBe(true);
    expect(capabilities.manageTherapistAvailability).toBe(true);
    expect(capabilities.manageInvites).toBe(false);
    expect(capabilities.manageOrgSettings).toBe(false);
    expect(capabilities.viewBenefits).toBe(false);
    expect(canAccessProtectedPath('/invites', activeContext)).toBe(false);
    expect(canAccessProtectedPath('/org/settings', activeContext)).toBe(false);
  });

  it('allows provider admins to manage provider-org settings without consumer benefit access', () => {
    const activeContext = context({
      kind: 'provider_org',
      category: 'clinic',
      roles: ['OrgAdmin'],
    });

    const capabilities = getContextCapabilities(activeContext);

    expect(capabilities.manageInvites).toBe(true);
    expect(capabilities.viewAuditLogs).toBe(true);
    expect(capabilities.manageOrgSettings).toBe(true);
    expect(capabilities.viewBenefits).toBe(false);
    expect(capabilities.findTherapists).toBe(false);
    expect(canAccessProtectedPath('/benefits', activeContext)).toBe(false);
  });

  it('allows provider admin therapists to see admin and therapist navigation capabilities', () => {
    const activeContext = context({
      kind: 'provider_org',
      category: 'clinic',
      roles: ['OrgAdmin', 'Therapist'],
    });

    const capabilities = getContextCapabilities(activeContext);

    expect(capabilities.therapistDashboard).toBe(true);
    expect(capabilities.manageTherapistProfile).toBe(true);
    expect(capabilities.manageTherapistAvailability).toBe(true);
    expect(capabilities.manageInvites).toBe(true);
    expect(capabilities.manageOrgSettings).toBe(true);
    expect(canAccessProtectedPath('/therapist/availability', activeContext)).toBe(true);
  });
});