import { Suspense } from 'react';
import RegisterPageClient from './RegisterPageClient';

function RegisterPageFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6F1E8] px-4">
      <div className="w-full max-w-md bg-[#FFFDF9] rounded-2xl shadow-lg p-8 space-y-4 border border-[#E5DDD2]">
        <div className="h-7 w-40 rounded bg-[#E5DDD2]" />
        <div className="h-4 w-64 rounded bg-[#E5DDD2]" />
        <div className="space-y-3 pt-4">
          <div className="h-10 rounded-xl bg-[#EFE7DC]" />
          <div className="h-10 rounded-xl bg-[#EFE7DC]" />
          <div className="h-10 rounded-xl bg-[#EFE7DC]" />
          <div className="h-10 rounded-xl bg-[#D6C3AE]" />
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<RegisterPageFallback />}>
      <RegisterPageClient />
    </Suspense>
  );
}