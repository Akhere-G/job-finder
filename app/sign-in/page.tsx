import type { Metadata } from "next";
import { Suspense } from "react";
import AuthForm from "@/components/auth/AuthForm";
import { safeNextPath } from "@/lib/domain/safe-next-path";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

async function SignInFromUrl({ searchParams }: PageProps<"/sign-in">) {
  const query = await searchParams;
  const next = safeNextPath(query.next);
  const errorCode = typeof query.error === "string" ? query.error : null;

  return (
    <AuthForm
      key={JSON.stringify([next, errorCode])}
      mode="sign-in"
      next={next}
      errorCode={errorCode}
      lede={next ? "Sign in to continue." : "Welcome back."}
    />
  );
}

export default function SignInPage(props: PageProps<"/sign-in">) {
  return (
    <div className="site-content max-w-120 py-8 sm:py-16">
      <h1 className="mb-3 text-4xl leading-tight font-bold tracking-tight">
        Sign in
      </h1>
      <Suspense fallback={<p role="status">Loading sign-in form…</p>}>
        <SignInFromUrl {...props} />
      </Suspense>
    </div>
  );
}
