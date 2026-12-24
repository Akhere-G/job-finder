"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState, useSyncExternalStore } from "react";
import FormField from "@/components/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import type { SearchCriteria } from "@/lib/search/criteria";
import { refineFields, refineTarget } from "@/lib/search/refine-results";
import type { ResultView } from "@/lib/search/result-view";
import {
  locationLabels,
  salaryCurrencyLabels,
  salaryPeriodLabels,
  seniorityOptions,
  workModeLabels,
} from "@/lib/search/search-field-options";
import { criteriaToSearchValues, searchHref } from "@/lib/search/search-query";

type RefineValues = {
  location: string;
  workMode: string;
  seniority: string;
  minSalary: string;
  salaryPeriod: string;
  salaryCurrency: string;
};

type SelectName = Exclude<keyof RefineValues, "minSalary">;

function refineValues(criteria: SearchCriteria): RefineValues {
  const values = criteriaToSearchValues(criteria);
  return {
    location: values.location,
    workMode: values.workMode,
    seniority: values.seniority,
    minSalary: values.minSalary,
    salaryPeriod: values.salaryPeriod,
    salaryCurrency: values.salaryCurrency,
  };
}

const subscribe = () => () => {};

export function RefineResultsForm({
  criteria,
  view,
  idPrefix,
}: {
  criteria: SearchCriteria;
  view: ResultView;
  idPrefix: string;
}) {
  const router = useRouter();
  const scripted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const source = searchHref("/jobs", criteria);
  const [state, setState] = useState({
    source,
    values: refineValues(criteria),
    errors: {} as Record<string, string>,
  });
  if (state.source !== source) {
    setState({ source, values: refineValues(criteria), errors: {} });
  }
  const { values, errors } = state;
  const salaryEntered = values.minSalary.trim() !== "";

  function apply(next: RefineValues) {
    const params = new URLSearchParams(refineFields(criteria, view));
    for (const [name, value] of Object.entries(next)) params.set(name, value);
    const target = refineTarget(params, view);
    if (!target.success) {
      setState({ source, values: next, errors: target.errors });
      return;
    }
    setState({ source, values: next, errors: {} });
    router.push(target.href, { scroll: false });
  }

  function choose(name: SelectName, value: string) {
    apply({ ...values, [name]: value });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    apply(values);
  }

  function select(
    name: SelectName,
    label: string,
    options: Record<string, string>,
  ) {
    return (
      <FormField id={`${idPrefix}-${name}`} label={label} error={errors[name]}>
        {(props) => (
          <NativeSelect
            {...props}
            name={name}
            value={values[name]}
            onChange={(event) => choose(name, event.currentTarget.value)}
            className="w-full"
          >
            {Object.entries(options).map(([value, text]) => (
              <NativeSelectOption key={value} value={value}>
                {text}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </FormField>
    );
  }

  return (
    <form
      method="get"
      action="/jobs"
      aria-label="Refine results"
      className="grid gap-3"
      onSubmit={submit}
      noValidate
    >
      {refineFields(criteria, view).map(([name, value], index) => (
        <input
          key={`${name}-${index}`}
          type="hidden"
          name={name}
          value={value}
        />
      ))}
      {select("location", "Location", locationLabels)}
      {select("workMode", "Work mode", workModeLabels)}
      {select("seniority", "Level (optional)", seniorityOptions)}
      <FormField
        id={`${idPrefix}-minSalary`}
        label="Minimum salary (optional)"
        error={errors.minSalary}
      >
        {(props) => (
          <Input
            {...props}
            name="minSalary"
            inputMode="numeric"
            value={values.minSalary}
            onChange={(event) => {
              const minSalary = event.currentTarget.value;
              setState({ source, values: { ...values, minSalary }, errors });
            }}
          />
        )}
      </FormField>
      {(!scripted || salaryEntered) && (
        <div className="grid gap-3 border-s-2 border-border ps-3">
          {select("salaryPeriod", "Salary period", salaryPeriodLabels)}
          {select("salaryCurrency", "Currency", salaryCurrencyLabels)}
        </div>
      )}
      <Button
        type="submit"
        variant="secondary"
        size="sm"
        className="justify-self-start"
      >
        Update results
      </Button>
    </form>
  );
}
