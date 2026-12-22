import { Suspense, type ReactNode } from "react";
import { requireProfile } from "@/lib/accounts/require-profile";
import { requireUser } from "@/lib/auth/session";

type SignedInUser = Awaited<ReturnType<typeof requireUser>>;

type SignedInPageProps = {
  path: string;
  title: string;
  requiresProfile?: boolean;
  children?: ReactNode | ((user: SignedInUser) => ReactNode);
};

async function SignedInContent({
  path,
  title,
  requiresProfile,
  children,
}: SignedInPageProps) {
  const user = await requireUser(path);
  if (requiresProfile) await requireProfile(user.id);

  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
      {typeof children === "function" ? children(user) : children}
    </>
  );
}

export default function SignedInPage(props: SignedInPageProps) {
  return (
    <div className="site-content py-8 sm:py-12">
      <Suspense fallback={<p role="status">Loading…</p>}>
        <SignedInContent {...props} />
      </Suspense>
    </div>
  );
}
