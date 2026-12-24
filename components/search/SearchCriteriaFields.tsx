import { Controller, useFormContext, useWatch } from "react-hook-form";
import FormField from "@/components/FormField";
import SearchSelect from "@/components/search/SearchSelect";
import TokenInput from "@/components/search/TokenInput";
import { Input } from "@/components/ui/input";
import {
  locationLabels,
  salaryCurrencyLabels,
  salaryPeriodLabels,
  seniorityOptions,
  workModeLabels,
} from "@/lib/search/search-field-options";
import type { SearchFormValues } from "./search-form-values";

export default function SearchCriteriaFields() {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<SearchFormValues>();
  const salaryEntered = useWatch({ control, name: "minSalary" }).trim() !== "";

  return (
    <>
      <Controller
        name="roles"
        control={control}
        render={({ field, fieldState }) => (
          <FormField
            id={field.name}
            label="Roles"
            description="Enter a job title, then press Enter or choose Add role. Add up to five roles."
            error={fieldState.error?.message}
          >
            {(props) => (
              <TokenInput {...field} {...props} aria-required="true" />
            )}
          </FormField>
        )}
      />
      <SearchSelect
        registration={register("location")}
        label="Location"
        options={locationLabels}
        error={errors.location?.message}
      />
      <SearchSelect
        registration={register("workMode")}
        label="Work mode"
        options={workModeLabels}
        error={errors.workMode?.message}
      />
      <SearchSelect
        registration={register("seniority")}
        label="Level (optional)"
        options={seniorityOptions}
        error={errors.seniority?.message}
        required={false}
      />
      <FormField
        id="yearsExperience"
        label="Years of experience (optional)"
        error={errors.yearsExperience?.message}
      >
        {(props) => (
          <Input
            {...register("yearsExperience")}
            {...props}
            inputMode="numeric"
          />
        )}
      </FormField>
      <FormField
        id="minSalary"
        label="Minimum salary (optional)"
        error={errors.minSalary?.message}
      >
        {(props) => (
          <Input {...register("minSalary")} {...props} inputMode="numeric" />
        )}
      </FormField>
      {salaryEntered && (
        <div className="grid gap-3 border-s-2 border-border ps-3 sm:grid-cols-2">
          <SearchSelect
            registration={register("salaryPeriod")}
            label="Salary period"
            options={salaryPeriodLabels}
            error={errors.salaryPeriod?.message}
          />
          <SearchSelect
            registration={register("salaryCurrency")}
            label="Currency"
            options={salaryCurrencyLabels}
            error={errors.salaryCurrency?.message}
          />
        </div>
      )}
      <Controller
        name="skills"
        control={control}
        render={({ field, fieldState }) => (
          <FormField
            id={field.name}
            label="Skills (optional)"
            description="Enter a skill, then press Enter or choose Add skill. Add up to 15 skills."
            error={fieldState.error?.message}
          >
            {(props) => <TokenInput {...field} {...props} />}
          </FormField>
        )}
      />
    </>
  );
}
