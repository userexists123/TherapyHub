import { SESv2Client } from '@aws-sdk/client-sesv2';
import { createMailAdapter, createMailService } from '../../src/services/mail';
import type { ValidatedEnv } from '../../src/config/env';
import type { MailMessage, MailSendResult } from '../../src/services/mail';

jest.mock('@aws-sdk/client-sesv2', () => {
  const actual = jest.requireActual('@aws-sdk/client-sesv2');

  return {
    ...actual,
    SESv2Client: jest.fn().mockImplementation(() => ({
      send: jest.fn(async () => ({ MessageId: 'ses-message-1' })),
    })),
  };
});

const env: ValidatedEnv = {
  NODE_ENV: 'production',
  PORT: 4000,

  API_BASE_URL: 'https://api.therapyhut.in',
  WEB_ORIGIN: 'https://www.therapyhut.in',
  APP_BASE_URL: 'https://www.therapyhut.in',

  SESSION_SECRET: 'a'.repeat(40),
  REDIS_URL: 'redis://localhost:6379',
  USE_MOCK_DB: true,

  COOKIE_DOMAIN: '.therapyhut.in',
  COOKIE_SECURE: true,
  COOKIE_SAME_SITE: 'lax',

  MAIL_PROVIDER: 'aws_ses',
  MAIL_FROM_EMAIL: 'no-reply@therapyhut.in',
  MAIL_FROM_NAME: 'TherapyHub',

  AWS_REGION: 'ap-south-1',
  AWS_ACCESS_KEY_ID: 'AKIATESTKEY123456',
  AWS_SECRET_ACCESS_KEY: 'test-secret-key',

  PAYMENT_GATEWAY_PROVIDER: 'razorpay_test',
  PAYMENT_CURRENCY: 'INR',
  SELF_PAY_APPOINTMENT_AMOUNT_MINOR: 250000,
  RAZORPAY_KEY_ID: 'rzp_test_1234567890abcdef',
  RAZORPAY_KEY_SECRET: 'test-razorpay-secret',
  RAZORPAY_WEBHOOK_SECRET: 'test-webhook-secret',
  PAYMENT_CHECKOUT_SUCCESS_URL: 'https://www.therapyhut.in/payments/success',
  PAYMENT_CHECKOUT_CANCEL_URL: 'https://www.therapyhut.in/payments/cancelled',
};

function getFirstMockArg<TArgs extends unknown[], TResult>(
  mock: jest.Mock<TResult, TArgs>
): TArgs[0] {
  const firstCall = mock.mock.calls[0];

  if (!firstCall) {
    throw new Error('Expected mock to have been called at least once.');
  }

  return firstCall[0];
}

function getSesSendMock(): jest.Mock {
  const sesConstructor = SESv2Client as jest.Mock;
  const firstInstance = sesConstructor.mock.results[0]?.value as
    | { send?: jest.Mock }
    | undefined;

  if (!firstInstance?.send) {
    throw new Error('Expected SESv2Client mock instance to expose send.');
  }

  return firstInstance.send;
}

