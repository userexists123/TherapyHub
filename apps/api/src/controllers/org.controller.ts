import { Request, Response } from 'express';
import { getCurrentOrganization, renameCurrentOrganization } from '../services/org.service';
import { badRequest, internalServerError, notFound } from '../utils/authResponses';
import { getActiveOrgContext } from '../utils/orgContext';

export async function getCurrentOrg(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const org = await getCurrentOrganization(ctx.orgId);

    if (!org) {
      return notFound(res, 'Organization not found.');
    }

    return res.json({
      ok: true,
      org,
    });
  } catch (err) {
    console.error('GET CURRENT ORG ERROR:', err);
    return internalServerError(res);
  }
}

export async function updateOrgSettings(req: Request, res: Response) {
  const { name } = req.body ?? {};

  if (!name || typeof name !== 'string' || !name.trim()) {
    return badRequest(res, 'Organization name is required.');
  }

  try {
    const ctx = getActiveOrgContext(req);

    const updated = await renameCurrentOrganization(ctx.orgId, name.trim());

    if (!updated) {
      return notFound(res, 'Organization not found.');
    }

    return res.json({
      ok: true,
      org: updated,
    });
  } catch (err) {
    console.error('UPDATE ORG SETTINGS ERROR:', err);
    return internalServerError(res);
  }
}