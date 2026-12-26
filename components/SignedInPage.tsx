import { Suspense, type ReactNode } from "react";
import { PageHero } from "@/components/ui/page-hero";
import { requireUser } from "@/lib/auth/session";

type SignedInUser = Awaited<ReturnType<typeof requireUser>>;

type SignedInPageProps = {
  path: string;
  title: string;
  lede?: string;
  children?: ReactNode | ((user: SignedInUser) => ReactNode);
};

async function SignedInContent({
  path,
  title,
  lede,
  children,
}: SignedInPageProps) {
  const user = await requireUser(path);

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
