import type { Metadata } from "next";
import { redirect } from "next/navigation";
import SignedInPage from "@/components/SignedInPage";
import ProfileSetup from "@/components/profile/ProfileSetup";
import { db } from "@/db/client";
import { hasProfile } from "@/lib/accounts/has-profile";
import { config } from "@/lib/config";

const PROFILE_PATH = "/profile";

export const metadata: Metadata = {
  title: "Set up your profile",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function SetupForPerson({ userId }: { userId: string }) {
  if (await hasProfile(db, userId)) redirect(PROFILE_PATH);
  return <ProfileSetup cvImportEnabled={config.CV_IMPORT_ENABLED} />;
}

export default function ProfileSetupPage() {
  return (
    <SignedInPage
      path="/profile/setup"
      title="Tell us once, get jobs every day"
    >
      {(user) => (
        <div className="max-w-5xl">
          <SetupForPerson userId={user.id} />
        </div>
      )}
    </SignedInPage>
  );
}
