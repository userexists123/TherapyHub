import type { Knex } from 'knex';

type RawEnv = NodeJS.ProcessEnv;

export type MailProvider = 'aws_ses';
export type CookieSameSite = 'lax' | 'none' | 'strict';
export type PaymentGatewayProvider = 'razorpay_test' | 'razorpay_live';

export type ValidatedEnv = {
  NODE_ENV: string;
  PORT: number;

  API_BASE_URL: string;
  WEB_ORIGIN: string;
  APP_BASE_URL: string;

  SESSION_SECRET: string;
  REDIS_URL: string;
  USE_MOCK_DB: boolean;

  COOKIE_DOMAIN: string | undefined;
  COOKIE_SECURE: boolean;
  COOKIE_SAME_SITE: CookieSameSite;

  MAIL_PROVIDER: MailProvider;
  MAIL_FROM_EMAIL: string;
  MAIL_FROM_NAME: string;

  AWS_REGION: string;
  AWS_ACCESS_KEY_ID: string;
  AWS_SECRET_ACCESS_KEY: string;

  PAYMENT_GATEWAY_PROVIDER: PaymentGatewayProvider;
  PAYMENT_CURRENCY: string;
  SELF_PAY_APPOINTMENT_AMOUNT_MINOR: number;
  RAZORPAY_KEY_ID: string;
  RAZORPAY_KEY_SECRET: string;
  RAZORPAY_WEBHOOK_SECRET: string;
  PAYMENT_CHECKOUT_SUCCESS_URL: string;
  PAYMENT_CHECKOUT_CANCEL_URL: string;
};

function readString(env: RawEnv, key: string): string | undefined {
  const value = env[key];

  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function requireString(env: RawEnv, key: string, errors: string[]): string {
  const value = readString(env, key);

  if (!value) {
    errors.push(`${key} is required.`);
    return '';
  }

  return value;
}

function parsePort(env: RawEnv, errors: string[]): number {
  const rawPort = readString(env, 'PORT') ?? '4000';
  const port = Number(rawPort);

  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    errors.push('PORT must be a valid TCP port number.');
    return 4000;
  }

  return port;
}

function parseBooleanFlag(value: string | undefined): boolean {
  return value === 'true' || value === '1';
}

function validateUrl(value: string, key: string, errors: string[]): void {
  try {
    const url = new URL(value);

    if (
      ![
        'http:',
        'https:',
        'redis:',
        'rediss:',
        'postgres:',
        'postgresql:',
      ].includes(url.protocol)
    ) {
      errors.push(`${key} uses an unsupported URL protocol.`);
    }
  } catch {
    errors.push(`${key} must be a valid URL.`);
  }
}

function validateHttpUrl(value: string, key: string, errors: string[]): void {
  try {
    const url = new URL(value);

    if (!['http:', 'https:'].includes(url.protocol)) {
      errors.push(`${key} must be an http(s) URL.`);
    }

    if (value.endsWith('/')) {
      errors.push(`${key} must not end with a trailing slash.`);
    }
  } catch {
    errors.push(`${key} must be a valid URL.`);
  }
}

function validateEmail(value: string, key: string, errors: string[]): void {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) {
    errors.push(`${key} must be a valid email address.`);
  }
}

function validateAwsRegion(value: string, errors: string[]): void {
  if (!/^[a-z]{2}-[a-z]+-\d$/.test(value)) {
    errors.push('AWS_REGION must be a valid AWS region, for example ap-south-1.');
  }
}

function validateDatabaseEnv(
  env: RawEnv,
  useMockDb: boolean,
  errors: string[]
): void {
  if (useMockDb) {
    return;
  }

  const databaseUrl = readString(env, 'DATABASE_URL');

  if (databaseUrl) {
    validateUrl(databaseUrl, 'DATABASE_URL', errors);
    return;
  }

  requireString(env, 'DB_HOST', errors);
  requireString(env, 'DB_USER', errors);
  requireString(env, 'DB_PASSWORD', errors);
  requireString(env, 'DB_NAME', errors);

  const rawDbPort = readString(env, 'DB_PORT');

  if (rawDbPort) {
    const dbPort = Number(rawDbPort);

    if (!Number.isInteger(dbPort) || dbPort <= 0 || dbPort > 65535) {
      errors.push('DB_PORT must be a valid TCP port number.');
    }
  }
}

