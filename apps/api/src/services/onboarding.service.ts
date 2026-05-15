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
  providerFounderIsTherapist?: boolean;
};

type BootstrapPersonalConsumerInput = {
  userId: string;
  email: string;
  fullName?: string | null;
};

type BootstrapSoloProviderInput = {
  userId: string;
  email: string;
  fullName?: string | null;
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

function buildPersonalConsumerName(input: BootstrapPersonalConsumerInput): string {
  const displayName = input.fullName?.trim();

  if (displayName) {
    return `${displayName}'s personal account`;
  }

  return `${input.email}'s personal account`;
}

function buildSoloProviderName(input: BootstrapSoloProviderInput): string {
  const displayName = input.fullName?.trim();

  if (displayName) {
    return `${displayName}'s practice`;
  }

  return `${input.email}'s practice`;
}

function getFounderRolesForOrganization(
  kind: OrganizationKind,
  providerFounderIsTherapist?: boolean
): OrgRole[] {
  if (kind === 'consumer_org') {
    return ['OrgAdmin', 'Member'];
  }

  if (kind === 'provider_org' && providerFounderIsTherapist) {
    return ['OrgAdmin', 'Therapist'];
  }

  return ['OrgAdmin'];
}

export async function bootstrapOrganizationForUser(
  {
    userId,
    organizationName,
    organizationType,
    providerFounderIsTherapist,
  }: BootstrapOrganizationInput,
  trx: Knex.Transaction
): Promise<BootstrapOrganizationResult> {
  const now = new Date();
  const context = getContextForOrganizationType(organizationType);

  const orgId = randomUUID();
  const membershipId = randomUUID();
  const roles = getFounderRolesForOrganization(
    context.kind,
    providerFounderIsTherapist
  );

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

export async function bootstrapPersonalConsumerForUser(
  input: BootstrapPersonalConsumerInput,
  trx: Knex.Transaction
): Promise<BootstrapOrganizationResult> {
  const now = new Date();
  const orgId = randomUUID();
  const membershipId = randomUUID();
  const roles: OrgRole[] = ['Member'];

  await createOrganization(
    {
      id: orgId,
      name: buildPersonalConsumerName(input),
      slug: buildSlug(orgId),
      // Keep the legacy type populated with an existing allowed value while the
      // product-facing context is represented by kind/category.
      type: 'company',
      kind: 'personal_consumer',
      category: 'individual',
      createdAt: now,
      updatedAt: now,
    },
    trx
  );

  await createMembership(
    {
      id: membershipId,
      orgId,
      userId: input.userId,
      roles,
      createdAt: now,
      updatedAt: now,
    },
    trx
  );

  return {
    orgId,
    roles,
    kind: 'personal_consumer',
    category: 'individual',
    membershipId,
  };
}

export async function bootstrapSoloProviderForUser(
  input: BootstrapSoloProviderInput,
  trx: Knex.Transaction
): Promise<BootstrapOrganizationResult> {
  const now = new Date();
  const orgId = randomUUID();
  const membershipId = randomUUID();
  const roles: OrgRole[] = ['OrgAdmin', 'Therapist'];

  await createOrganization(
    {
      id: orgId,
      name: buildSoloProviderName(input),
      slug: buildSlug(orgId),
      // Keep the legacy type populated with an existing allowed value while the
      // product-facing context is represented by kind/category.
      type: 'solo',
      kind: 'solo_provider',
      category: 'solo',
      createdAt: now,
      updatedAt: now,
    },
    trx
  );

  await createMembership(
    {
      id: membershipId,
      orgId,
      userId: input.userId,
      roles,
      createdAt: now,
      updatedAt: now,
    },
    trx
  );

  return {
    orgId,
    roles,
    kind: 'solo_provider',
    category: 'solo',
    membershipId,
  };
}