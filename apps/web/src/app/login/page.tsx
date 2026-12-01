import { Suspense } from 'react';
import { LoginForm } from './LoginForm';

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-obsidian px-4 py-12">
      <Suspense
        fallback={
          <div className="text-xs text-stone-light">Loading operator sign-in...</div>
        }
      >
        <LoginForm />
      </Suspense>
    </main>
  );
}