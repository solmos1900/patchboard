import { OWNER_NAME } from "@/config";
import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200/80 bg-white/90 p-6 shadow-sm backdrop-blur sm:p-8">
        <div className="mb-6">
          <p className="text-sm font-medium text-teal-800">{OWNER_NAME}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Patchboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Enter the dashboard password to continue.
          </p>
        </div>
        <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
