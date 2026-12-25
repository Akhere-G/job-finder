import type { Metadata } from "next";
import SignedInPage from "@/components/SignedInPage";
import ProfileEditor from "@/components/profile/ProfileEditor";

export const metadata: Metadata = {
  title: "Profile",
  robots: { index: false, follow: false },
};

export default function ProfilePage() {
  return (
    <SignedInPage path="/profile" title="Profile">
      <div className="max-w-3xl">
        <ProfileEditor />
      </div>
    </SignedInPage>
  );
}
