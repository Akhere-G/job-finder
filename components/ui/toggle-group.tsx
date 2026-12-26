import type { UseFormRegisterReturn } from "react-hook-form";
import { cn } from "cn";

type ToggleOption = { value: string; label: string; hiddenLabel?: string };

type ToggleGroupProps = {
  legend: string;
  name: string;
  options: readonly ToggleOption[];
  registration?: UseFormRegisterReturn;
  defaultValue?: string;
  error?: string;
  className?: string;
};

const OPTION_CLASS =
  "inline-flex min-h-11 cursor-pointer items-center rounded-full border border-divider bg-surface px-4 text-sm font-semibold hover:bg-primary-wash has-checked:border-primary-border has-checked:bg-primary-wash has-focus-visible:ring-3 has-focus-visible:ring-focus/40";

function ToggleGroup({
  legend,
  name,
  options,
  registration,
  defaultValue,
  error,
  className,
}: ToggleGroupProps) {
  const errorId = `${name}-error`;

  return (
    <fieldset
      data-slot="toggle-group"
      aria-describedby={error ? errorId : undefined}
      className={cn("grid min-w-0 gap-1.5", className)}
    >
      <legend className="mb-1.5 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option, index) => (
          <label key={option.value} className={OPTION_CLASS}>
            <input
              type="radio"
              className="sr-only"
              id={index === 0 ? name : undefined}
              value={option.value}
              {...(registration ?? {
                name,
                defaultChecked: option.value === defaultValue,
              })}
            />
            {option.label}
            {option.hiddenLabel ? (
              <>
                {" "}
                <span className="sr-only">{option.hiddenLabel}</span>
              </>
            ) : null}
          </label>
        ))}
      </div>
      {error ? (
        <p id={errorId} className="text-sm text-error">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

export { ToggleGroup, type ToggleOption };
