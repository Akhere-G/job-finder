import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Saved jobs",
  robots: { index: false, follow: false },
};

export default function SavedPage() {
  return (
    <div className="site-content py-12">
      <h1 className="text-4xl font-bold tracking-tight">Saved jobs</h1>
      <p className="text-muted mt-4">Job saving is coming soon.</p>
    </div>
  );
}
