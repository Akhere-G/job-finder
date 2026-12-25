import { ErrorSummary } from "@/components/search/ErrorSummary";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import type { FormFieldError } from "./profile-field-errors";

export default function ProfileFormAlerts({
  problems,
  attempt,
  alertMessage,
  hasConflict,
  onReload,
}: {
  problems: readonly FormFieldError[];
  attempt: number;
  alertMessage: string;
  hasConflict: boolean;
  onReload: () => void;
}) {
  return (
    <>
      <ErrorSummary
        purpose="to save your profile"
        attempt={attempt}
        problems={problems.map((problem) => ({
          id: problem.name,
          label: problem.label,
          message: problem.message,
        }))}
      />
      {alertMessage && (
        <Banner
          tone="error"
          role="alert"
          actions={
            hasConflict ? (
              <Button type="button" size="sm" onClick={onReload}>
                Reload
              </Button>
            ) : null
          }
        >
          <p>{alertMessage}</p>
        </Banner>
      )}
    </>
  );
}
