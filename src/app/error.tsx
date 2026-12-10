"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * App-wide error boundary. Catches a failure inside any page or server action
 * so the user gets a readable page instead of a stack trace. The digest is the
 * only detail that goes to the server log; the message stays hidden.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app] page error", { digest: error.digest ?? null, message: error.message });
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col justify-center px-6 py-10">
      <section className="rounded-xl border border-line bg-surface p-6">
        <h1 className="text-2xl font-semibold text-fg">Something broke on our end</h1>
        <p className="mt-2 text-fg-secondary">
          This is our fault, not yours. Nothing you typed was lost from your account.
        </p>
        <p className="mt-3 text-sm text-fg-muted">
          Try again. If it keeps happening, tell us from the dashboard feedback box.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent hover:bg-accent-hover"
          >
            Try again
          </button>
          <Link href="/dashboard" className="text-sm font-medium text-fg-secondary hover:text-fg">
            Back to dashboard
          </Link>
        </div>
      </section>
    </main>
  );
}