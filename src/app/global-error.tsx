"use client";

import { useEffect } from "react";

/**
 * Last-resort boundary: it replaces the root layout entirely, which is why it
 * carries its own <html> and <body>. Only a failure in the layout itself
 * reaches this page.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app] root layout error", { digest: error.digest ?? null, message: error.message });
  }, [error]);

  return (
    <html lang="en">
      <body className="bg-canvas text-fg">
        <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6">
          <h1 className="text-2xl font-semibold">MechMate could not load</h1>
          <p className="mt-2 text-fg-secondary">
            The site failed to start this page. Reloading usually fixes it.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-5 inline-flex w-fit rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent hover:bg-accent-hover"
          >
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}