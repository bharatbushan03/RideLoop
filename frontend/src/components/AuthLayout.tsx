import type { ReactNode } from 'react';

type AuthLayoutProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
};

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 text-center">
          <p className="text-lg font-semibold tracking-tight text-slate-900">GreenCommute</p>
          <p className="text-sm text-slate-500">Admin console</p>
        </div>
        <div className="card p-6 shadow-sm sm:p-8">
          <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
          {subtitle ? <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p> : null}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function AuthLoading({ message = 'Loading…' }: { message?: string }) {
  return (
    <AuthLayout title={message}>
      <p className="text-center text-sm text-slate-500">Please wait.</p>
    </AuthLayout>
  );
}
