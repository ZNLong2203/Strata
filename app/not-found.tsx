import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-6">
      <p className="eyebrow text-ink-faint">404</p>
      <h1 className="font-display mt-4 text-2xl font-semibold">Nothing here.</h1>
      <p className="text-ink-muted mt-3">
        That scan does not exist, or it was started on a different device — sessions live
        in a cookie, not an account.
      </p>
      <Link
        href="/scan"
        className="bg-ink text-void hover:bg-drill mt-7 w-fit rounded-sm px-6 py-3 text-sm font-semibold transition-colors"
      >
        Start a scan
      </Link>
    </main>
  );
}