describe('TransactionalMailService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('sends verification, invite, password, and notification emails through one adapter interface', async () => {
    const send = jest.fn<Promise<MailSendResult>, [MailMessage]>(
      async (message) => ({
        provider: 'aws_ses',
        messageId: `${message.purpose}_1`,
        acceptedAt: '2026-05-18T00:00:00.000Z',
      })
    );

    const service = createMailService(env);
    Reflect.set(service, 'adapter', { provider: 'aws_ses', send });

    await service.sendVerificationEmail({
      to: { email: 'new-user@example.com' },
      url: 'https://www.therapyhut.in/verify-email/token',
      expiresInMinutes: 60,
    });

    await service.sendInviteEmail({
      to: { email: 'invitee@example.com' },
      url: 'https://www.therapyhut.in/invite/token',
      orgName: 'Acme Benefits',
      inviterName: 'Admin',
    });

    await service.sendPasswordResetEmail({
      to: { email: 'member@example.com' },
      url: 'https://www.therapyhut.in/reset-password/token',
      expiresInMinutes: 30,
    });

    await service.sendNotificationEmail({
      to: { email: 'member@example.com' },
      subject: 'Appointment confirmed',
      message: 'Your appointment was confirmed.',
      actionUrl: 'https://www.therapyhut.in/appointments',
    });

    expect(send).toHaveBeenCalledTimes(4);
    expect(send.mock.calls.map(([message]) => message.purpose)).toEqual([
      'email_verification',
      'invite',
      'password_reset',
      'notification',
    ]);
  });

  it('escapes user-controlled values in generated html', async () => {
    const send = jest.fn<Promise<MailSendResult>, [MailMessage]>(async () => ({
      provider: 'aws_ses',
      messageId: 'message_1',
      acceptedAt: '2026-05-18T00:00:00.000Z',
    }));

    const service = createMailService(env);
    Reflect.set(service, 'adapter', { provider: 'aws_ses', send });

    await service.sendInviteEmail({
      to: { email: 'invitee@example.com' },
      url: 'https://www.therapyhut.in/invite/token?x=<script>',
      orgName: '<script>alert(1)</script>',
    });

    const message = getFirstMockArg(send);
    const html = message.html;

    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
  });

  it('reuses the initialized singleton mail service', async () => {
    const service = createMailService(env);
    const { getMailService } = await import('../../src/services/mail');

    expect(getMailService()).toBe(service);
  });
});

describe('AwsSesMailAdapter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('sends a production SES email payload and returns the SES message id', async () => {
    const adapter = createMailAdapter(env);

    const result = await adapter.send({
      to: { email: 'member@example.com', name: 'Member' },
      subject: 'Hello',
      text: 'Hello',
      html: '<p>Hello</p>',
      purpose: 'notification',
      metadata: { appointmentId: 'apt_1' },
    });

    expect(result).toEqual({
      provider: 'aws_ses',
      messageId: 'ses-message-1',
      acceptedAt: expect.any(String),
    });

    expect(SESv2Client).toHaveBeenCalledWith({
      region: 'ap-south-1',
      credentials: {
        accessKeyId: 'AKIATESTKEY123456',
        secretAccessKey: 'test-secret-key',
      },
    });

    const sendMock = getSesSendMock();
    expect(sendMock).toHaveBeenCalledTimes(1);

    const command = getFirstMockArg(sendMock) as {
      input: {
        FromEmailAddress: string;
        Destination: {
          ToAddresses: string[];
        };
        EmailTags: Array<{
          Name: string;
          Value: string;
        }>;
        Content: {
          Simple: {
            Subject: {
              Data: string;
            };
            Body: {
              Text: {
                Data: string;
              };
              Html: {
                Data: string;
              };
            };
          };
        };
      };
    };

    const input = command.input;

    expect(input).toEqual(
      expect.objectContaining({
        FromEmailAddress: 'TherapyHub <no-reply@therapyhut.in>',
        Destination: {
          ToAddresses: ['Member <member@example.com>'],
        },
        EmailTags: [{ Name: 'purpose', Value: 'notification' }],
      })
    );

    expect(input.Content.Simple.Subject.Data).toBe('Hello');
    expect(input.Content.Simple.Body.Text.Data).toBe('Hello');
    expect(input.Content.Simple.Body.Html.Data).toBe('<p>Hello</p>');
  });

  it('throws a clear error when SES does not return a message id', async () => {
    const sesConstructor = SESv2Client as jest.Mock;

    sesConstructor.mockImplementationOnce(() => ({
      send: jest.fn(async () => ({})),
    }));

    const adapter = createMailAdapter(env);

    await expect(
      adapter.send({
        to: { email: 'member@example.com' },
        subject: 'Hello',
        text: 'Hello',
        html: '<p>Hello</p>',
        purpose: 'notification',
      })
    ).rejects.toThrow('MAIL_PROVIDER_SEND_FAILED');
  });
});