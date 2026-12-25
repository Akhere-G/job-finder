"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import {
  ErrorSummary,
  type FieldProblem,
} from "@/components/search/ErrorSummary";
import { roleProblems } from "@/components/search/RoleRows";
import SearchCriteriaFields from "@/components/search/SearchCriteriaFields";
import {
  resolveSearchForm,
  toFormDefaults,
  type SearchFormValues,
} from "@/components/search/search-form-values";
import { Button } from "@/components/ui/button";
import {
  defaultSearchValues,
  searchHref,
  type SearchValues,
} from "@/lib/search/search-query";

const FIELD_LABELS = {
  roles: "Roles",
  location: "Location",
  workMode: "Work mode",
  seniority: "Level",
  minSalary: "Minimum salary",
  salaryPeriod: "Salary period",
  salaryCurrency: "Currency",
  skills: "Skills",
} satisfies Record<keyof SearchFormValues, string>;

const FIELD_ORDER: (keyof SearchFormValues)[] = [
  "roles",
  "location",
  "workMode",
  "seniority",
  "minSalary",
  "salaryPeriod",
  "salaryCurrency",
  "skills",
];

export default function SearchForm({
  initialValues = defaultSearchValues,
  canResetToProfile = false,
}: {
  initialValues?: SearchValues;
  canResetToProfile?: boolean;
}) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const defaultValues = toFormDefaults(initialValues);
  const form = useForm({
    defaultValues,
    resolver: resolveSearchForm,
    shouldFocusError: false,
  });
  const {
    handleSubmit,
    reset,
    formState: { errors },
  } = form;
  const problems: FieldProblem[] = [];
  for (const field of FIELD_ORDER) {
    if (field === "roles") {
      problems.push(...roleProblems(errors.roles));
      continue;
    }
    const message = errors[field]?.message;
    if (message) {
      problems.push({ id: field, label: FIELD_LABELS[field], message });
    }
  }

  return (
    <FormProvider {...form}>
      <form
        aria-label="Search criteria"
        className="grid content-start gap-5"
        noValidate
        onSubmit={handleSubmit(
          (criteria) => router.push(searchHref("/search", criteria)),
          () => setAttempt((count) => count + 1),
        )}
        onReset={(event) => {
          event.preventDefault();
          reset(defaultValues);
        }}
      >
        <ErrorSummary problems={problems} attempt={attempt} />
        <SearchCriteriaFields />
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Button type="submit">
            Search
            <ArrowRight aria-hidden="true" />
          </Button>
          <div className="flex flex-wrap items-center gap-3">
            {canResetToProfile ? (
              <Link
                href="/search"
                className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
              >
                Reset to my profile
              </Link>
            ) : (
              <Button type="reset" variant="quiet">
                Reset
              </Button>
            )}
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center text-sm text-muted underline underline-offset-4 hover:text-foreground"
            >
              Privacy notice
            </Link>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}
