import { Suspense, type ReactNode } from "react";
import { PageHero } from "@/components/ui/page-hero";
import { requireProfile } from "@/lib/accounts/require-profile";
import { requireUser } from "@/lib/auth/session";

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
      <Suspense fallback={<p role="status">Loading…</p>}>
        <SignedInContent {...props} />
      </Suspense>
    </div>
  );
}
