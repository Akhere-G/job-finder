"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import FormField from "@/components/FormField";
import ModalDialog from "@/components/ui/modal-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clearOnboardingDraft } from "@/lib/accounts/onboarding-draft";
import { authClient } from "@/lib/auth/client";

const ACCOUNT_DELETED_PATH = "/account-deleted";
const SIGN_IN_AGAIN_PATH = `/sign-in?next=${encodeURIComponent("/settings")}`;

const DELETED_ITEMS = [
  "Your profile",
  "Your saved searches, their runs and their matches",
  "Your applications and saved jobs",
  "Your sign-in details and sessions",
  "Your activity history",
];

type Failure = "none" | "wrong-password" | "session-expired" | "failed";

const FAILURE_MESSAGES: Record<Exclude<Failure, "none">, string> = {
  "wrong-password": "That password isn’t right. Try again.",
  "session-expired":
    "For your security, sign in again before deleting your account.",
  failed: "Couldn’t delete your account. Try again.",
};

function failureFor(code: string | undefined): Failure {
  if (code === "INVALID_PASSWORD") return "wrong-password";
  if (code === "SESSION_EXPIRED") return "session-expired";
  return "failed";
}

async function requestDeletion(password: string | undefined) {
  try {
    const { error } = await authClient.deleteUser(password ? { password } : {});
    return error ? failureFor(error.code) : "none";
  } catch {
    return "failed";
  }
}

export default function DeleteAccountSection({
  hasPassword,
}: {
  hasPassword: boolean;
}) {
  const router = useRouter();
  const fieldId = useId();
  const openerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [failure, setFailure] = useState<Failure>("none");
  const [isDeleting, setIsDeleting] = useState(false);

  function close() {
    if (isDeleting) return;
    setIsOpen(false);
    setPassword("");
    setPasswordError("");
    setFailure("none");
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (hasPassword && !password) {
      setPasswordError("Enter your password to confirm.");
      return;
    }

    setPasswordError("");
    setFailure("none");
    setIsDeleting(true);
    const outcome = await requestDeletion(hasPassword ? password : undefined);
    if (outcome !== "none") {
      setIsDeleting(false);
      setFailure(outcome);
      return;
    }
    clearOnboardingDraft();
    router.replace(ACCOUNT_DELETED_PATH);
  }

  return (
    <section aria-labelledby="delete-account-heading" className="grid gap-4">
      <h2
        id="delete-account-heading"
        className="text-section leading-tight font-extrabold tracking-[-0.02em]"
      >
        Delete account
      </h2>
      <p className="max-w-prose text-muted">
        Delete your BuzzScout account and the data we hold about you.
      </p>
      <div>
        <Button
          ref={openerRef}
          type="button"
          variant="danger"
          onClick={() => setIsOpen(true)}
        >
          Delete account
        </Button>
      </div>

      {isOpen && (
        <ModalDialog
          title="Delete your account?"
          onClose={close}
          returnFocusRef={openerRef}
        >
          <form className="grid gap-4" onSubmit={confirm} noValidate>
            <p>Deleting your account removes:</p>
            <ul className="grid list-disc gap-1 pl-5" role="list">
              {DELETED_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="font-semibold">This cannot be undone.</p>
            {hasPassword && (
              <FormField id={fieldId} label="Password" error={passwordError}>
                {(controlProps) => (
                  <Input
                    {...controlProps}
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                )}
              </FormField>
            )}
            {failure !== "none" && (
              <p role="alert" className="text-sm text-error">
                {FAILURE_MESSAGES[failure]}{" "}
                {failure === "session-expired" && (
                  <Link
                    href={SIGN_IN_AGAIN_PATH}
                    className="font-semibold underline underline-offset-4"
                  >
                    Sign in again
                  </Link>
                )}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={isDeleting}
                onClick={close}
              >
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={isDeleting}>
                Delete my account
              </Button>
            </div>
          </form>
        </ModalDialog>
      )}
    </section>
  );
}
