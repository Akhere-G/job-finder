import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function JobNotFound() {
  return (
    <div className="site-content pt-6">
      <EmptyState
        title="We can't find that job."
        headingLevel={1}
        actions={
          <Button asChild>
            <Link href="/search">Back to results</Link>
          </Button>
        }
      >
        <p className="text-muted">
          The link may be wrong or the role has been removed.
        </p>
      </EmptyState>
    </div>
  );
}
