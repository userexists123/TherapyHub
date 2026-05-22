import { buildDatabaseConnectionConfig, validateEnv } from '../../src/config/env';

const baseEnv = {
  NODE_ENV: 'production',
  PORT: '4000',
  WEB_ORIGIN: 'https://www.therapyhut.in',
  APP_BASE_URL: 'https://www.therapyhut.in',
  SESSION_SECRET: 'a'.repeat(40),
  REDIS_URL: 'redis://localhost:6379',
  USE_MOCK_DB: 'true',
  MAIL_PROVIDER: 'aws_ses',
  MAIL_FROM_EMAIL: 'no-reply@therapyhut.in',
  MAIL_FROM_NAME: 'TherapyHub',
  AWS_REGION: 'ap-south-1',
  AWS_ACCESS_KEY_ID: 'AKIATESTKEY123456',
  AWS_SECRET_ACCESS_KEY: 'test-secret-key',
};

describe('validateEnv', () => {
  it('validates required production app and AWS SES mail settings', () => {
    const env = validateEnv(baseEnv);

    expect(env.NODE_ENV).toBe('production');
    expect(env.PORT).toBe(4000);
    expect(env.WEB_ORIGIN).toBe('https://www.therapyhut.in');
    expect(env.APP_BASE_URL).toBe('https://www.therapyhut.in');
    expect(env.MAIL_PROVIDER).toBe('aws_ses');
    expect(env.MAIL_FROM_EMAIL).toBe('no-reply@therapyhut.in');
    expect(env.MAIL_FROM_NAME).toBe('TherapyHub');
    expect(env.AWS_REGION).toBe('ap-south-1');
    expect(env.AWS_ACCESS_KEY_ID).toBe('AKIATESTKEY123456');
    expect(env.AWS_SECRET_ACCESS_KEY).toBe('test-secret-key');
  });

  it('rejects unsupported mail providers', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        MAIL_PROVIDER: 'console',
      })
    ).toThrow('MAIL_PROVIDER must be aws_ses');
  });

  it('requires AWS SES credentials', () => {
    const { AWS_SECRET_ACCESS_KEY: _secret, ...envWithoutSecret } = baseEnv;

    expect(() => validateEnv(envWithoutSecret)).toThrow(
      'AWS_SECRET_ACCESS_KEY is required'
    );
  });

  it('requires a strong session secret in production', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        SESSION_SECRET: 'short',
      })
    ).toThrow('SESSION_SECRET must be at least 32 characters in production');
  });

  it('rejects trailing slashes in web origins', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        WEB_ORIGIN: 'https://www.therapyhut.in/',
      })
    ).toThrow('WEB_ORIGIN must not end with a trailing slash');
  });

  it('requires database configuration when mock db is disabled and DATABASE_URL is missing', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        USE_MOCK_DB: 'false',
      })
    ).toThrow('DB_HOST is required');
  });

  it('accepts DATABASE_URL when mock db is disabled', () => {
    const env = validateEnv({
      ...baseEnv,
      USE_MOCK_DB: 'false',
      DATABASE_URL: 'postgresql://user:pass@example.com:5432/app',
    });

    expect(env.USE_MOCK_DB).toBe(false);
  });
});

describe('buildDatabaseConnectionConfig', () => {
  it('prefers DATABASE_URL for hosted providers like Supabase', () => {
    const config = buildDatabaseConnectionConfig({
      DATABASE_URL: 'postgresql://postgres:password@db.project-id.supabase.co:5432/postgres',
    });

    expect(config).toEqual({
      connectionString: 'postgresql://postgres:password@db.project-id.supabase.co:5432/postgres',
      ssl: { rejectUnauthorized: false },
    });
  });

  it('falls back to DB_* values', () => {
    const config = buildDatabaseConnectionConfig({
      DB_HOST: 'localhost',
      DB_PORT: '5433',
      DB_USER: 'postgres',
      DB_PASSWORD: 'password',
      DB_NAME: 'therapyhub',
    });

    expect(config).toEqual({
      host: 'localhost',
      port: 5433,
      user: 'postgres',
      password: 'password',
      database: 'therapyhub',
      ssl: { rejectUnauthorized: false },
    });
  });
});