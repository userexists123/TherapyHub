import { Request, Response } from 'express';
import { registerUser, loginUser } from '../services/auth.service';

export async function register(req: Request, res: Response) {
  const { email, password, fullName } = req.body;
  try {
    console.log('>>> REGISTER endpoint hit');
    console.log('Body:', req.body);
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

    // Prevent session fixation
    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).json({ error: 'Session error' });
      }

      req.session.user = {
        id: user.id,
        email: user.email,
        isPlatformAdmin: user.isPlatformAdmin,
      };

      return res.json({ ok: true });
    });
  } catch (err: unknown) {
    if (err instanceof Error) {
      if (err.message === 'INVALID_CREDENTIALS') {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
    }

    return res.status(500).json({ error: 'Internal server error' });
  }
}

export function logout(req: Request, res: Response) {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Logout failed' });
    }

    res.clearCookie('sid');
    return res.json({ ok: true });
  });
}

export function me(req: Request, res: Response) {
  res.json({ user: req.session.user ?? null });
}
