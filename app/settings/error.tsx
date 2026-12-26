"use client";

import PageLoadError from "@/components/PageLoadError";

export default function SettingsError({ retry }: { retry: () => void }) {
  return (
    <PageLoadError
      pageTitle="Settings"
      title="We couldn’t load your settings"
      retry={retry}
    />
  );
}
