import dns from 'dns/promises';
import { findUserByEmail } from '../models/user.model';

export type EmailValidationResult = {
  valid: boolean;
  normalizedEmail: string | null;
  code?: string;
  message?: string;
};

export type RegistrationFieldValidationResult = {
  valid: boolean;
  code?: string;
  message?: string;
};

const EMAIL_MAX_LENGTH = 320;
const LOCAL_PART_MAX_LENGTH = 64;
const DOMAIN_MAX_LENGTH = 253;

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DOMAIN_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

export function normalizeEmailForValidation(email: string): string {
  return email.trim().toLowerCase();
}

export function validateFullName(fullName: unknown): RegistrationFieldValidationResult {
  if (typeof fullName !== 'string') {
    return {
      valid: false,
      code: 'FULL_NAME_REQUIRED',
      message: 'Full name is required.',
    };
  }

  const normalized = fullName.trim();

  if (normalized.length < 2) {
    return {
      valid: false,
      code: 'FULL_NAME_TOO_SHORT',
      message: 'Full name must be at least 2 characters.',
    };
  }

  if (normalized.length > 120) {
    return {
      valid: false,
      code: 'FULL_NAME_TOO_LONG',
      message: 'Full name must be 120 characters or less.',
    };
  }

  if (!/\p{L}/u.test(normalized)) {
    return {
      valid: false,
      code: 'FULL_NAME_INVALID',
      message: 'Full name must include at least one letter.',
    };
  }

  return { valid: true };
}

export function validatePasswordStrength(password: unknown): RegistrationFieldValidationResult {
  if (typeof password !== 'string') {
    return {
      valid: false,
      code: 'PASSWORD_REQUIRED',
      message: 'Password is required.',
    };
  }

  if (password.length < 8) {
    return {
      valid: false,
      code: 'PASSWORD_TOO_SHORT',
      message: 'Password must be at least 8 characters.',
    };
  }

  if (password.length > 128) {
    return {
      valid: false,
      code: 'PASSWORD_TOO_LONG',
      message: 'Password must be 128 characters or less.',
    };
  }

  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return {
      valid: false,
      code: 'PASSWORD_WEAK',
      message: 'Password must include at least one letter and one number.',
    };
  }

  return { valid: true };
}

function validateEmailSyntax(email: string): EmailValidationResult {
  const normalizedEmail = normalizeEmailForValidation(email);

  if (!normalizedEmail || normalizedEmail.length > EMAIL_MAX_LENGTH) {
    return {
      valid: false,
      normalizedEmail: normalizedEmail || null,
      code: 'EMAIL_INVALID',
      message: 'Enter a valid email address.',
    };
  }

  if (!EMAIL_PATTERN.test(normalizedEmail)) {
    return {
      valid: false,
      normalizedEmail,
      code: 'EMAIL_INVALID',
      message: 'Enter a valid email address.',
    };
  }

  const [localPart, domain] = normalizedEmail.split('@');

  if (!localPart || localPart.length > LOCAL_PART_MAX_LENGTH || !domain) {
    return {
      valid: false,
      normalizedEmail,
      code: 'EMAIL_INVALID',
      message: 'Enter a valid email address.',
    };
  }

  const domainValidation = validateDomainSyntax(domain);

  if (!domainValidation.valid) {
    return {
      valid: false,
      normalizedEmail,
      code: domainValidation.code,
      message: domainValidation.message,
    };
  }

  return {
    valid: true,
    normalizedEmail,
  };
}

function validateDomainSyntax(domain: string): RegistrationFieldValidationResult {
  if (
    !domain ||
    domain.length > DOMAIN_MAX_LENGTH ||
    domain.includes('..') ||
    domain.startsWith('.') ||
    domain.endsWith('.')
  ) {
    return {
      valid: false,
      code: 'EMAIL_DOMAIN_INVALID',
      message: 'Email domain is invalid.',
    };
  }

  const labels = domain.split('.');
  const tld = labels[labels.length - 1];

  if (labels.length < 2 || !tld || !/^[a-z]{2,}$/i.test(tld)) {
    return {
      valid: false,
      code: 'EMAIL_DOMAIN_INVALID',
      message: 'Email domain is invalid.',
    };
  }

  if (!labels.every((label) => DOMAIN_LABEL_PATTERN.test(label))) {
    return {
      valid: false,
      code: 'EMAIL_DOMAIN_INVALID',
      message: 'Email domain is invalid.',
    };
  }

  return { valid: true };
}

async function domainHasMxRecords(domain: string): Promise<boolean> {
  const records = await dns.resolveMx(domain);

  return records.some((record) => record.exchange && record.exchange !== '.');
}

export async function validateEmailForRegistration(
  email: unknown
): Promise<EmailValidationResult> {
  if (typeof email !== 'string') {
    return {
      valid: false,
      normalizedEmail: null,
      code: 'EMAIL_INVALID',
      message: 'Enter a valid email address.',
    };
  }

  const syntaxResult = validateEmailSyntax(email);

  if (!syntaxResult.valid || !syntaxResult.normalizedEmail) {
    return syntaxResult;
  }

  const [, domain] = syntaxResult.normalizedEmail.split('@');

  try {
    const hasMx = await domainHasMxRecords(domain);

    if (!hasMx) {
      return {
        valid: false,
        normalizedEmail: syntaxResult.normalizedEmail,
        code: 'EMAIL_DOMAIN_CANNOT_RECEIVE_MAIL',
        message: 'Email domain cannot receive mail.',
      };
    }
  } catch {
    return {
      valid: false,
      normalizedEmail: syntaxResult.normalizedEmail,
      code: 'EMAIL_DOMAIN_CANNOT_RECEIVE_MAIL',
      message: 'Email domain cannot receive mail.',
    };
  }

  const existingUser = await findUserByEmail(syntaxResult.normalizedEmail);

  if (existingUser) {
    return {
      valid: false,
      normalizedEmail: syntaxResult.normalizedEmail,
      code: 'EMAIL_EXISTS',
      message: 'An account with this email already exists.',
    };
  }

  return {
    valid: true,
    normalizedEmail: syntaxResult.normalizedEmail,
  };
}

export async function validateRegistrationFields(input: {
  fullName: unknown;
  email: unknown;
  password: unknown;
}): Promise<{
  valid: boolean;
  normalizedEmail: string | null;
  fullName: RegistrationFieldValidationResult;
  email: EmailValidationResult;
  password: RegistrationFieldValidationResult;
}> {
  const fullName = validateFullName(input.fullName);
  const password = validatePasswordStrength(input.password);
  const email = await validateEmailForRegistration(input.email);

  return {
    valid: fullName.valid && email.valid && password.valid,
    normalizedEmail: email.normalizedEmail,
    fullName,
    email,
    password,
  };
}