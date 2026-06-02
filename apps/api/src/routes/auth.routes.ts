import { Router } from 'express';
import {
  register,
  login,
  logout,
  me,
  getcsrf,
  getContexts,
  switchContext,
  verifyEmail,
  resendVerification,
  checkEmail,
  forgotPassword,
  resetPassword,
  googleOAuthStart,
  googleOAuthCallback,
  completeOnboarding,
} from '../controllers/auth.controller';
import { requireAuth } from '../middleware/requireAuth';
import {
  loginIpLimiter,
  loginEmailLimiter,
  registerIpLimiter,
  logoutIpLimiter,
  verifyEmailIpLimiter,
  resendVerificationIpLimiter,
  emailCheckIpLimiter,
  forgotPasswordIpLimiter,
  forgotPasswordEmailLimiter,
  resetPasswordIpLimiter,
  resetPasswordTokenLimiter,
  googleOAuthStartIpLimiter,
  googleOAuthCallbackIpLimiter,
} from '../middleware/authRateLimits';

export const authRouter = Router();

authRouter.get('/google/start', googleOAuthStartIpLimiter, googleOAuthStart);
authRouter.get(
  '/google/callback',
  googleOAuthCallbackIpLimiter,
  googleOAuthCallback
);

authRouter.post('/check-email', emailCheckIpLimiter, checkEmail);
authRouter.post('/register', registerIpLimiter, register);
authRouter.post('/login', loginIpLimiter, loginEmailLimiter, login);
authRouter.post('/logout', logoutIpLimiter, logout);

authRouter.post('/verify-email', verifyEmailIpLimiter, verifyEmail);
authRouter.post(
  '/resend-verification',
  requireAuth,
  resendVerificationIpLimiter,
  resendVerification
);

authRouter.post(
  '/forgot-password',
  forgotPasswordIpLimiter,
  forgotPasswordEmailLimiter,
  forgotPassword
);
authRouter.post(
  '/reset-password',
  resetPasswordIpLimiter,
  resetPasswordTokenLimiter,
  resetPassword
);

authRouter.post('/complete-onboarding', requireAuth, completeOnboarding);

authRouter.get('/contexts', requireAuth, getContexts);
authRouter.post('/switch-context', requireAuth, switchContext);

authRouter.get('/me', me);
authRouter.get('/csrf', getcsrf);