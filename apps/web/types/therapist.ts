export type SessionMode = 'in_person' | 'virtual' | 'hybrid';

export type TherapistProfile = {
  id: string;
  orgId: string;
  membershipId: string;
  fullName: string;
  bio: string | null;
  specialties: string[];
  languages: string[];
  sessionMode: SessionMode;
  city: string | null;
  location: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TherapistProfileResponse = {
  ok: boolean;
  therapist: TherapistProfile;
};

export type TherapistProfilePayload = {
  fullName: string;
  bio: string | null;
  specialties: string[];
  languages: string[];
  sessionMode: SessionMode;
  city: string | null;
  location: string | null;
};