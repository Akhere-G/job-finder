import type { Metadata } from "next";
import AuthPage from "@/components/auth/AuthPage";
import { Suspense } from "react";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = {
  title: "Set a new password",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function ResetPasswordFromUrl({
  searchParams,
}: PageProps<"/reset-password">) {
  const query = await searchParams;
  const token = typeof query.token === "string" ? query.token : null;

  return (
    <ResetPasswordForm token={token} hasLinkError={query.error !== undefined} />
  );
}

export default function ResetPasswordPage(props: PageProps<"/reset-password">) {
  return (
    <AuthPage>
      <Suspense fallback={<p role="status">Loading password form…</p>}>
        <ResetPasswordFromUrl {...props} />
      </Suspense>
    </AuthPage>
  );
}
