import { Router } from 'express';
import {
  register,
  login,
  logout,
  me,
  getcsrf,
  getContexts,
  switchContext,
} from '../controllers/auth.controller';
import { requireAuth } from '../middleware/requireAuth';
import {
  loginIpLimiter,
  loginEmailLimiter,
  registerIpLimiter,
  logoutIpLimiter,
} from '../middleware/authRateLimits';

export const authRouter = Router();

authRouter.post('/register', registerIpLimiter, register);
authRouter.post('/login', loginIpLimiter, loginEmailLimiter, login);
authRouter.post('/logout', logoutIpLimiter, logout);

authRouter.get('/contexts', requireAuth, getContexts);
authRouter.post('/switch-context', requireAuth, switchContext);

authRouter.get('/me', me);
authRouter.get('/csrf', getcsrf);