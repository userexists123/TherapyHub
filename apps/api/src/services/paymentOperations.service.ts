import { getProviderPaymentOpsSummary } from '../models/paymentOperations.model';
import type { ActiveOrgContext } from '../utils/orgContext';

function assertProviderPaymentOpsAccess(activeContext: ActiveOrgContext) {
  const isProviderContext =
    activeContext.kind === 'provider_org' || activeContext.kind === 'solo_provider';
  const isOrgAdmin = activeContext.roles.includes('OrgAdmin');

  if (!isProviderContext || !isOrgAdmin) {
    throw new Error('PROVIDER_PAYMENT_OPS_CONTEXT_REQUIRED');
  }
}

export async function getProviderCentralPaymentOpsSummary(input: {
  activeContext: ActiveOrgContext;
}) {
  assertProviderPaymentOpsAccess(input.activeContext);

  return getProviderPaymentOpsSummary(input.activeContext.orgId);
}