import { AwsSesMailAdapter } from './adapters/awsSesMailAdapter';
import type { ValidatedEnv } from '../../config/env';
import { validateEnv } from '../../config/env';
import type { MailAdapter, MailAddress, MailSendResult } from './mail.types';

type NotificationInput = {
  to: MailAddress;
  subject: string;
  message: string;
  actionUrl?: string;
  metadata?: Record<string, string | number | boolean | null>;
};

type LinkEmailInput = {
  to: MailAddress;
  url: string;
  expiresInMinutes?: number;
  metadata?: Record<string, string | number | boolean | null>;
};

export class TransactionalMailService {
  constructor(
    private readonly adapter: MailAdapter,
    private readonly from: MailAddress
  ) {}

  sendVerificationEmail(input: LinkEmailInput): Promise<MailSendResult> {
    const expiryText = input.expiresInMinutes
      ? ` This link expires in ${input.expiresInMinutes} minutes.`
      : '';

    return this.adapter.send({
      to: input.to,
      subject: 'Verify your TherapyHub email',
      text: `Verify your email address by opening this link: ${input.url}.${expiryText}`,
      html: this.renderHtml({
        title: 'Verify your email address',
        body: `Please verify your email address to finish setting up your TherapyHub account.${expiryText}`,
        actionLabel: 'Verify email',
        actionUrl: input.url,
      }),
      purpose: 'email_verification',
      metadata: input.metadata,
    });
  }

  sendInviteEmail(
    input: LinkEmailInput & { orgName: string; inviterName?: string }
  ): Promise<MailSendResult> {
    const inviterText = input.inviterName
      ? `${input.inviterName} invited you`
      : 'You were invited';

    const expiryText = input.expiresInMinutes
      ? ` This invite expires in ${input.expiresInMinutes} minutes.`
      : '';

    return this.adapter.send({
      to: input.to,
      subject: `Join ${input.orgName} on TherapyHub`,
      text: `${inviterText} to join ${input.orgName} on TherapyHub. Accept the invite here: ${input.url}.${expiryText}`,
      html: this.renderHtml({
        title: `Join ${input.orgName} on TherapyHub`,
        body: `${inviterText} to join ${input.orgName} on TherapyHub.${expiryText}`,
        actionLabel: 'Accept invite',
        actionUrl: input.url,
      }),
      purpose: 'invite',
      metadata: input.metadata,
    });
  }

  sendPasswordResetEmail(input: LinkEmailInput): Promise<MailSendResult> {
    const expiryText = input.expiresInMinutes
      ? ` This link expires in ${input.expiresInMinutes} minutes.`
      : '';

    return this.adapter.send({
      to: input.to,
      subject: 'Reset your TherapyHub password',
      text: `Reset your password by opening this link: ${input.url}.${expiryText} If you did not request this, you can ignore this email.`,
      html: this.renderHtml({
        title: 'Reset your password',
        body: `Use the secure link below to reset your TherapyHub password.${expiryText} If you did not request this, you can ignore this email.`,
        actionLabel: 'Reset password',
        actionUrl: input.url,
      }),
      purpose: 'password_reset',
      metadata: input.metadata,
    });
  }

  sendNotificationEmail(input: NotificationInput): Promise<MailSendResult> {
    return this.adapter.send({
      to: input.to,
      subject: input.subject,
      text: input.actionUrl
        ? `${input.message}\n\nOpen TherapyHub: ${input.actionUrl}`
        : input.message,
      html: this.renderHtml({
        title: input.subject,
        body: input.message,
        actionLabel: input.actionUrl ? 'Open TherapyHub' : undefined,
        actionUrl: input.actionUrl,
      }),
      purpose: 'notification',
      metadata: input.metadata,
    });
  }

  private renderHtml(input: {
    title: string;
    body: string;
    actionLabel?: string;
    actionUrl?: string;
  }): string {
    const action =
      input.actionLabel && input.actionUrl
        ? `<p><a href="${escapeHtml(input.actionUrl)}" style="display:inline-block;padding:12px 16px;border-radius:8px;background:#111827;color:#ffffff;text-decoration:none;">${escapeHtml(input.actionLabel)}</a></p>`
        : '';

    return `<!doctype html>
<html>
  <body style="font-family:Arial,sans-serif;line-height:1.5;color:#111827;">
    <h1>${escapeHtml(input.title)}</h1>
    <p>${escapeHtml(input.body)}</p>
    ${action}
    <p style="color:#6b7280;font-size:12px;">This email was sent by ${escapeHtml(this.from.name ?? 'TherapyHub')}.</p>
  </body>
</html>`;
  }
}

let mailService: TransactionalMailService | null = null;

export function createMailAdapter(env: ValidatedEnv): MailAdapter {
  return new AwsSesMailAdapter({
    region: env.AWS_REGION,
    accessKeyId: env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    from: {
      email: env.MAIL_FROM_EMAIL,
      name: env.MAIL_FROM_NAME,
    },
  });
}

export function createMailService(env: ValidatedEnv): TransactionalMailService {
  const service = new TransactionalMailService(createMailAdapter(env), {
    email: env.MAIL_FROM_EMAIL,
    name: env.MAIL_FROM_NAME,
  });

  mailService = service;
  return service;
}

export function getMailService(): TransactionalMailService {
  if (!mailService) {
    mailService = createMailService(validateEnv());
  }

  return mailService;
}

export function resetMailServiceForTests(): void {
  mailService = null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}