import type { Knex } from "knex";
import { getOrganizationById, isConsumerOrganizationType } from "../models/organization.model";
import { publishBenefitChanged } from "../realtime/publishers";
import type { BenefitProgramSelectionStrategy, BenefitRolloverPolicy } from "../types/benefits";
import type { AuditActor } from "./auditLog.service";

export const DEFAULT_BENEFIT_SELECTION_STRATEGY: BenefitProgramSelectionStrategy =
  "USER_SELECTED";

export function publishBenefitPlatformChange(input: {
  orgId: string;
  enrollmentId?: string;
  programId?: string;
  memberMembershipId?: string;
  appointmentId?: string | null;
  eventType:
    | "program_changed"
    | "enrollment_changed"
    | "quota_consumed"
    | "quota_released";
  actor?: AuditActor | null;
}) {
  publishBenefitChanged({
    orgId: input.orgId,
    enrollmentId: input.enrollmentId,
    programId: input.programId,
    memberMembershipId: input.memberMembershipId,
    appointmentId: input.appointmentId,
    eventType: input.eventType,
    actor: {
      userId: input.actor?.userId ?? null,
      membershipId: input.actor?.membershipId ?? null,
      orgId: input.orgId,
    },
  });
}

export async function assertConsumerOrganization(
  orgId: string,
  trx?: Knex.Transaction,
) {
  const org = await getOrganizationById(orgId, trx);

  if (!org || !isConsumerOrganizationType(org.type)) {
    throw new Error("CONSUMER_ORG_REQUIRED");
  }

  return org;
}

export function assertRolloverPolicy(rolloverPolicy: BenefitRolloverPolicy) {
  if (rolloverPolicy !== "NO_ROLLOVER") {
    throw new Error("BENEFIT_ROLLOVER_POLICY_UNSUPPORTED");
  }
}
