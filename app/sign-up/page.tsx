import type { Metadata } from "next";
import { Suspense } from "react";
import AuthForm from "@/components/auth/AuthForm";
import AuthPage from "@/components/auth/AuthPage";
import { safeNextPath } from "@/lib/domain/safe-next-path";

const PROFILE_SETUP_PATH = "/profile/setup";

export const metadata: Metadata = {
  title: "Create your account",
  robots: { index: false, follow: false },
};

async function SignUpFromUrl({ searchParams }: PageProps<"/sign-up">) {
  const query = await searchParams;
  const next = safeNextPath(query.next);
  const errorCode = typeof query.error === "string" ? query.error : null;

  return (
    <AuthForm
      key={JSON.stringify([next, errorCode])}
      mode="sign-up"
      next={next}
      errorCode={errorCode}
      lede={
        next === PROFILE_SETUP_PATH
          ? "Create an account to set up your profile."
          : "Get matched jobs every day and track the roles you apply for. Searching never needs an account."
      }
    />
  );
}

export default function SignUpPage(props: PageProps<"/sign-up">) {
  return (
    <AuthPage title="Create your account">
      <Suspense fallback={<p role="status">Loading sign-up form…</p>}>
        <SignUpFromUrl {...props} />
      </Suspense>
    </AuthPage>
  );
}
