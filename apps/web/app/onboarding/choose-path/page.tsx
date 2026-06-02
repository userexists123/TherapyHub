import { Suspense } from 'react';
import ChoosePathClient from './ChoosePathClient';

function OnboardingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6F1E8] px-4">
      <div className="w-full max-w-2xl bg-[#FFFDF9] rounded-2xl shadow-lg p-8 border border-[#E5DDD2]">
        <p className="text-sm text-[#7B6F63]">Loading onboarding...</p>
      </div>
    </div>
  );
}

export default function ChoosePathPage() {
  return (
    <Suspense fallback={<OnboardingFallback />}>
      <ChoosePathClient />
    </Suspense>
  );
}