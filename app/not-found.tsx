import Link from "next/link";
import { Sheet } from "@/components/Sheet";

export default function NotFound() {
  return (
    <Sheet sheetRef="Sheet not found">
      <p className="label text-rust">404</p>
      <h1 className="display mt-4 text-2xl font-semibold">Nothing here.</h1>
      <p className="text-ink-mid mt-4 max-w-md text-[16px]">
        That scan does not exist, or it was started on a different device — sessions live in
        a cookie, not an account.
      </p>
      <Link
        href="/scan"
        className="display border-rule bg-rule text-paper hover:bg-rust mt-8 w-fit border-2 px-7 py-3 text-sm font-bold tracking-wide uppercase transition-colors"
      >
        Start a scan
      </Link>
    </Sheet>
  );
}
