"use client";

import { Button } from "@/components/ui/button";
import { BackToResults } from "../job-presentation";

export default function JobDetailError({ retry }: { retry: () => void }) {
  return (
    <div className="site-content grid justify-items-start gap-3 py-8 sm:py-12">
      <h1 className="text-4xl leading-tight font-bold tracking-tight">
        Job details unavailable
      </h1>
      <p>We couldn&apos;t load this role. Try again in a moment.</p>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="button" onClick={retry}>
          Try again
        </Button>
        <BackToResults criteria={null} />
      </div>
    </div>
  );
}
