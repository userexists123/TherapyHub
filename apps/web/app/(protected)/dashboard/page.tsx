'use client';

import { useAuth } from '../../../context/AuthContext';

export default function DashboardPage() {
  const { user, orgContext } = useAuth();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-[#4A4036]">Dashboard</h1>

      <section className="bg-[#FFFDF9] rounded-2xl border border-[#E5DDD2] shadow-sm p-6">
        <p className="text-sm text-[#7B6F63]">Welcome back,</p>
        <p className="text-lg font-medium text-[#4A4036]">{user?.email}</p>
        {orgContext?.role && (
          <p className="mt-2 text-sm text-[#7B6F63]">
            Active role: <span className="font-medium text-[#4A4036]">{orgContext.role}</span>
          </p>
        )}
      </section>

      <section className="bg-[#FFFDF9] rounded-2xl border border-[#E5DDD2] shadow-sm p-6">
        <h2 className="text-md font-semibold text-[#4A4036] mb-2">Next</h2>
        <p className="text-sm text-[#7B6F63]">
          You’re ready for therapist profiles, availability, booking flows, and invite onboarding.
        </p>
      </section>
    </div>
  );
}
