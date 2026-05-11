import { randomUUID } from 'crypto';
import type { Knex } from 'knex';
import {
  createOrganization,
  getContextForOrganizationType,
  type OrganizationCategory,
  type OrganizationKind,
  type OrganizationType,
} from '../models/organization.model';
import { createMembership } from '../models/membership.model';
import type { OrgRole } from '../auth/roles';

type BootstrapOrganizationInput = {
  userId: string;
  organizationName: string;
  organizationType: OrganizationType;
};

type BootstrapOrganizationResult = {
  orgId: string;
  roles: OrgRole[];
  kind: OrganizationKind;
  category: OrganizationCategory;
  membershipId: string;
};

function buildSlug(seed: string): string {
  return `org-${seed.slice(0, 8).toLowerCase()}`;
}

export async function bootstrapOrganizationForUser(
  { userId, organizationName, organizationType }: BootstrapOrganizationInput,
  trx: Knex.Transaction
): Promise<BootstrapOrganizationResult> {
  const now = new Date();
  const context = getContextForOrganizationType(organizationType);

  const orgId = randomUUID();
  const membershipId = randomUUID();
  const roles: OrgRole[] = ['OrgAdmin'];

  await createOrganization(
    {
      id: orgId,
      name: organizationName,
      slug: buildSlug(orgId),
      type: organizationType,
      kind: context.kind,
      category: context.category,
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
      roles,
      createdAt: now,
      updatedAt: now,
    },
    trx
  );

  return {
    orgId,
    roles,
    kind: context.kind,
    category: context.category,
    membershipId,
  };
}