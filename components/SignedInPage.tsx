import { Suspense, type ReactNode } from "react";
import { PageCard } from "@/components/ui/page-card";
import { PageHero } from "@/components/ui/page-hero";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { requireProfile } from "@/lib/accounts/require-profile";
import { requireUser } from "@/lib/auth/session";

const LOADING_ROWS = 4;

type SignedInUser = Awaited<ReturnType<typeof requireUser>>;

type SignedInPageProps = {
  path: string;
  title: string;
  lede?: string;
  requiresProfile?: boolean;
  children?: ReactNode | ((user: SignedInUser) => ReactNode);
};

async function SignedInContent({
  path,
  title,
  lede,
  requiresProfile,
  children,
}: SignedInPageProps) {
  const user = await requireUser(path);
  if (requiresProfile) await requireProfile(user.id);

  return (
    <>
      <PageHero title={title} lede={lede} />
      {typeof children === "function" ? children(user) : children}
    </>
  );
}

export default function SignedInPage(props: SignedInPageProps) {
  return (
    <div className="site-content pb-8">
      <Suspense
        fallback={
          <>
            <PageHero title={props.title} lede={props.lede} />
            <PageCard padded={false}>
              <SkeletonRows
                rows={LOADING_ROWS}
                label={`Loading ${props.title.toLocaleLowerCase("en-GB")}`}
              />
            </PageCard>
          </>
        }
      >
        <SignedInContent {...props} />
      </Suspense>
    </div>
  );
}
