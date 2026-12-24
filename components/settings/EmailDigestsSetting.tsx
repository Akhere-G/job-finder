"use client";

import ConfirmedSwitch from "@/components/ConfirmedSwitch";
import { saveEmailDigests } from "./digest-requests";

const VERIFY_HINT = "Verify your email address to turn on email digests.";
const DIGEST_HINT =
  "One email a day per search with email alerts on, listing only jobs you have not been sent before.";

type EmailDigestsSettingProps = {
  initialEnabled: boolean;
  emailVerified: boolean;
};

function digestConfirmation(enabled: boolean): string {
  return enabled ? "Email digests are on." : "Email digests are off.";
}

export default function EmailDigestsSetting({
  initialEnabled,
  emailVerified,
}: EmailDigestsSettingProps) {
  const cannotEnable = !emailVerified && !initialEnabled;
  return (
    <ConfirmedSwitch
      label="Email digests"
      hint={cannotEnable ? VERIFY_HINT : DIGEST_HINT}
      initialChecked={initialEnabled}
      disabled={cannotEnable}
      confirmation={digestConfirmation}
      save={saveEmailDigests}
    />
  );
}
