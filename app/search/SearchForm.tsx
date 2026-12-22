"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch, type Resolver } from "react-hook-form";
import { flattenError } from "zod";
import FormField from "@/components/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import SearchSelect from "@/components/search/SearchSelect";
import type { SearchCriteria } from "@/lib/search/criteria";
import {
  locationLabels,
  salaryCurrencyLabels,
  salaryPeriodLabels,
  tokensWithDraft,
  workModeLabels,
} from "@/lib/search/search-field-options";
import {
  defaultSearchValues,
  parseSearchValues,
  searchHref,
  type SearchValues,
} from "@/lib/search/search-query";
import TokenInput, { type TokenValue } from "@/components/search/TokenInput";

type SearchFormValues = Omit<SearchValues, "roles" | "skills"> & {
  roles: TokenValue;
  skills: TokenValue;
};

const resolveSearchForm: Resolver<
  SearchFormValues,
  unknown,
  SearchCriteria
> = ({ roles, skills, ...values }) => {
  const result = parseSearchValues({
    ...values,
    roles: tokensWithDraft(roles),
    skills: tokensWithDraft(skills),
  });
  if (result.success) return { values: result.data, errors: {} };

  const { fieldErrors } = flattenError(result.error);
  return {
    values: {},
    errors: Object.fromEntries(
      Object.entries(fieldErrors).map(([name, messages]) => [
        name,
        { type: "validation", message: [...new Set(messages)].join(" ") },
      ]),
    ),
  };
};

export default function SearchForm({
  initialValues = defaultSearchValues,
}: {
  initialValues?: SearchValues;
}) {
  const router = useRouter();
  const defaultValues = {
    ...initialValues,
    roles: { tokens: initialValues.roles, draft: "" },
    skills: { tokens: initialValues.skills, draft: "" },
  };
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues,
    resolver: resolveSearchForm,
  });
  const salaryEntered = useWatch({ control, name: "minSalary" }).trim() !== "";
  const messages = [
    ...new Set(Object.values(errors).map((error) => error.message)),
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <form
      className="grid gap-5 rounded-2xl border border-divider bg-surface p-4 sm:p-8"
      noValidate
      onSubmit={handleSubmit((criteria) =>
        router.push(searchHref("/jobs", criteria)),
      )}
      onReset={(event) => {
        event.preventDefault();
        reset(defaultValues);
      }}
    >
      <div role="alert" className="sr-only">
        {messages}
      </div>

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
      <div className="flex flex-wrap gap-2 pt-2">
        <Button
          type="submit"
          className="border-(--primary-border) px-6 font-semibold"
        >
          Show jobs
        </Button>
        <Button type="reset" variant="outline" className="font-semibold">
          Reset
        </Button>
        <Link
          href="/privacy"
          className="inline-flex min-h-11 items-center rounded-md px-2.5 text-sm text-muted underline underline-offset-4 hover:text-foreground sm:ms-auto"
        >
          Privacy notice
        </Link>
      </div>
    </form>
  );
}
