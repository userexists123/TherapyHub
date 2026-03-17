import { Request, Response } from 'express';
import { registerUser, loginUser } from '../services/auth.service';
import { generateCsrfToken } from '../lib/csrf';

export async function register(req: Request, res: Response) {
  const { email, password, fullName } = req.body;
  try {
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }
    const user = await registerUser(email, password, fullName);
    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).json({ error: 'Session error' });
      }
      req.session.user = {
        id: user.id,
        email: user.email,
        isPlatformAdmin: false,
      };
      req.session.createdAt = Date.now();
      req.session.lastSeenAt = Date.now();

      req.session.csrfToken = generateCsrfToken();
      req.session.csrfIssuedAt = Date.now();
      return res.status(201).json({ ok: true });
    });
  } catch (err: unknown) {
    console.error('REGISTER ERROR:', err);
    if (err instanceof Error) {
      return res.status(500).json({
        error: err.message,
      });
    }
    return res.status(500).json({
      error: 'Internal server error',
    });
  }
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' });
  }

  try {
    const user = await loginUser(email, password);
    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).json({ error: 'Session error' });
      }
      req.session.user = {
        id: user.id,
        email: user.email,
        isPlatformAdmin: user.isPlatformAdmin,
      };

      req.session.createdAt = Date.now();
      req.session.lastSeenAt = Date.now();
      req.session.csrfToken = generateCsrfToken();
      req.session.csrfIssuedAt = Date.now();
      return res.json({ ok: true });
    });
  } catch (err) {
    console.error('LOGIN ERROR:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

export function logout(req: Request, res: Response) {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Logout failed' });
    }
    res.clearCookie('sid', {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });
    return res.json({ ok: true });
  });
}

export function getcsrf(req: Request, res: Response) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = generateCsrfToken();
    req.session.csrfIssuedAt = Date.now();
  }

  res.json({ csrfToken: req.session.csrfToken });
}

export function me(req: Request, res: Response) {
  res.json({ user: req.session.user ?? null });
}
