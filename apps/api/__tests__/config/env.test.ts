import { buildDatabaseConnectionConfig, validateEnv } from '../../src/config/env';

function createBaseEnv(overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'production',
    PORT: '4000',

    WEB_ORIGIN: 'https://www.therapyhut.in',
    APP_BASE_URL: 'https://www.therapyhut.in',
    API_BASE_URL: 'https://api.therapyhut.in',

    SESSION_SECRET: 'a-production-session-secret-that-is-long-enough',
    REDIS_URL: 'redis://default:password@localhost:6379',

    USE_MOCK_DB: 'false',

    DB_HOST: 'db.example.supabase.co',
    DB_PORT: '5432',
    DB_USER: 'postgres',
    DB_PASSWORD: 'password',
    DB_NAME: 'postgres',

    COOKIE_DOMAIN: '.therapyhut.in',
    COOKIE_SECURE: 'true',
    COOKIE_SAME_SITE: 'lax',

    MAIL_PROVIDER: 'aws_ses',
    MAIL_FROM_EMAIL: 'no-reply@therapyhut.in',
    MAIL_FROM_NAME: 'TherapyHub',

    AWS_REGION: 'ap-south-1',
    AWS_ACCESS_KEY_ID: 'AKIAEXAMPLE',
    AWS_SECRET_ACCESS_KEY: 'secret',

    PAYMENT_GATEWAY_PROVIDER: 'razorpay_live',
    PAYMENT_CURRENCY: 'INR',
    SELF_PAY_APPOINTMENT_AMOUNT_MINOR: '250000',
    RAZORPAY_KEY_ID: 'rzp_live_1234567890abcdef',
    RAZORPAY_KEY_SECRET: 'live_secret',
    RAZORPAY_WEBHOOK_SECRET: 'live_webhook_secret',
    PAYMENT_CHECKOUT_SUCCESS_URL: 'https://www.therapyhut.in/payments/success',
    PAYMENT_CHECKOUT_CANCEL_URL: 'https://www.therapyhut.in/payments/cancelled',

    ...overrides,
  };
}

