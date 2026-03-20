import { randomUUID } from 'crypto';
import type { Knex } from 'knex';
import { createOrganization } from '../models/organization.model';
import { createMembership } from '../models/membership.model';
import type { OrgRole } from '../auth/roles';

type BootstrapOrgInput = {
  userId: string;
  fullName?: string | null;
};

type BootstrapOrgResult = {
  orgId: string;
  role: OrgRole;
};

function buildOrgName(fullName?: string | null): string {
  const trimmed = fullName?.trim();
  if (trimmed) return `${trimmed}'s Workspace`;
  return 'My Workspace';
}

function buildSlug(seed: string): string {
  return `org-${seed.slice(0, 8).toLowerCase()}`;
}

export async function bootstrapOrgForUser(
  { userId, fullName }: BootstrapOrgInput,
  trx: Knex.Transaction
): Promise<BootstrapOrgResult> {
  const now = new Date();

  const orgId = randomUUID();
  const membershipId = randomUUID();
  const role: OrgRole = 'OrgAdmin';

  await createOrganization(
    {
      id: orgId,
      name: buildOrgName(fullName),
      slug: buildSlug(orgId),
      type: 'solo',
      createdAt: now,
      updatedAt: now,
    },
    trx
  );

  await createMembership(
    {
      id: membershipId,
      orgId,
      userId,
      role,
      createdAt: now,
      updatedAt: now,
    },
    trx
  );

  return { orgId, role };
}