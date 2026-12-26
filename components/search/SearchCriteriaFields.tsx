import Link from "next/link";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import FormField from "@/components/FormField";
import SearchSelect from "@/components/search/SearchSelect";
import TokenInput from "@/components/search/TokenInput";
import { Input } from "@/components/ui/input";
import { suggestRoles } from "@/lib/domain/role-suggestions";
import { MAX_ROLES } from "@/lib/search/criteria";
import {
  locationLabels,
  salaryCurrencyLabels,
  salaryPeriodLabels,
  workModeLabels,
} from "@/lib/search/search-field-options";
import type { SearchFormValues } from "./search-form-values";

const ROLES_HINT = `Choose from the list or type your own, then press Enter. Add up to ${MAX_ROLES} roles.`;

export default function SearchCriteriaFields({
  experienceNote = null,
}: {
  experienceNote?: string | null;
}) {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<SearchFormValues>();
  const salaryEntered = useWatch({ control, name: "minSalary" }).trim() !== "";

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
              description={ROLES_HINT}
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
      <SearchSelect
        registration={register("workMode")}
        label="Work mode"
        options={workModeLabels}
        error={errors.workMode?.message}
      />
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
