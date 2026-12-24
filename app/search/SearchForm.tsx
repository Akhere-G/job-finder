"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormProvider, useForm } from "react-hook-form";
import SearchCriteriaFields from "@/components/search/SearchCriteriaFields";
import {
  resolveSearchForm,
  toFormDefaults,
} from "@/components/search/search-form-values";
import { Button } from "@/components/ui/button";
import {
  defaultSearchValues,
  searchHref,
  type SearchValues,
} from "@/lib/search/search-query";

export default function SearchForm({
  initialValues = defaultSearchValues,
}: {
  initialValues?: SearchValues;
}) {
  const router = useRouter();
  const defaultValues = toFormDefaults(initialValues);
  const form = useForm({
    defaultValues,
    resolver: resolveSearchForm,
  });
  const {
    handleSubmit,
    reset,
    formState: { errors },
  } = form;
  const messages = [
    ...new Set(Object.values(errors).map((error) => error.message)),
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <FormProvider {...form}>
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

        <SearchCriteriaFields />
        <div className="flex flex-wrap gap-2 pt-2">
          <Button
            type="submit"
            className="border-(--primary-border) px-6 font-semibold"
          >
            Show jobs
          </Button>
          <Button type="reset" variant="secondary" className="font-semibold">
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
    </FormProvider>
  );
}
