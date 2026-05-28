export interface User {
  id: string;
  email: string;
  passwordHash: string | null;
  fullName: string | null;
  isPlatformAdmin: boolean;
  emailVerifiedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}