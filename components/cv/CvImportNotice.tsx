import Link from "next/link";

export function CvImportNotice() {
  return (
    <p className="text-sm text-muted-foreground">
      We read your CV once to suggest search criteria. It is not stored, and
      only the criteria you confirm are saved.{" "}
      <Link href="/privacy#cv-import" className="underline underline-offset-4">
        How we handle your CV
      </Link>
    </p>
  );
}
