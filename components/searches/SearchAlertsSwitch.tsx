"use client";

import ConfirmedSwitch from "@/components/ConfirmedSwitch";
import { saveSearchAlerts } from "./search-requests";

const ALERTS_HINT =
  "Sends a daily email with new jobs for this search while email digests are on in Settings.";

type SearchAlertsSwitchProps = {
  searchId: string;
  initialEnabled: boolean;
};

function alertsConfirmation(enabled: boolean): string {
  return enabled
    ? "Email alerts are on for this search."
    : "Email alerts are off for this search.";
}

export default function SearchAlertsSwitch({
  searchId,
  initialEnabled,
}: SearchAlertsSwitchProps) {
  return (
    <ConfirmedSwitch
      label="Email me new matches"
      hint={ALERTS_HINT}
      initialChecked={initialEnabled}
      confirmation={alertsConfirmation}
      save={(enabled) => saveSearchAlerts(searchId, enabled)}
    />
  );
}
