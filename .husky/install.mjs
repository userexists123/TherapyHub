import process from 'node:process';

const shouldSkipHusky =
  process.env.NODE_ENV === 'production' ||
  process.env.CI === 'true' ||
  process.env.VERCEL === '1';

if (!shouldSkipHusky) {
  const husky = (await import('husky')).default;
  husky();
}