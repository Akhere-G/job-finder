"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useForm } from "react-hook-form";
import FormField from "@/components/FormField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError, FieldSeparator } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ONBOARDING_DRAFT_KEY } from "@/lib/accounts/onboarding-draft";
import { authClient } from "@/lib/auth/client";
import { authRedirectPath } from "@/lib/domain/auth-redirect";
import {
  googleErrorMessage,
  requestAuth,
  requestFailureMessage,
  type AuthFailure,
} from "./auth-request";
import {
  AGE_REQUIRED_MESSAGE,
  authResolver,
  type AuthMode,
  type AuthValues,
} from "./auth-values";
import AuthSuccess from "./AuthSuccess";
import GoogleButton from "./GoogleButton";
import PasswordInput from "./PasswordInput";
import TextLink from "./TextLink";

const UNAUTHORISED = 401;
const EXISTING_USER_CODE_PREFIX = "USER_ALREADY_EXISTS";

const screens = {
  "sign-up": {
    submit: "Create account",
    busy: "Creating account…",
    passwordAutoComplete: "new-password",
    passwordHint: "Use 8 to 128 characters.",
    siblingPrompt: "Already have an account?",
    siblingLabel: "Sign in",
    siblingPath: "/sign-in",
  },
  "sign-in": {
    submit: "Sign in",
    busy: "Signing in…",
    passwordAutoComplete: "current-password",
    passwordHint: undefined,
    siblingPrompt: "New to BuzzScout?",
    siblingLabel: "Create an account",
    siblingPath: "/sign-up",
  },
};

function withNext(path: string, next: string | null) {
  return next ? `${path}?${new URLSearchParams({ next })}` : path;
}

function hasOnboardingDraft() {
  try {
    return localStorage.getItem(ONBOARDING_DRAFT_KEY) !== null;
  } catch {
    return false;
  }
}

function SentenceLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="py-3.5 whitespace-nowrap text-foreground underline underline-offset-4"
    >
      {children}
    </Link>
  );
}

