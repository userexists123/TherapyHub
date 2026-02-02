export interface User {
  id: string;
  email: string;
  passwordHash: string;
  fullName?: string | null;
  isPlatformAdmin: boolean;
  createdAt: Date;
  updatedAt: Date;
}
