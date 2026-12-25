export function pluralYears(years: number): string {
  return `${years} ${years === 1 ? "year" : "years"}`;
}
