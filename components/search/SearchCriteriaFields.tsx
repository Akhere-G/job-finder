import Link from "next/link";
import { Controller, useFormContext } from "react-hook-form";
import FormField from "@/components/FormField";
import SearchSelect from "@/components/search/SearchSelect";
import TokenInput from "@/components/search/TokenInput";
import { ToggleGroup, type ToggleOption } from "@/components/ui/toggle-group";
import { suggestRoles } from "@/lib/domain/role-suggestions";
import { suggestSkills } from "@/lib/domain/skill-suggestions";
import {
  CUSTOM_SALARY,
  SALARY_FLOORS,
  salaryChoiceLabel,
  type SalaryValues,
} from "@/lib/search/salary-floors";
import { locationLabels } from "@/lib/search/search-field-options";
import type { SearchFormValues } from "./search-form-values";

const WORK_MODE_OPTIONS: readonly ToggleOption[] = [
  { value: "unspecified", label: "Any", hiddenLabel: "work mode" },
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "in-office", label: "In office" },
];

function salaryOptions(custom: SalaryValues): ToggleOption[] {
  const options: ToggleOption[] = [
    { value: "", label: "Any", hiddenLabel: "salary" },
  ];
  for (const floor of SALARY_FLOORS) {
    const values = {
      minSalary: String(floor),
      salaryPeriod: "year",
      salaryCurrency: "GBP",
    };
    options.push({ value: String(floor), label: salaryChoiceLabel(values) });
  }
  if (custom.minSalary.trim()) {
    options.push({ value: CUSTOM_SALARY, label: salaryChoiceLabel(custom) });
  }
  return options;
}

export default function SearchCriteriaFields({
  experienceNote = null,
}: {
  experienceNote?: string | null;
}) {
  const {
    control,
    register,
    getValues,
    formState: { errors, defaultValues },
  } = useFormContext<SearchFormValues>();
  const showsCustomSalary = defaultValues?.salary === CUSTOM_SALARY;
  const custom: SalaryValues = {
    minSalary: showsCustomSalary ? getValues("minSalary") : "",
    salaryPeriod: getValues("salaryPeriod"),
    salaryCurrency: getValues("salaryCurrency"),
  };

  return (
    <>
      <div className="grid gap-2">
        <Controller
          name="roles"
          control={control}
          render={({ field, fieldState }) => (
            <FormField
              id={field.name}
              label="Roles you're looking for"
              error={fieldState.error?.message}
            >
              {(props) => (
                <TokenInput
                  {...field}
                  {...props}
                  item="role"
                  preserveCase
                  suggest={suggestRoles}
                />
              )}
            </FormField>
          )}
        />
        {experienceNote && (
          <p className="text-sm text-muted">
            {experienceNote}{" "}
            <Link
              href="/profile"
              className="font-semibold text-foreground underline underline-offset-4"
            >
              Edit profile
            </Link>
          </p>
        )}
      </div>
      <SearchSelect
        registration={register("location")}
        label="Location"
        options={locationLabels}
        error={errors.location?.message}
      />
      <ToggleGroup
        legend="Work mode"
        name="workMode"
        registration={register("workMode")}
        options={WORK_MODE_OPTIONS}
        error={errors.workMode?.message}
      />
      <ToggleGroup
        legend="Minimum salary"
        name="salary"
        registration={register("salary")}
        options={salaryOptions(custom)}
        error={errors.salary?.message}
      />
      <Controller
        name="skills"
        control={control}
        render={({ field, fieldState }) => (
          <FormField
            id={field.name}
            label="Skills (optional)"
            error={fieldState.error?.message}
          >
            {(props) => (
              <TokenInput {...field} {...props} suggest={suggestSkills} />
            )}
          </FormField>
        )}
      />
    </>
  );
}
