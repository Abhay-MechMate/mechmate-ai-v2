import Link from "next/link";

export default function RootNotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col justify-center px-6 py-10">
      <section className="rounded-xl border border-line bg-surface p-6">
        <h1 className="text-2xl font-semibold text-fg">Page not found</h1>
        <p className="mt-2 text-fg-secondary">
          That link does not point at anything here. It may have been renamed or removed.
        </p>
        <Link
          href="/dashboard"
          className="mt-5 inline-flex rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent hover:bg-accent-hover"
        >
          Back to dashboard
        </Link>
      </section>
    </main>
  );
}