import type { Metadata } from "next";
import { Suspense } from "react";
import EmployerDirectory from "@/components/catalogue/EmployerDirectory";

export const metadata: Metadata = {
  title: "Employers we cover",
  description: "The UK tech employers BuzzScout searches.",
};

export default function EmployersPage() {
  return (
    <div className="site-content max-w-192 py-8 [overflow-wrap:anywhere] sm:py-16">
      <h1 className="mb-3 text-4xl leading-tight font-bold tracking-tight sm:text-6xl">
        Employers we cover
      </h1>
      <Suspense fallback={<p role="status">Loading employers…</p>}>
        <EmployerDirectory />
      </Suspense>
    </div>
  );
}
