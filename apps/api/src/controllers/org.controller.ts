import { Request, Response } from 'express';
import { getCurrentOrganization, renameCurrentOrganization } from '../services/org.service';

export async function getCurrentOrg(req: Request, res: Response) {
  const orgId = req.session.user!.orgId!;

  try {
    const org = await getCurrentOrganization(orgId);

    if (!org) {
      return res.status(404).json({
        ok: false,
        error: {
          code: 'ORG_NOT_FOUND',
          message: 'Organization not found.',
        },
      });
    }

    return res.json({
      ok: true,
      org,
    });
  } catch (err) {
    console.error('GET CURRENT ORG ERROR:', err);

    return res.status(500).json({
      ok: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error.',
      },
    });
  }
}

export async function updateOrgSettings(req: Request, res: Response) {
  const orgId = req.session.user!.orgId!;
  const { name } = req.body ?? {};

  if (!name || typeof name !== 'string') {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'BAD_REQUEST',
        message: 'Organization name is required.',
      },
    });
  }

  try {
    const updated = await renameCurrentOrganization(orgId, name.trim());

    if (!updated) {
      return res.status(404).json({
        ok: false,
        error: {
          code: 'ORG_NOT_FOUND',
          message: 'Organization not found.',
        },
      });
    }

    return res.json({
      ok: true,
      org: updated,
    });
  } catch (err) {
    console.error('UPDATE ORG SETTINGS ERROR:', err);

    return res.status(500).json({
      ok: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error.',
      },
    });
  }
}