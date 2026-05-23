describe('emailVerification.service', () => {
  const originalUseMockDb = process.env.USE_MOCK_DB;

  beforeEach(() => {
    jest.resetModules();
    process.env.USE_MOCK_DB = 'true';
  });

  afterEach(() => {
    jest.resetModules();

    if (typeof originalUseMockDb === 'undefined') {
      delete process.env.USE_MOCK_DB;
    } else {
      process.env.USE_MOCK_DB = originalUseMockDb;
    }
  });

  async function loadModules() {
    const service = await import('../../src/services/emailVerification.service');
    const userModel = await import('../../src/models/user.model');
    const tokenModel = await import(
      '../../src/models/emailVerificationToken.model'
    );

    tokenModel.clearMockEmailVerificationTokensForTests();

    return {
      service,
      userModel,
    };
  }

  it('stores only a hashed token and allows one successful consumption', async () => {
    const { service, userModel } = await loadModules();

    const now = new Date('2026-05-19T10:00:00.000Z');

    await userModel.createUser({
      id: 'user_1',
      email: 'member@therapyhut.in',
      passwordHash: 'hash',
      fullName: 'Member One',
      isPlatformAdmin: false,
      emailVerifiedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const issued = await service.issueEmailVerificationToken({
      userId: 'user_1',
      email: 'member@therapyhut.in',
      now,
    });

    expect(issued.rawToken).toBeTruthy();
    expect(issued.record.tokenHash).not.toBe(issued.rawToken);
    expect(issued.record.tokenHash).toHaveLength(64);
    expect(issued.record.consumedAt).toBeNull();

    const result = await service.consumeEmailVerificationToken({
      rawToken: issued.rawToken,
      now: new Date('2026-05-19T10:05:00.000Z'),
    });

    expect(result).toEqual({
      userId: 'user_1',
      email: 'member@therapyhut.in',
      verifiedAt: new Date('2026-05-19T10:05:00.000Z'),
    });

    const user = await userModel.findUserById('user_1');
    expect(user?.emailVerifiedAt).toEqual(
      new Date('2026-05-19T10:05:00.000Z')
    );

    await expect(
      service.consumeEmailVerificationToken({
        rawToken: issued.rawToken,
        now: new Date('2026-05-19T10:06:00.000Z'),
      })
    ).rejects.toMatchObject({
      code: 'EMAIL_VERIFICATION_TOKEN_USED',
    });
  });

  it('invalidates older active tokens when a new token is issued', async () => {
    const { service, userModel } = await loadModules();

    const now = new Date('2026-05-19T10:00:00.000Z');

    await userModel.createUser({
      id: 'user_2',
      email: 'second@therapyhut.in',
      passwordHash: 'hash',
      fullName: 'Second User',
      isPlatformAdmin: false,
      emailVerifiedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const first = await service.issueEmailVerificationToken({
      userId: 'user_2',
      email: 'second@therapyhut.in',
      now,
    });

    const second = await service.issueEmailVerificationToken({
      userId: 'user_2',
      email: 'second@therapyhut.in',
      now: new Date('2026-05-19T10:10:00.000Z'),
    });

    await expect(
      service.consumeEmailVerificationToken({
        rawToken: first.rawToken,
        now: new Date('2026-05-19T10:11:00.000Z'),
      })
    ).rejects.toMatchObject({
      code: 'EMAIL_VERIFICATION_TOKEN_USED',
    });

    await expect(
      service.consumeEmailVerificationToken({
        rawToken: second.rawToken,
        now: new Date('2026-05-19T10:11:00.000Z'),
      })
    ).resolves.toMatchObject({
      userId: 'user_2',
      email: 'second@therapyhut.in',
    });
  });

  it('creates a fresh resend token, consumes the old token, and enforces resend cooldown', async () => {
    const { service, userModel } = await loadModules();

    const now = new Date('2026-05-19T10:00:00.000Z');

    await userModel.createUser({
      id: 'user_3',
      email: 'third@therapyhut.in',
      passwordHash: 'hash',
      fullName: 'Third User',
      isPlatformAdmin: false,
      emailVerifiedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const first = await service.issueEmailVerificationToken({
      userId: 'user_3',
      email: 'third@therapyhut.in',
      now,
    });

    await expect(
      service.resendEmailVerificationToken({
        userId: 'user_3',
        now: new Date('2026-05-19T10:00:30.000Z'),
      })
    ).rejects.toMatchObject({
      code: 'EMAIL_VERIFICATION_RESEND_TOO_SOON',
      retryAfterSeconds: 30,
    });

    const resent = await service.resendEmailVerificationToken({
      userId: 'user_3',
      now: new Date('2026-05-19T10:01:01.000Z'),
    });

    expect(resent.rawToken).toBeTruthy();
    expect(resent.rawToken).not.toBe(first.rawToken);
    expect(resent.record.resendCount).toBe(1);
    expect(resent.record.resendWindowCount).toBe(1);

    await expect(
      service.consumeEmailVerificationToken({
        rawToken: first.rawToken,
        now: new Date('2026-05-19T10:01:02.000Z'),
      })
    ).rejects.toMatchObject({
      code: 'EMAIL_VERIFICATION_TOKEN_USED',
    });

    await expect(
      service.consumeEmailVerificationToken({
        rawToken: resent.rawToken,
        now: new Date('2026-05-19T10:01:03.000Z'),
      })
    ).resolves.toMatchObject({
      userId: 'user_3',
      email: 'third@therapyhut.in',
    });
  });

  it('enforces hourly resend counter limits', async () => {
    const { service, userModel } = await loadModules();

    const now = new Date('2026-05-19T10:00:00.000Z');

    await userModel.createUser({
      id: 'user_4',
      email: 'fourth@therapyhut.in',
      passwordHash: 'hash',
      fullName: 'Fourth User',
      isPlatformAdmin: false,
      emailVerifiedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    await service.issueEmailVerificationToken({
      userId: 'user_4',
      email: 'fourth@therapyhut.in',
      now,
    });

    await expect(
      service.resendEmailVerificationToken({
        userId: 'user_4',
        now: new Date('2026-05-19T10:01:01.000Z'),
      })
    ).resolves.toMatchObject({
      record: expect.objectContaining({
        resendCount: 1,
        resendWindowCount: 1,
      }),
    });

    await expect(
      service.resendEmailVerificationToken({
        userId: 'user_4',
        now: new Date('2026-05-19T10:02:02.000Z'),
      })
    ).resolves.toMatchObject({
      record: expect.objectContaining({
        resendCount: 2,
        resendWindowCount: 2,
      }),
    });

    await expect(
      service.resendEmailVerificationToken({
        userId: 'user_4',
        now: new Date('2026-05-19T10:03:03.000Z'),
      })
    ).resolves.toMatchObject({
      record: expect.objectContaining({
        resendCount: 3,
        resendWindowCount: 3,
      }),
    });

    await expect(
      service.resendEmailVerificationToken({
        userId: 'user_4',
        now: new Date('2026-05-19T10:04:04.000Z'),
      })
    ).rejects.toMatchObject({
      code: 'EMAIL_VERIFICATION_RESEND_RATE_LIMITED',
    });
  });

  it('rejects expired tokens', async () => {
    const { service, userModel } = await loadModules();

    const now = new Date('2026-05-19T10:00:00.000Z');

    await userModel.createUser({
      id: 'user_5',
      email: 'fifth@therapyhut.in',
      passwordHash: 'hash',
      fullName: 'Fifth User',
      isPlatformAdmin: false,
      emailVerifiedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const issued = await service.issueEmailVerificationToken({
      userId: 'user_5',
      email: 'fifth@therapyhut.in',
      now,
    });

    await expect(
      service.consumeEmailVerificationToken({
        rawToken: issued.rawToken,
        now: new Date('2026-05-20T10:00:01.000Z'),
      })
    ).rejects.toMatchObject({
      code: 'EMAIL_VERIFICATION_TOKEN_EXPIRED',
    });
  });
});