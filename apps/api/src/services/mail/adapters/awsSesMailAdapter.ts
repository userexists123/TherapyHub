import {
  SESv2Client,
  SendEmailCommand,
  type MessageTag,
} from '@aws-sdk/client-sesv2';
import type {
  MailAdapter,
  MailAddress,
  MailMessage,
  MailSendResult,
} from '../mail.types';

type AwsSesMailAdapterOptions = {
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  from: MailAddress;
};

export class AwsSesMailAdapter implements MailAdapter {
  readonly provider = 'aws_ses' as const;

  private readonly client: SESv2Client;

  constructor(private readonly options: AwsSesMailAdapterOptions) {
    this.client = new SESv2Client({
      region: options.region,
      credentials: {
        accessKeyId: options.accessKeyId,
        secretAccessKey: options.secretAccessKey,
      },
    });
  }

  async send(message: MailMessage): Promise<MailSendResult> {
    const command = new SendEmailCommand({
      FromEmailAddress: formatAddress(this.options.from),
      Destination: {
        ToAddresses: [formatAddress(message.to)],
      },
      Content: {
        Simple: {
          Subject: {
            Data: message.subject,
            Charset: 'UTF-8',
          },
          Body: {
            Text: {
              Data: message.text,
              Charset: 'UTF-8',
            },
            Html: {
              Data: message.html,
              Charset: 'UTF-8',
            },
          },
        },
      },
      EmailTags: buildEmailTags(message),
    });

    try {
      const result = await this.client.send(command);

      if (!result.MessageId) {
        throw new Error('AWS SES did not return a message id.');
      }

      return {
        provider: this.provider,
        messageId: result.MessageId,
        acceptedAt: new Date().toISOString(),
      };
    } catch (err) {
      if (err instanceof Error) {
        throw new Error(`MAIL_PROVIDER_SEND_FAILED: ${err.message}`);
      }

      throw new Error('MAIL_PROVIDER_SEND_FAILED: Unknown AWS SES send failure.');
    }
  }
}

function formatAddress(address: MailAddress): string {
  if (!address.name) {
    return address.email;
  }

  return `${address.name} <${address.email}>`;
}

function buildEmailTags(message: MailMessage): MessageTag[] {
  return [
    {
      Name: 'purpose',
      Value: message.purpose,
    },
  ];
}