describe('validateEnv', () => {
  it('validates required production app, AWS SES mail, and central live Razorpay payment settings', () => {
    const env = validateEnv(createBaseEnv());

    expect(env.NODE_ENV).toBe('production');
    expect(env.PORT).toBe(4000);

    expect(env.WEB_ORIGIN).toBe('https://www.therapyhut.in');
    expect(env.APP_BASE_URL).toBe('https://www.therapyhut.in');
    expect(env.API_BASE_URL).toBe('https://api.therapyhut.in');

    expect(env.SESSION_SECRET).toBe(
      'a-production-session-secret-that-is-long-enough'
    );
    expect(env.REDIS_URL).toBe('redis://default:password@localhost:6379');
    expect(env.USE_MOCK_DB).toBe(false);

    expect(env.COOKIE_DOMAIN).toBe('.therapyhut.in');
    expect(env.COOKIE_SECURE).toBe(true);
    expect(env.COOKIE_SAME_SITE).toBe('lax');

    expect(env.MAIL_PROVIDER).toBe('aws_ses');
    expect(env.MAIL_FROM_EMAIL).toBe('no-reply@therapyhut.in');
    expect(env.MAIL_FROM_NAME).toBe('TherapyHub');
    expect(env.AWS_REGION).toBe('ap-south-1');
    expect(env.AWS_ACCESS_KEY_ID).toBe('AKIAEXAMPLE');
    expect(env.AWS_SECRET_ACCESS_KEY).toBe('secret');

    expect(env.PAYMENT_GATEWAY_PROVIDER).toBe('razorpay_live');
    expect(env.PAYMENT_CURRENCY).toBe('INR');
    expect(env.SELF_PAY_APPOINTMENT_AMOUNT_MINOR).toBe(250000);
    expect(env.RAZORPAY_KEY_ID).toBe('rzp_live_1234567890abcdef');
    expect(env.RAZORPAY_KEY_SECRET).toBe('live_secret');
    expect(env.RAZORPAY_WEBHOOK_SECRET).toBe('live_webhook_secret');
    expect(env.PAYMENT_CHECKOUT_SUCCESS_URL).toBe(
      'https://www.therapyhut.in/payments/success'
    );
    expect(env.PAYMENT_CHECKOUT_CANCEL_URL).toBe(
      'https://www.therapyhut.in/payments/cancelled'
    );
  });

  it('rejects production when central Razorpay provider is test mode', () => {
    expect(() =>
      validateEnv(
        createBaseEnv({
          PAYMENT_GATEWAY_PROVIDER: 'razorpay_test',
          RAZORPAY_KEY_ID: 'rzp_test_1234567890abcdef',
        })
      )
    ).toThrow(
      /PAYMENT_GATEWAY_PROVIDER must be razorpay_live in production/
    );
  });

  it('rejects production when Razorpay key is not a live key', () => {
    expect(() =>
      validateEnv(
        createBaseEnv({
          PAYMENT_GATEWAY_PROVIDER: 'razorpay_live',
          RAZORPAY_KEY_ID: 'rzp_test_1234567890abcdef',
        })
      )
    ).toThrow(/RAZORPAY_KEY_ID must be a live Razorpay key in production/);
  });

  it('allows Razorpay test mode outside production for local development only', () => {
    const env = validateEnv(
      createBaseEnv({
        NODE_ENV: 'development',
        PAYMENT_GATEWAY_PROVIDER: 'razorpay_test',
        RAZORPAY_KEY_ID: 'rzp_test_1234567890abcdef',
      })
    );

    expect(env.NODE_ENV).toBe('development');
    expect(env.PAYMENT_GATEWAY_PROVIDER).toBe('razorpay_test');
    expect(env.RAZORPAY_KEY_ID).toBe('rzp_test_1234567890abcdef');
  });

  it('rejects mismatched Razorpay key mode', () => {
    expect(() =>
      validateEnv(
        createBaseEnv({
          NODE_ENV: 'development',
          PAYMENT_GATEWAY_PROVIDER: 'razorpay_test',
          RAZORPAY_KEY_ID: 'rzp_live_1234567890abcdef',
        })
      )
    ).toThrow(
      /RAZORPAY_KEY_ID must be a test key when PAYMENT_GATEWAY_PROVIDER=razorpay_test/
    );

    expect(() =>
      validateEnv(
        createBaseEnv({
          NODE_ENV: 'development',
          PAYMENT_GATEWAY_PROVIDER: 'razorpay_live',
          RAZORPAY_KEY_ID: 'rzp_test_1234567890abcdef',
        })
      )
    ).toThrow(
      /RAZORPAY_KEY_ID must be a live key when PAYMENT_GATEWAY_PROVIDER=razorpay_live/
    );
  });

  it('rejects missing required payment settings', () => {
    expect(() =>
      validateEnv(
        createBaseEnv({
          SELF_PAY_APPOINTMENT_AMOUNT_MINOR: '',
          RAZORPAY_KEY_ID: '',
          RAZORPAY_KEY_SECRET: '',
          RAZORPAY_WEBHOOK_SECRET: '',
          PAYMENT_CHECKOUT_SUCCESS_URL: '',
          PAYMENT_CHECKOUT_CANCEL_URL: '',
        })
      )
    ).toThrow(/SELF_PAY_APPOINTMENT_AMOUNT_MINOR is required/);
  });

  it('rejects invalid payment amount, currency, and checkout URLs', () => {
    expect(() =>
      validateEnv(
        createBaseEnv({
          PAYMENT_CURRENCY: 'inr',
          SELF_PAY_APPOINTMENT_AMOUNT_MINOR: '-1',
          PAYMENT_CHECKOUT_SUCCESS_URL: 'not-a-url',
          PAYMENT_CHECKOUT_CANCEL_URL: 'ftp://example.com/cancelled',
        })
      )
    ).toThrow(/PAYMENT_CURRENCY must be a 3-letter uppercase ISO currency code/);
  });

  it('accepts DATABASE_URL when mock db is disabled', () => {
    const env = createBaseEnv({
      DATABASE_URL:
        'postgresql://postgres.project:password@aws-0-ap-south-1.pooler.supabase.com:6543/postgres',
      DB_HOST: '',
      DB_PORT: '',
      DB_USER: '',
      DB_PASSWORD: '',
      DB_NAME: '',
    });

    const validated = validateEnv(env);

    expect(validated.USE_MOCK_DB).toBe(false);
  });

  it('skips database variable validation when USE_MOCK_DB is true', () => {
    const env = validateEnv(
      createBaseEnv({
        USE_MOCK_DB: 'true',
        DATABASE_URL: '',
        DB_HOST: '',
        DB_PORT: '',
        DB_USER: '',
        DB_PASSWORD: '',
        DB_NAME: '',
      })
    );

    expect(env.USE_MOCK_DB).toBe(true);
  });

  it('rejects weak production session secrets', () => {
    expect(() =>
      validateEnv(
        createBaseEnv({
          SESSION_SECRET: 'too-short',
        })
      )
    ).toThrow(/SESSION_SECRET must be at least 32 characters in production/);
  });

  it('rejects COOKIE_SAME_SITE none without COOKIE_SECURE true', () => {
    expect(() =>
      validateEnv(
        createBaseEnv({
          COOKIE_SAME_SITE: 'none',
          COOKIE_SECURE: 'false',
        })
      )
    ).toThrow(/COOKIE_SAME_SITE=none requires COOKIE_SECURE=true/);
  });

  it('builds a DATABASE_URL based knex connection config', () => {
    const connection = buildDatabaseConnectionConfig({
      DATABASE_URL:
        'postgresql://postgres.project:password@aws-0-ap-south-1.pooler.supabase.com:6543/postgres',
    });

    expect(connection).toEqual({
      connectionString:
        'postgresql://postgres.project:password@aws-0-ap-south-1.pooler.supabase.com:6543/postgres',
      ssl: { rejectUnauthorized: false },
    });
  });

  it('builds a host based knex connection config', () => {
    const connection = buildDatabaseConnectionConfig({
      DB_HOST: 'db.example.supabase.co',
      DB_PORT: '5432',
      DB_USER: 'postgres',
      DB_PASSWORD: 'password',
      DB_NAME: 'postgres',
    });

    expect(connection).toEqual({
      host: 'db.example.supabase.co',
      port: 5432,
      user: 'postgres',
      password: 'password',
      database: 'postgres',
      ssl: { rejectUnauthorized: false },
    });
  });
});