function parseMailProvider(env: RawEnv, errors: string[]): MailProvider {
  const provider = readString(env, 'MAIL_PROVIDER');

  if (!provider) {
    errors.push('MAIL_PROVIDER is required and must be aws_ses.');
    return 'aws_ses';
  }

  if (provider !== 'aws_ses') {
    errors.push('MAIL_PROVIDER must be aws_ses.');
    return 'aws_ses';
  }

  return 'aws_ses';
}

function parseCookieSameSite(env: RawEnv, errors: string[]): CookieSameSite {
  const value = readString(env, 'COOKIE_SAME_SITE') ?? 'lax';

  if (value === 'lax' || value === 'none' || value === 'strict') {
    return value;
  }

  errors.push('COOKIE_SAME_SITE must be lax, none, or strict.');
  return 'lax';
}

function parsePaymentGatewayProvider(
  env: RawEnv,
  errors: string[]
): PaymentGatewayProvider {
  const provider = readString(env, 'PAYMENT_GATEWAY_PROVIDER') ?? 'razorpay_test';

  if (provider === 'razorpay_test' || provider === 'razorpay_live') {
    return provider;
  }

  errors.push('PAYMENT_GATEWAY_PROVIDER must be razorpay_test or razorpay_live.');
  return 'razorpay_test';
}

function parsePositiveInteger(
  env: RawEnv,
  key: string,
  errors: string[]
): number {
  const raw = requireString(env, key, errors);
  const value = Number(raw);

  if (!Number.isInteger(value) || value <= 0) {
    errors.push(`${key} must be a positive integer.`);
    return 1;
  }

  return value;
}

function validateCurrency(value: string, key: string, errors: string[]): void {
  if (!/^[A-Z]{3}$/.test(value)) {
    errors.push(`${key} must be a 3-letter uppercase ISO currency code.`);
  }
}

function validateRazorpayKeyMode(input: {
  provider: PaymentGatewayProvider;
  keyId: string;
  errors: string[];
}): void {
  if (input.provider === 'razorpay_test' && !input.keyId.startsWith('rzp_test_')) {
    input.errors.push('RAZORPAY_KEY_ID must be a test key when PAYMENT_GATEWAY_PROVIDER=razorpay_test.');
  }

  if (input.provider === 'razorpay_live' && !input.keyId.startsWith('rzp_live_')) {
    input.errors.push('RAZORPAY_KEY_ID must be a live key when PAYMENT_GATEWAY_PROVIDER=razorpay_live.');
  }
}

