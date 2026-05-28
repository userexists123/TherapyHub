import { Suspense } from 'react';
import ResetPasswordClient from './ResetPasswordClient';

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F6F1E8] px-4">
          <div className="w-full max-w-md bg-[#FFFDF9] rounded-2xl shadow-lg p-8 border border-[#E5DDD2]">
            <p className="text-sm text-[#7B6F63]">Loading reset form...</p>
          </div>
        </div>
      }
    >
      <ResetPasswordClient />
    </Suspense>
  );
}