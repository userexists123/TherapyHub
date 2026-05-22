export type MailPurpose =
  | 'email_verification'
  | 'invite'
  | 'password_reset'
  | 'notification';

export type MailAddress = {
  email: string;
  name?: string;
};

export type MailMessage = {
  to: MailAddress;
  subject: string;
  text: string;
  html: string;
  purpose: MailPurpose;
  metadata?: Record<string, string | number | boolean | null>;
};

export type MailSendResult = {
  provider: 'aws_ses';
  messageId: string;
  acceptedAt: string;
};

export interface MailAdapter {
  readonly provider: 'aws_ses';
  send(message: MailMessage): Promise<MailSendResult>;
}