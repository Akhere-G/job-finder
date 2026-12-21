import type { Metadata } from "next";
import { Suspense } from "react";
import AuthForm from "@/components/auth/AuthForm";
import { safeNextPath } from "@/lib/domain/safe-next-path";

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
        next === "/onboarding/complete"
          ? "Create an account to keep your answers."
          : "Save searches and track the roles you apply for. Searching never needs an account."
      }
    />
  );
}

export default function SignUpPage(props: PageProps<"/sign-up">) {
  return (
    <div className="site-content max-w-120 py-8 sm:py-16">
      <h1 className="mb-3 text-4xl leading-tight font-bold tracking-tight">
        Create your account
      </h1>
      <Suspense fallback={<p role="status">Loading sign-up form…</p>}>
        <SignUpFromUrl {...props} />
      </Suspense>
    </div>
  );
}
