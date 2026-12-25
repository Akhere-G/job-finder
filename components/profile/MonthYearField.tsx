import type { UseFormRegisterReturn } from "react-hook-form";
import { FieldError } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
const YEARS_SHOWN = 51;
const MONTH_NUMBER_LENGTH = 2;

function monthValue(index: number): string {
  return String(index + 1).padStart(MONTH_NUMBER_LENGTH, "0");
}

function recentYears(): string[] {
  const thisYear = new Date().getFullYear();
  const years: string[] = [];
  for (let offset = 0; offset < YEARS_SHOWN; offset += 1) {
    years.push(String(thisYear - offset));
  }
  return years;
}

export default function MonthYearField({
  id,
  legend,
  month,
  year,
  error,
}: {
  id: string;
  legend: "Start" | "End";
  month: UseFormRegisterReturn;
  year: UseFormRegisterReturn;
  error?: string;
}) {
  const errorId = `${id}-error`;
  const describedBy = error ? errorId : undefined;
  const invalid = error ? true : undefined;

  return (
    <fieldset className="grid min-w-0 gap-1.5">
      <legend className="mb-1.5 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        <NativeSelect
          {...month}
          id={id}
          aria-label={`${legend} month`}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        >
          <NativeSelectOption value="">Month</NativeSelectOption>
          {MONTH_NAMES.map((name, index) => (
            <NativeSelectOption key={name} value={monthValue(index)}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          {...year}
          aria-label={`${legend} year`}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        >
          <NativeSelectOption value="">Year</NativeSelectOption>
          {recentYears().map((value) => (
            <NativeSelectOption key={value} value={value}>
              {value}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {error && (
        <FieldError id={errorId} role={undefined}>
          {error}
        </FieldError>
      )}
    </fieldset>
  );
}

export function formatMonth(year: string, month: string): string {
  const index = Number(month) - 1;
  const name = MONTH_NAMES[index];
  return name && year ? `${name.slice(0, 3)} ${year}` : "";
}
