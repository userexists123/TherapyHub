import { Suspense } from 'react';
import VerifyEmailClient from './VerifyEmailClient';

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F6F1E8] px-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-8 shadow-lg">
            <p className="text-sm text-[#7B6F63]">Loading verification state...</p>
          </div>
        </div>
      }
    >
      <VerifyEmailClient />
    </Suspense>
  );
}