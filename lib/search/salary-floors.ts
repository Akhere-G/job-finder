export const SALARY_FLOORS = [30000, 40000, 50000, 60000, 80000, 100000];
export const CUSTOM_SALARY = "custom";

const FLOOR_PERIOD = "year";
const FLOOR_CURRENCY = "GBP";
const THOUSAND = 1000;

const CURRENCY_SYMBOLS: Record<string, string> = {
  GBP: "£",
  EUR: "€",
  USD: "$",
};

const PERIOD_SUFFIXES: Record<string, string> = {
  year: "",
  day: " a day",
  hour: " an hour",
};

export type SalaryValues = {
  minSalary: string;
  salaryPeriod: string;
  salaryCurrency: string;
};

function wholeAmount(value: string): number | null {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) && Number(trimmed) > 0 ? Number(trimmed) : null;
}

export function salaryChoice(values: SalaryValues): string {
  const amount = wholeAmount(values.minSalary);
  if (amount === null) return "";
  const isFloor =
    SALARY_FLOORS.includes(amount) &&
    values.salaryPeriod === FLOOR_PERIOD &&
    values.salaryCurrency === FLOOR_CURRENCY;
  return isFloor ? String(amount) : CUSTOM_SALARY;
}

export function salaryFromChoice(
  choice: string,
  custom: SalaryValues,
): SalaryValues {
  if (choice === CUSTOM_SALARY) return custom;
  return {
    minSalary: choice,
    salaryPeriod: FLOOR_PERIOD,
    salaryCurrency: FLOOR_CURRENCY,
  };
}

function amountText(amount: number, period: string): string {
  if (period === FLOOR_PERIOD && amount % THOUSAND === 0) {
    return `${amount / THOUSAND}k`;
  }
  return amount.toLocaleString("en-GB");
}

export function salaryChoiceLabel(values: SalaryValues): string {
  const amount = wholeAmount(values.minSalary) ?? 0;
  const symbol = CURRENCY_SYMBOLS[values.salaryCurrency] ?? "";
  const suffix = PERIOD_SUFFIXES[values.salaryPeriod] ?? "";
  return `${symbol}${amountText(amount, values.salaryPeriod)}+${suffix}`;
}
