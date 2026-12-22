export type ProductEvent =
  | "sign_up"
  | "onboarding_completed"
  | "search_saved"
  | "application_status_changed";

export function logProductEvent(event: ProductEvent, userId: string): void {
  console.info(JSON.stringify({ event, userId }));
}
