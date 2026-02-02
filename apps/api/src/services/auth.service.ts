import { findUserByEmail, createUser } from "../models/user.model";
import { hashPassword, verifyPassword } from "../utils/password";
import { signToken } from "../utils/jwt";
import { User } from "../types/user";
import { randomUUID } from "crypto";

export async function registerUser(
  email: string,
  password: string,
  fullName?: string
) {
  const existing = await findUserByEmail(email);
  if (existing) {
    throw new Error("EMAIL_EXISTS");
  }

  const passwordHash = await hashPassword(password);
  const now = new Date();

  const user: User = {
    id: randomUUID(),
    email,
    passwordHash,
    fullName: fullName ?? null,
    isPlatformAdmin: false,
    createdAt: now,
    updatedAt: now,
  };

  await createUser(user);

  return { id: user.id, email: user.email };
}

export async function loginUser(email: string, password: string) {
  const user = await findUserByEmail(email);
  if (!user) {
    throw new Error("INVALID_CREDENTIALS");
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    throw new Error("INVALID_CREDENTIALS");
  }

  return {
    token: signToken({ sub: user.id, email: user.email }),
  };
}
