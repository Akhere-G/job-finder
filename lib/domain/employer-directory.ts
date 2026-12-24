const employerNameCollator = new Intl.Collator("en-GB", {
  sensitivity: "base",
});

export function toEmployerLastChecked(
  boardChecks: readonly (Date | null)[],
): Date | null {
  let oldest: Date | null = null;
  for (const check of boardChecks) {
    if (check === null) return null;
    if (oldest === null || check < oldest) oldest = check;
  }
  return oldest;
}

export function sortEmployersByName<
  Entry extends { employerId: string; name: string },
>(entries: readonly Entry[]): Entry[] {
  return [...entries].sort(
    (a, b) =>
      employerNameCollator.compare(a.name, b.name) ||
      a.employerId.localeCompare(b.employerId),
  );
}
