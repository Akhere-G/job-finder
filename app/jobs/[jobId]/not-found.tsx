import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageCard } from "@/components/ui/page-card";
import { StateBlock } from "@/components/ui/state-block";

export default function JobNotFound() {
  return (
    <div className="site-content pt-6 pb-8">
      <PageCard padded={false}>
        <StateBlock
          title="We can't find that job."
          headingLevel={1}
          actions={
            <Button asChild>
              <Link href="/search">Back to results</Link>
            </Button>
          }
        >
          The link may be wrong or the role has been removed.
        </StateBlock>
      </PageCard>
    </div>
  );
}
