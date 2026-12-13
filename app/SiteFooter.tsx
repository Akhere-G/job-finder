import Link from "next/link";

export default function SiteFooter() {
  return (
    <footer className="border-divider bg-surface border-t">
      <div className="site-content py-3">
        <Link
          href="/privacy"
          className="text-muted hover:text-foreground inline-flex min-h-11 items-center rounded-md text-sm underline underline-offset-4"
        >
          Privacy
        </Link>
      </div>
    </footer>
  );
}
