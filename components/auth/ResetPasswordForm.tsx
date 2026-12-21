"use client";

import Link from "next/link";
import { useId, useRef, useState, type Ref } from "react";
import { useForm } from "react-hook-form";
import FormField from "@/components/FormField";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";
import { requestAuth, requestFailureMessage } from "./auth-request";
import { resetPasswordResolver, type ResetPasswordValues } from "./auth-values";
import AuthHeading from "./AuthHeading";
import AuthPanel from "./AuthPanel";
import PasswordInput from "./PasswordInput";
import SubmitButton from "./SubmitButton";
import TextLink from "./TextLink";
import { useFocusOnChange } from "./useFocusOnChange";

const INVALID_TOKEN_CODE = "INVALID_TOKEN";

type Outcome = "changed" | "expired" | null;

function ExpiredPanel({ headingRef }: { headingRef: Ref<HTMLHeadingElement> }) {
  return (
    <>
      <AuthHeading title="This link has expired" headingRef={headingRef} />
      <AuthPanel>
        <p>
          This reset link has expired or has already been used. Request a new
          one to carry on.
        </p>
        <Button
          asChild
          className="w-full border-(--primary-border) px-6 font-semibold"
        >
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </AuthPanel>
      <p className="mt-4 text-sm text-muted">
        <TextLink href="/sign-in">Back to sign in</TextLink>
      </p>
    </>
  );
}

export default function ResetPasswordForm({
  token,
  hasLinkError,
}: {
  token: string | null;
  hasLinkError: boolean;
}) {
  const formId = useId();
  const inFlight = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const isLinkUnusable = !token || hasLinkError;
  const view = isLinkUnusable ? "expired" : (outcome ?? "form");
  const headingRef = useFocusOnChange(view);
  const {
    register,
    handleSubmit,
    clearErrors,
    reset,
    formState: { errors },
  } = useForm<ResetPasswordValues>({
    defaultValues: { newPassword: "" },
    resolver: resetPasswordResolver,
    reValidateMode: "onSubmit",
  });

  async function saveNewPassword({ newPassword }: ResetPasswordValues) {
    if (inFlight.current || !token) return;
    inFlight.current = true;
    setIsSaving(true);
    setBanner(null);

    const failure = await requestAuth((fetchOptions) =>
      authClient.resetPassword({ newPassword, token, fetchOptions }),
    );

    inFlight.current = false;
    setIsSaving(false);
    if (failure?.code === INVALID_TOKEN_CODE) return setOutcome("expired");
    if (failure) return setBanner(requestFailureMessage(failure));
    reset();
    setOutcome("changed");
  }

  if (view === "expired") return <ExpiredPanel headingRef={headingRef} />;

  if (view === "changed") {
    return (
      <>
        <AuthHeading title="Password changed" headingRef={headingRef} />
        <AuthPanel isSuccess>
          <p>
            Your password has been changed. We’ve signed you out on other
            devices.
          </p>
          <Button
            asChild
            className="w-full border-(--primary-border) px-6 font-semibold"
          >
            <Link href="/sign-in">Sign in</Link>
          </Button>
        </AuthPanel>
      </>
    );
  }

  const passwordField = register("newPassword", {
    onChange: () => clearErrors("newPassword"),
  });

  return (
    <>
      <AuthHeading
        title="Set a new password"
        lede="Choose a password you don’t use anywhere else."
        headingRef={headingRef}
      />
      <form
        method="post"
        noValidate
        className="grid gap-5 rounded-2xl border border-divider bg-surface p-4 sm:p-8"
        onSubmit={(event) =>
          handleSubmit(saveNewPassword, () => setBanner(null))(event)
        }
      >
        <div role="alert" className="sr-only">
          {errors.newPassword?.message}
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
          id={`${formId}-password`}
          label="New password"
          description="Use 8 to 128 characters."
          error={errors.newPassword?.message}
        >
          {(props) => (
            <PasswordInput
              {...passwordField}
              {...props}
              aria-invalid={errors.newPassword ? true : undefined}
              autoComplete="new-password"
              readOnly={isSaving}
            />
          )}
        </FormField>
        <SubmitButton
          label="Set new password"
          busyLabel="Saving…"
          isBusy={isSaving}
        />
      </form>
      <p className="mt-4 text-sm text-muted">
        <TextLink href="/sign-in">Back to sign in</TextLink>
      </p>
    </>
  );
}
