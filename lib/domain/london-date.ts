const LONDON_TIME_ZONE = "Europe/London";
const DAILY_EXECUTION_PREFIX = "daily-";

const londonDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: LONDON_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function londonDate(instant: Date): string {
  return londonDateFormat.format(instant);
}

export function dailyExecutionName(runDate: string): string {
  return `${DAILY_EXECUTION_PREFIX}${runDate}`;
}
