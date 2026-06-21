import { buildDatabaseConnectionConfig, validateEnv } from '../../src/config/env';

const baseEnv = {
  NODE_ENV: 'production',
  PORT: '4000',
  WEB_ORIGIN: 'https://www.therapyhut.in',
  APP_BASE_URL: 'https://www.therapyhut.in',
  API_BASE_URL: 'https://api.therapyhut.in',
  SESSION_SECRET: 'a'.repeat(40),
  REDIS_URL: 'redis://localhost:6379',
  USE_MOCK_DB: 'true',
  MAIL_PROVIDER: 'aws_ses',
  MAIL_FROM_EMAIL: 'no-reply@therapyhut.in',
  MAIL_FROM_NAME: 'TherapyHub',
  AWS_REGION: 'ap-south-1',
  AWS_ACCESS_KEY_ID: 'AKIATESTKEY123456',
  AWS_SECRET_ACCESS_KEY: 'test-secret-key',
  PAYMENT_GATEWAY_PROVIDER: 'razorpay_test',
  PAYMENT_CURRENCY: 'INR',
  SELF_PAY_APPOINTMENT_AMOUNT_MINOR: '250000',
  RAZORPAY_KEY_ID: 'rzp_test_1234567890abcdef',
  RAZORPAY_KEY_SECRET: 'test-razorpay-secret',
  RAZORPAY_WEBHOOK_SECRET: 'test-webhook-secret',
  PAYMENT_CHECKOUT_SUCCESS_URL: 'https://www.therapyhut.in/payments/success',
  PAYMENT_CHECKOUT_CANCEL_URL: 'https://www.therapyhut.in/payments/cancelled',
};

describe('validateEnv', () => {
  it('validates required production app, AWS SES mail, and Razorpay payment settings', () => {
    const env = validateEnv(baseEnv);

    expect(env.NODE_ENV).toBe('production');
    expect(env.PORT).toBe(4000);
    expect(env.WEB_ORIGIN).toBe('https://www.therapyhut.in');
    expect(env.APP_BASE_URL).toBe('https://www.therapyhut.in');
    expect(env.API_BASE_URL).toBe('https://api.therapyhut.in');

    expect(env.MAIL_PROVIDER).toBe('aws_ses');
    expect(env.MAIL_FROM_EMAIL).toBe('no-reply@therapyhut.in');
    expect(env.MAIL_FROM_NAME).toBe('TherapyHub');
    expect(env.AWS_REGION).toBe('ap-south-1');
    expect(env.AWS_ACCESS_KEY_ID).toBe('AKIATESTKEY123456');
    expect(env.AWS_SECRET_ACCESS_KEY).toBe('test-secret-key');

    expect(env.PAYMENT_GATEWAY_PROVIDER).toBe('razorpay_test');
    expect(env.PAYMENT_CURRENCY).toBe('INR');
    expect(env.SELF_PAY_APPOINTMENT_AMOUNT_MINOR).toBe(250000);
    expect(env.RAZORPAY_KEY_ID).toBe('rzp_test_1234567890abcdef');
    expect(env.RAZORPAY_KEY_SECRET).toBe('test-razorpay-secret');
    expect(env.RAZORPAY_WEBHOOK_SECRET).toBe('test-webhook-secret');
    expect(env.PAYMENT_CHECKOUT_SUCCESS_URL).toBe(
      'https://www.therapyhut.in/payments/success'
    );
    expect(env.PAYMENT_CHECKOUT_CANCEL_URL).toBe(
      'https://www.therapyhut.in/payments/cancelled'
    );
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

  it('rejects unsupported payment gateway providers', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        PAYMENT_GATEWAY_PROVIDER: 'stripe',
      })
    ).toThrow('PAYMENT_GATEWAY_PROVIDER must be razorpay_test or razorpay_live');
  });

  it('requires Razorpay payment configuration', () => {
    const {
      RAZORPAY_KEY_ID: _keyId,
      RAZORPAY_KEY_SECRET: _keySecret,
      RAZORPAY_WEBHOOK_SECRET: _webhookSecret,
      ...envWithoutRazorpay
    } = baseEnv;

    expect(() => validateEnv(envWithoutRazorpay)).toThrow(
      'RAZORPAY_KEY_ID is required'
    );
  });

  it('requires a test Razorpay key in test gateway mode', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        PAYMENT_GATEWAY_PROVIDER: 'razorpay_test',
        RAZORPAY_KEY_ID: 'rzp_live_1234567890abcdef',
      })
    ).toThrow(
      'RAZORPAY_KEY_ID must be a test key when PAYMENT_GATEWAY_PROVIDER=razorpay_test'
    );
  });

  it('requires a live Razorpay key in live gateway mode', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        PAYMENT_GATEWAY_PROVIDER: 'razorpay_live',
        RAZORPAY_KEY_ID: 'rzp_test_1234567890abcdef',
      })
    ).toThrow(
      'RAZORPAY_KEY_ID must be a live key when PAYMENT_GATEWAY_PROVIDER=razorpay_live'
    );
  });

  it('accepts a live Razorpay key in live gateway mode', () => {
    const env = validateEnv({
      ...baseEnv,
      PAYMENT_GATEWAY_PROVIDER: 'razorpay_live',
      RAZORPAY_KEY_ID: 'rzp_live_1234567890abcdef',
    });

    expect(env.PAYMENT_GATEWAY_PROVIDER).toBe('razorpay_live');
    expect(env.RAZORPAY_KEY_ID).toBe('rzp_live_1234567890abcdef');
  });

  it('requires self-pay appointment amount to be a positive integer', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        SELF_PAY_APPOINTMENT_AMOUNT_MINOR: '0',
      })
    ).toThrow('SELF_PAY_APPOINTMENT_AMOUNT_MINOR must be a positive integer');
  });

  it('requires payment currency to be a 3-letter uppercase ISO code', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        PAYMENT_CURRENCY: 'inr',
      })
    ).toThrow('PAYMENT_CURRENCY must be a 3-letter uppercase ISO currency code');
  });

  it('rejects trailing slashes in payment return URLs', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        PAYMENT_CHECKOUT_SUCCESS_URL: 'https://www.therapyhut.in/payments/success/',
      })
    ).toThrow('PAYMENT_CHECKOUT_SUCCESS_URL must not end with a trailing slash');
  });
});

describe('buildDatabaseConnectionConfig', () => {
  it('prefers DATABASE_URL for hosted providers like Supabase', () => {
    const config = buildDatabaseConnectionConfig({
      DATABASE_URL:
        'postgresql://postgres:password@db.project-id.supabase.co:5432/postgres',
    });

    expect(config).toEqual({
      connectionString:
        'postgresql://postgres:password@db.project-id.supabase.co:5432/postgres',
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