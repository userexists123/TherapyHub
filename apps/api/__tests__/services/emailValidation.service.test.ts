jest.mock('dns/promises', () => ({
  resolveMx: jest.fn(),
}));

jest.mock('../../src/models/user.model', () => ({
  findUserByEmail: jest.fn(),
}));

import dns from 'dns/promises';
import { findUserByEmail } from '../../src/models/user.model';
import {
  validateEmailForRegistration,
  validateFullName,
  validatePasswordStrength,
} from '../../src/services/emailValidation.service';

const mockedResolveMx = jest.mocked(dns.resolveMx);
const mockedFindUserByEmail = jest.mocked(findUserByEmail);

describe('emailValidation.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedFindUserByEmail.mockResolvedValue(null);
    mockedResolveMx.mockResolvedValue([
      {
        exchange: 'mail.example.com',
        priority: 10,
      },
    ]);
  });

  it('validates full names', () => {
    expect(validateFullName('Edwin Yeldho')).toEqual({ valid: true });
    expect(validateFullName('E')).toMatchObject({
      valid: false,
      code: 'FULL_NAME_TOO_SHORT',
    });
    expect(validateFullName('12345')).toMatchObject({
      valid: false,
      code: 'FULL_NAME_INVALID',
    });
  });

  it('validates password strength', () => {
    expect(validatePasswordStrength('Therapy123')).toEqual({ valid: true });
    expect(validatePasswordStrength('short1')).toMatchObject({
      valid: false,
      code: 'PASSWORD_TOO_SHORT',
    });
    expect(validatePasswordStrength('onlyletters')).toMatchObject({
      valid: false,
      code: 'PASSWORD_WEAK',
    });
    expect(validatePasswordStrength('12345678')).toMatchObject({
      valid: false,
      code: 'PASSWORD_WEAK',
    });
  });

  it('accepts an available email whose domain has MX records', async () => {
    await expect(
      validateEmailForRegistration(' MEMBER@Example.com ')
    ).resolves.toEqual({
      valid: true,
      normalizedEmail: 'member@example.com',
    });

    expect(mockedResolveMx).toHaveBeenCalledWith('example.com');
    expect(mockedFindUserByEmail).toHaveBeenCalledWith('member@example.com');
  });

  it('rejects invalid email format before DNS lookup', async () => {
    await expect(validateEmailForRegistration('not-an-email')).resolves.toMatchObject({
      valid: false,
      code: 'EMAIL_INVALID',
    });

    expect(mockedResolveMx).not.toHaveBeenCalled();
    expect(mockedFindUserByEmail).not.toHaveBeenCalled();
  });

  it('rejects domains with invalid syntax before DNS lookup', async () => {
    await expect(validateEmailForRegistration('user@localhost')).resolves.toMatchObject({
      valid: false,
      code: 'EMAIL_INVALID',
    });

    await expect(validateEmailForRegistration('user@-example.com')).resolves.toMatchObject({
      valid: false,
      code: 'EMAIL_DOMAIN_INVALID',
    });

    expect(mockedFindUserByEmail).not.toHaveBeenCalled();
  });

  it('rejects domains without MX records', async () => {
    mockedResolveMx.mockResolvedValueOnce([]);

    await expect(validateEmailForRegistration('user@example.com')).resolves.toMatchObject({
      valid: false,
      code: 'EMAIL_DOMAIN_CANNOT_RECEIVE_MAIL',
    });

    expect(mockedFindUserByEmail).not.toHaveBeenCalled();
  });

  it('rejects DNS lookup failures as non-deliverable domains', async () => {
    mockedResolveMx.mockRejectedValueOnce(new Error('ENOTFOUND'));

    await expect(validateEmailForRegistration('user@example.com')).resolves.toMatchObject({
      valid: false,
      code: 'EMAIL_DOMAIN_CANNOT_RECEIVE_MAIL',
    });

    expect(mockedFindUserByEmail).not.toHaveBeenCalled();
  });

  it('rejects already registered email addresses', async () => {
    mockedFindUserByEmail.mockResolvedValueOnce({
      id: 'user_1',
      email: 'member@example.com',
      passwordHash: 'hash',
      fullName: 'Member One',
      isPlatformAdmin: false,
      emailVerifiedAt: null,
      createdAt: new Date('2026-05-21T00:00:00.000Z'),
      updatedAt: new Date('2026-05-21T00:00:00.000Z'),
    });

    await expect(validateEmailForRegistration('member@example.com')).resolves.toMatchObject({
      valid: false,
      code: 'EMAIL_EXISTS',
    });
  });
});