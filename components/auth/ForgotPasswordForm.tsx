"use client";

import { useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import FormField from "@/components/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { requestAuth, requestFailureMessage } from "./auth-request";
import {
  forgotPasswordResolver,
  type ForgotPasswordValues,
} from "./auth-values";
import AuthHeading from "./AuthHeading";
import AuthPanel from "./AuthPanel";
import SubmitButton from "./SubmitButton";
import TextLink from "./TextLink";
import { useFocusOnChange } from "./useFocusOnChange";

const RESET_PASSWORD_PATH = "/reset-password";

export default function ForgotPasswordForm() {
  const formId = useId();
  const inFlight = useRef(false);
  const [isSending, setIsSending] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const headingRef = useFocusOnChange(sentTo === null ? "form" : "sent");
  const {
    register,
    handleSubmit,
    clearErrors,
    formState: { errors },
  } = useForm<ForgotPasswordValues>({
    defaultValues: { email: "" },
    resolver: forgotPasswordResolver,
    reValidateMode: "onSubmit",
  });

  async function requestResetLink({ email }: ForgotPasswordValues) {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsSending(true);
    setBanner(null);

    const failure = await requestAuth((fetchOptions) =>
      authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}${RESET_PASSWORD_PATH}`,
        fetchOptions,
      }),
    );

    inFlight.current = false;
    setIsSending(false);
    if (failure) return setBanner(requestFailureMessage(failure));
    setSentTo(email);
  }

  if (sentTo !== null) {
    return (
      <>
        <AuthHeading title="Check your email" headingRef={headingRef} />
        <AuthPanel isSuccess>
          <div className="grid gap-2">
            <p className="wrap-anywhere">
              If an account exists for <strong>{sentTo}</strong>, we’ve sent a
              link to reset its password. The link works once and expires in 1
              hour.
            </p>
            <p className="text-sm text-muted">
              Nothing there? Check your spam folder. If you signed up with
              Google, you don’t have a password to reset. Continue with Google
              on the sign-in page instead.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            className="w-full font-semibold"
            onClick={() => setSentTo(null)}
          >
            Use a different email
          </Button>
        </AuthPanel>
        <p className="mt-4 text-sm text-muted">
          <TextLink href="/sign-in">Back to sign in</TextLink>
        </p>
      </>
    );
  }

  const emailField = register("email", {
    onChange: () => clearErrors("email"),
  });

  return (
    <>
      <AuthHeading
        title="Reset your password"
        lede="Enter the email address you signed up with."
        headingRef={headingRef}
      />
      <form
        method="post"
        noValidate
        className="grid gap-5 rounded-2xl border border-divider bg-surface p-4 sm:p-8"
        onSubmit={(event) =>
          handleSubmit(requestResetLink, () => setBanner(null))(event)
        }
      >
        <div role="alert" className="sr-only">
          {errors.email?.message}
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
          description="We’ll send a reset link to this address if it has an account."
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
              readOnly={isSending}
            />
          )}
        </FormField>
        <SubmitButton
          label="Send reset link"
          busyLabel="Sending…"
          isBusy={isSending}
        />
      </form>
      <p className="mt-4 text-sm text-muted">
        <TextLink href="/sign-in">Back to sign in</TextLink>
      </p>
    </>
  );
}
