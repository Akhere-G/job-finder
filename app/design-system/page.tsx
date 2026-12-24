import type { Metadata } from "next";
import PrimitiveGallery from "./primitive-gallery";

export const metadata: Metadata = {
  title: "Design system",
  robots: { index: false, follow: false },
};

export default function DesignSystemPage() {
  return (
    <div className="site-content py-8 sm:py-12">
      <h1 className="text-title leading-tight font-extrabold tracking-tight">
        Design system
      </h1>
      <p className="mt-2 text-muted">Every shared primitive in its states.</p>
      <PrimitiveGallery />
    </div>
  );
}
