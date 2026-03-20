import { getOrganizationById, updateOrganizationName } from '../models/organization.model';

export async function getCurrentOrganization(orgId: string) {
  return getOrganizationById(orgId);
}

export async function renameCurrentOrganization(orgId: string, name: string) {
  return updateOrganizationName(orgId, name);
}