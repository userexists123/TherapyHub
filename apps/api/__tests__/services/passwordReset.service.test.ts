describe('passwordReset.service', () => {
  const originalUseMockDb = process.env.USE_MOCK_DB;
  const originalAppBaseUrl = process.env.APP_BASE_URL;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    process.env.USE_MOCK_DB = 'true';
    process.env.APP_BASE_URL = 'https://www.therapyhut.in';
  });

  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../../src/services/mail');
    jest.dontMock('../../src/utils/password');

    if (typeof originalUseMockDb === 'undefined') {
      delete process.env.USE_MOCK_DB;
    } else {
      process.env.USE_MOCK_DB = originalUseMockDb;
    }

    if (typeof originalAppBaseUrl === 'undefined') {
      delete process.env.APP_BASE_URL;
    } else {
      process.env.APP_BASE_URL = originalAppBaseUrl;
    }
  });

  async function loadModules() {
    const sendPasswordResetEmail = jest.fn(async () => ({ id: 'mail_1' }));
    const hashPassword = jest.fn(async (plainPassword: string) => {
      return `hashed:${plainPassword}`;
    });

    jest.doMock('../../src/services/mail', () => ({
      getMailService: () => ({
        sendPasswordResetEmail,
      }),
    }));

    jest.doMock('../../src/utils/password', () => ({
      hashPassword,
      verifyPassword: jest.fn(async () => true),
    }));

    const service = await import('../../src/services/passwordReset.service');
    const userModel = await import('../../src/models/user.model');
    const tokenModel = await import('../../src/models/passwordResetToken.model');
    const sessionInvalidation = await import(
      '../../src/services/sessionInvalidation.service'
    );

    tokenModel.clearMockPasswordResetTokensForTests();
    service.clearMockPasswordResetRateLimitsForTests();
    sessionInvalidation.clearMockSessionInvalidationsForTests();

    return {
      service,
      userModel,
      sessionInvalidation,
      sendPasswordResetEmail,
      hashPassword,
    };
  }

  async function createUser(
    userModel: typeof import('../../src/models/user.model')
  ) {
    const now = new Date('2026-05-23T10:00:00.000Z');

    await userModel.createUser({
      id: 'user_1',
      email: 'member@therapyhut.in',
      passwordHash: 'old-hash',
      fullName: 'Member One',
      isPlatformAdmin: false,
      emailVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  }

  function extractTokenFromMail(
    sendPasswordResetEmail: jest.Mock,
    callIndex = 0
  ): string {
    const url = sendPasswordResetEmail.mock.calls[callIndex]?.[0]?.url;
    expect(url).toEqual(expect.stringContaining('/reset-password?token='));

    return new URL(url).searchParams.get('token') ?? '';
  }

  it('resets a password once, consumes the token, and invalidates older sessions', async () => {
    const {
      service,
      userModel,
      sessionInvalidation,
      sendPasswordResetEmail,
      hashPassword,
    } = await loadModules();

    await createUser(userModel);

    const sessionCreatedBeforeReset = new Date(
      '2026-05-23T10:05:00.000Z'
    ).getTime();

    await service.requestPasswordReset({
      email: ' MEMBER@therapyhut.in ',
      now: new Date('2026-05-23T10:10:00.000Z'),
    });

    const token = extractTokenFromMail(sendPasswordResetEmail);

    await expect(
      service.completePasswordReset({
        rawToken: token,
        newPassword: 'newPassword123',
        now: new Date('2026-05-23T10:15:00.000Z'),
      })
    ).resolves.toEqual({
      ok: true,
      userId: 'user_1',
      email: 'member@therapyhut.in',
    });

    expect(hashPassword).toHaveBeenCalledWith('newPassword123');

    const updatedUser = await userModel.findUserByEmail('member@therapyhut.in');
    expect(updatedUser?.passwordHash).toBe('hashed:newPassword123');

    await expect(
      service.completePasswordReset({
        rawToken: token,
        newPassword: 'anotherPassword123',
        now: new Date('2026-05-23T10:16:00.000Z'),
      })
    ).rejects.toMatchObject({
      code: 'PASSWORD_RESET_TOKEN_USED',
    });

    await expect(
      sessionInvalidation.isSessionInvalidated({
        userId: 'user_1',
        sessionCreatedAt: sessionCreatedBeforeReset,
      })
    ).resolves.toBe(true);

    await expect(
      sessionInvalidation.isSessionInvalidated({
        userId: 'user_1',
        sessionCreatedAt: new Date('2026-05-23T10:15:00.001Z').getTime(),
      })
    ).resolves.toBe(false);
  });

  it('marks expired tokens consumed and prevents reuse', async () => {
    const { service, userModel, sendPasswordResetEmail } = await loadModules();

    await createUser(userModel);

    await service.requestPasswordReset({
      email: 'member@therapyhut.in',
      now: new Date('2026-05-23T10:00:00.000Z'),
    });

    const token = extractTokenFromMail(sendPasswordResetEmail);

    await expect(
      service.completePasswordReset({
        rawToken: token,
        newPassword: 'newPassword123',
        now: new Date('2026-05-23T10:31:00.000Z'),
      })
    ).rejects.toMatchObject({
      code: 'PASSWORD_RESET_TOKEN_EXPIRED',
    });

    await expect(
      service.completePasswordReset({
        rawToken: token,
        newPassword: 'newPassword123',
        now: new Date('2026-05-23T10:32:00.000Z'),
      })
    ).rejects.toMatchObject({
      code: 'PASSWORD_RESET_TOKEN_USED',
    });
  });

  it('keeps forgot-password responses safe while rate-limiting reset email abuse', async () => {
    const { service, userModel, sendPasswordResetEmail } = await loadModules();

    await createUser(userModel);

    await expect(
      service.requestPasswordReset({
        email: 'unknown@therapyhut.in',
        now: new Date('2026-05-23T10:00:00.000Z'),
      })
    ).resolves.toEqual({ ok: true, emailSent: false, limited: false });

    await expect(
      service.requestPasswordReset({
        email: 'member@therapyhut.in',
        now: new Date('2026-05-23T10:01:00.000Z'),
      })
    ).resolves.toEqual({ ok: true, emailSent: true, limited: false });

    await expect(
      service.requestPasswordReset({
        email: 'member@therapyhut.in',
        now: new Date('2026-05-23T10:01:30.000Z'),
      })
    ).resolves.toEqual({ ok: true, emailSent: false, limited: true });

    await expect(
      service.requestPasswordReset({
        email: 'member@therapyhut.in',
        now: new Date('2026-05-23T10:02:01.000Z'),
      })
    ).resolves.toEqual({ ok: true, emailSent: true, limited: false });

    await expect(
      service.requestPasswordReset({
        email: 'member@therapyhut.in',
        now: new Date('2026-05-23T10:03:02.000Z'),
      })
    ).resolves.toEqual({ ok: true, emailSent: true, limited: false });

    await expect(
      service.requestPasswordReset({
        email: 'member@therapyhut.in',
        now: new Date('2026-05-23T10:04:03.000Z'),
      })
    ).resolves.toEqual({ ok: true, emailSent: false, limited: true });

    expect(sendPasswordResetEmail).toHaveBeenCalledTimes(3);
  });

  it('a newer reset request consumes older active reset tokens', async () => {
    const { service, userModel, sendPasswordResetEmail } = await loadModules();

    await createUser(userModel);

    await service.requestPasswordReset({
      email: 'member@therapyhut.in',
      now: new Date('2026-05-23T10:00:00.000Z'),
    });
    const firstToken = extractTokenFromMail(sendPasswordResetEmail, 0);

    await service.requestPasswordReset({
      email: 'member@therapyhut.in',
      now: new Date('2026-05-23T10:01:01.000Z'),
    });
    const secondToken = extractTokenFromMail(sendPasswordResetEmail, 1);

    await expect(
      service.completePasswordReset({
        rawToken: firstToken,
        newPassword: 'newPassword123',
        now: new Date('2026-05-23T10:02:00.000Z'),
      })
    ).rejects.toMatchObject({
      code: 'PASSWORD_RESET_TOKEN_USED',
    });

    await expect(
      service.completePasswordReset({
        rawToken: secondToken,
        newPassword: 'newPassword123',
        now: new Date('2026-05-23T10:02:00.000Z'),
      })
    ).resolves.toMatchObject({
      ok: true,
      userId: 'user_1',
    });
  });
});