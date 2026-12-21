import { Suspense } from "react";
import { requireProfile } from "@/lib/accounts/require-profile";
import { requireUser } from "@/lib/auth/session";

type SignedInPageProps = {
  path: string;
  title: string;
  requiresProfile?: boolean;
};

async function SignedInHeading({
  path,
  title,
  requiresProfile,
}: SignedInPageProps) {
  const user = await requireUser(path);
  if (requiresProfile) await requireProfile(user.id);

  return (
    <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
  );
}

export default function SignedInPage(props: SignedInPageProps) {
  return (
    <div className="site-content py-8 sm:py-12">
      <Suspense fallback={<p role="status">Loading…</p>}>
        <SignedInHeading {...props} />
      </Suspense>
    </div>
  );
}