export default function AuthForm({
  mode,
  next,
  errorCode,
  lede,
}: {
  mode: AuthMode;
  next: string | null;
  errorCode: string | null;
  lede?: string;
}) {
  const screen = screens[mode];
  const router = useRouter();
  const formId = useId();
  const inFlight = useRef(false);
  const [pending, setPending] = useState<"email" | "google" | null>(null);
  const [banner, setBanner] = useState<ReactNode>(() =>
    googleErrorMessage(errorCode),
  );
  const [success, setSuccess] = useState<{
    email: string;
    destination: string;
  } | null>(null);
  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    setError,
    setFocus,
    clearErrors,
    reset,
    formState: { errors },
  } = useForm<AuthValues>({
    defaultValues: { email: "", password: "", isOver16: false },
    resolver: authResolver(mode),
    reValidateMode: "onSubmit",
  });

  useEffect(() => {
    function releaseAfterBackNavigation(event: PageTransitionEvent) {
      if (event.persisted) endRequest();
    }

    window.addEventListener("pageshow", releaseAfterBackNavigation);
    return () =>
      window.removeEventListener("pageshow", releaseAfterBackNavigation);
  }, []);

  useLayoutEffect(() => {
    if (!success) return;
    return () => {
      endRequest();
      setSuccess(null);
      reset();
    };
  }, [success, reset]);

  function startRequest(kind: "email" | "google") {
    inFlight.current = true;
    setPending(kind);
    setBanner(null);
  }

  function endRequest() {
    inFlight.current = false;
    setPending(null);
  }

  function showSignInRejected() {
    setValue("password", "");
    setError("password", { type: "rejected" }, { shouldFocus: true });
    setBanner(
      <>
        Email or password is incorrect. Check them and try again, or{" "}
        <SentenceLink href="/forgot-password">reset your password</SentenceLink>
        .
      </>,
    );
  }

  function showEmailUsed() {
    setFocus("email");
    setBanner(
      <>
        We couldn’t create an account with those details. If you already have
        one,{" "}
        <SentenceLink href={withNext("/sign-in", next)}>sign in</SentenceLink>{" "}
        or{" "}
        <SentenceLink href="/forgot-password">reset your password</SentenceLink>
        .
      </>,
    );
  }

  function showFailure(failure: AuthFailure) {
    endRequest();
    if (mode === "sign-in" && failure.status === UNAUTHORISED) {
      return showSignInRejected();
    }
    if (failure.code?.startsWith(EXISTING_USER_CODE_PREFIX)) {
      return showEmailUsed();
    }
    setBanner(requestFailureMessage(failure));
  }

  async function submitCredentials({ email, password }: AuthValues) {
    if (inFlight.current) return;
    startRequest("email");

    const failure = await requestAuth((fetchOptions) =>
      mode === "sign-up"
        ? authClient.signUp.email({
            email,
            password,
            name: "",
            fetchOptions,
          })
        : authClient.signIn.email({ email, password, fetchOptions }),
    );
    if (failure) return showFailure(failure);

    const destination = authRedirectPath(next, hasOnboardingDraft());
    setSuccess({ email, destination });
    router.replace(destination);
  }

  async function continueWithGoogle() {
    if (inFlight.current) return;
    if (mode === "sign-up" && !getValues("isOver16")) {
      setError(
        "isOver16",
        { type: "validation", message: AGE_REQUIRED_MESSAGE },
        { shouldFocus: true },
      );
      return;
    }
    startRequest("google");

    const failure = await requestAuth((fetchOptions) =>
      authClient.signIn.social({
        provider: "google",
        callbackURL: authRedirectPath(next, hasOnboardingDraft()),
        errorCallbackURL: withNext(`/${mode}`, next),
        requestSignUp: mode === "sign-up" ? true : undefined,
        fetchOptions,
      }),
    );
    if (failure) showFailure(failure);
  }

  if (success) return <AuthSuccess mode={mode} {...success} />;

  const isPending = pending !== null;
  const isSubmitting = pending === "email";
  const ageId = `${formId}-age`;
  const ageErrorId = `${ageId}-error`;
  const emailField = register("email", {
    onChange: () => clearErrors("email"),
  });
  const passwordField = register("password", {
    onChange: () => clearErrors("password"),
  });
  const ageField = register("isOver16", {
    onChange: () => clearErrors("isOver16"),
  });
  const messages = [
    errors.email?.message,
    errors.password?.message,
    errors.isOver16?.message,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      {lede && <p className="mb-7 text-muted">{lede}</p>}
      <form
        method="post"
        noValidate
        className="grid gap-5 rounded-2xl border border-divider bg-surface p-4 sm:p-8"
        onSubmit={(event) =>
          handleSubmit(submitCredentials, () => setBanner(null))(event)
        }
      >
        <div role="alert" className="sr-only">
          {messages}
        </div>
        {banner && (
          <div
            role="alert"
            className="rounded-md border border-s-4 border-divider border-s-destructive p-3 text-sm leading-6"
          >
            {banner}
          </div>
        )}

        <FormField
          id={`${formId}-email`}
          label="Email address"
          error={errors.email?.message}
        >
          {(props) => (
            <Input
              {...emailField}
              {...props}
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              readOnly={isPending}
            />
          )}
        </FormField>

        <div className="grid gap-1">
          <FormField
            id={`${formId}-password`}
            label="Password"
            description={screen.passwordHint}
            error={errors.password?.message}
          >
            {(props) => (
              <PasswordInput
                {...passwordField}
                {...props}
                aria-invalid={errors.password ? true : undefined}
                autoComplete={screen.passwordAutoComplete}
                readOnly={isPending}
              />
            )}
          </FormField>
          {mode === "sign-in" && (
            <div className="flex justify-end text-sm">
              <TextLink href="/forgot-password">Forgot your password?</TextLink>
            </div>
          )}
        </div>

        {mode === "sign-up" && (
          <div className="grid gap-1.5">
            <div className="flex items-start gap-3">
              <Checkbox
                {...ageField}
                id={ageId}
                className="mt-2.5"
                aria-invalid={errors.isOver16 ? true : undefined}
                aria-describedby={errors.isOver16 ? ageErrorId : undefined}
              />
              <label
                htmlFor={ageId}
                className="min-w-0 py-2.5 text-sm leading-6"
              >
                I confirm I am 16 or over.{" "}
                <Link
                  href="/privacy"
                  target="_blank"
                  className="py-3.5 whitespace-nowrap underline underline-offset-4"
                >
                  Privacy notice{" "}
                  <span className="sr-only">(opens in a new tab)</span>
                </Link>
              </label>
            </div>
            {errors.isOver16 && (
              <FieldError id={ageErrorId} role={undefined}>
                {errors.isOver16.message}
              </FieldError>
            )}
          </div>
        )}

        <Button
          type="submit"
          className="w-full border-(--primary-border) px-6 font-semibold aria-disabled:pointer-events-none aria-disabled:opacity-50"
          aria-disabled={isPending || undefined}
          aria-busy={isSubmitting || undefined}
        >
          {isSubmitting && (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          )}
          {isSubmitting ? screen.busy : screen.submit}
        </Button>
        <FieldSeparator className="*:data-[slot=field-separator-content]:bg-surface *:data-[slot=separator]:bg-divider">
          or
        </FieldSeparator>
        <GoogleButton
          aria-disabled={isPending || undefined}
          onClick={continueWithGoogle}
        />
      </form>
      <p className="mt-4 flex flex-wrap items-center gap-x-1 text-sm text-muted">
        {screen.siblingPrompt}{" "}
        <TextLink href={withNext(screen.siblingPath, next)}>
          {screen.siblingLabel}
        </TextLink>
      </p>
    </>
  );
}