export function validateEnv(env: RawEnv = process.env): ValidatedEnv {
  const errors: string[] = [];

  const nodeEnv = readString(env, 'NODE_ENV') ?? 'production';
  const port = parsePort(env, errors);

  const webOrigin = requireString(env, 'WEB_ORIGIN', errors);
  const appBaseUrl = readString(env, 'APP_BASE_URL') ?? webOrigin;
  const apiBaseUrl =
    readString(env, 'API_BASE_URL') ?? `http://localhost:${port}`;

  const sessionSecret = requireString(env, 'SESSION_SECRET', errors);
  const redisUrl = requireString(env, 'REDIS_URL', errors);
  const useMockDb = parseBooleanFlag(readString(env, 'USE_MOCK_DB'));

  const cookieDomain = readString(env, 'COOKIE_DOMAIN');
  const cookieSecure =
    readString(env, 'COOKIE_SECURE') == null
      ? nodeEnv === 'production'
      : parseBooleanFlag(readString(env, 'COOKIE_SECURE'));
  const cookieSameSite = parseCookieSameSite(env, errors);

  const mailProvider = parseMailProvider(env, errors);
  const mailFromEmail = requireString(env, 'MAIL_FROM_EMAIL', errors);
  const mailFromName = requireString(env, 'MAIL_FROM_NAME', errors);

  const awsRegion = requireString(env, 'AWS_REGION', errors);
  const awsAccessKeyId = requireString(env, 'AWS_ACCESS_KEY_ID', errors);
  const awsSecretAccessKey = requireString(env, 'AWS_SECRET_ACCESS_KEY', errors);

  const paymentGatewayProvider = parsePaymentGatewayProvider(env, errors);
  const paymentCurrency = readString(env, 'PAYMENT_CURRENCY') ?? 'INR';
  const selfPayAppointmentAmountMinor = parsePositiveInteger(
    env,
    'SELF_PAY_APPOINTMENT_AMOUNT_MINOR',
    errors
  );
  const razorpayKeyId = requireString(env, 'RAZORPAY_KEY_ID', errors);
  const razorpayKeySecret = requireString(env, 'RAZORPAY_KEY_SECRET', errors);
  const razorpayWebhookSecret = requireString(
    env,
    'RAZORPAY_WEBHOOK_SECRET',
    errors
  );
  const paymentCheckoutSuccessUrl = requireString(
    env,
    'PAYMENT_CHECKOUT_SUCCESS_URL',
    errors
  );
  const paymentCheckoutCancelUrl = requireString(
    env,
    'PAYMENT_CHECKOUT_CANCEL_URL',
    errors
  );

  if (apiBaseUrl) {
    validateHttpUrl(apiBaseUrl, 'API_BASE_URL', errors);
  }

  if (webOrigin) {
    validateHttpUrl(webOrigin, 'WEB_ORIGIN', errors);
  }

  if (appBaseUrl) {
    validateHttpUrl(appBaseUrl, 'APP_BASE_URL', errors);
  }

  if (redisUrl) {
    validateUrl(redisUrl, 'REDIS_URL', errors);
  }

  if (mailFromEmail) {
    validateEmail(mailFromEmail, 'MAIL_FROM_EMAIL', errors);
  }

  if (awsRegion) {
    validateAwsRegion(awsRegion, errors);
  }

  if (paymentCurrency) {
    validateCurrency(paymentCurrency, 'PAYMENT_CURRENCY', errors);
  }

  if (razorpayKeyId) {
    validateRazorpayKeyMode({
      provider: paymentGatewayProvider,
      keyId: razorpayKeyId,
      errors,
    });
  }

  if (paymentCheckoutSuccessUrl) {
    validateHttpUrl(
      paymentCheckoutSuccessUrl,
      'PAYMENT_CHECKOUT_SUCCESS_URL',
      errors
    );
  }

  if (paymentCheckoutCancelUrl) {
    validateHttpUrl(
      paymentCheckoutCancelUrl,
      'PAYMENT_CHECKOUT_CANCEL_URL',
      errors
    );
  }

  if (nodeEnv === 'production' && sessionSecret.length < 32) {
    errors.push('SESSION_SECRET must be at least 32 characters in production.');
  }

  if (cookieSameSite === 'none' && !cookieSecure) {
    errors.push('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true.');
  }

  validateDatabaseEnv(env, useMockDb, errors);

  if (errors.length) {
    throw new Error(`Invalid environment configuration:\n- ${errors.join('\n- ')}`);
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    API_BASE_URL: apiBaseUrl,
    WEB_ORIGIN: webOrigin,
    APP_BASE_URL: appBaseUrl,
    SESSION_SECRET: sessionSecret,
    REDIS_URL: redisUrl,
    USE_MOCK_DB: useMockDb,
    COOKIE_DOMAIN: cookieDomain,
    COOKIE_SECURE: cookieSecure,
    COOKIE_SAME_SITE: cookieSameSite,
    MAIL_PROVIDER: mailProvider,
    MAIL_FROM_EMAIL: mailFromEmail,
    MAIL_FROM_NAME: mailFromName,
    AWS_REGION: awsRegion,
    AWS_ACCESS_KEY_ID: awsAccessKeyId,
    AWS_SECRET_ACCESS_KEY: awsSecretAccessKey,
    PAYMENT_GATEWAY_PROVIDER: paymentGatewayProvider,
    PAYMENT_CURRENCY: paymentCurrency,
    SELF_PAY_APPOINTMENT_AMOUNT_MINOR: selfPayAppointmentAmountMinor,
    RAZORPAY_KEY_ID: razorpayKeyId,
    RAZORPAY_KEY_SECRET: razorpayKeySecret,
    RAZORPAY_WEBHOOK_SECRET: razorpayWebhookSecret,
    PAYMENT_CHECKOUT_SUCCESS_URL: paymentCheckoutSuccessUrl,
    PAYMENT_CHECKOUT_CANCEL_URL: paymentCheckoutCancelUrl,
  };
}

export function buildDatabaseConnectionConfig(
  env: RawEnv = process.env
): NonNullable<Knex.Config['connection']> {
  const databaseUrl = readString(env, 'DATABASE_URL');

  if (databaseUrl) {
    return {
      connectionString: databaseUrl,
      ssl: { rejectUnauthorized: false },
    };
  }

  return {
    host: readString(env, 'DB_HOST'),
    port: Number(readString(env, 'DB_PORT') ?? 5432),
    user: readString(env, 'DB_USER'),
    password: readString(env, 'DB_PASSWORD'),
    database: readString(env, 'DB_NAME'),
    ssl: { rejectUnauthorized: false },
  };
}