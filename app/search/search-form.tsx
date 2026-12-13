"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { flattenError } from "zod";
import { UK_CITIES, UK_NATIONS } from "@/lib/domain/uk-locations";
import type { SearchCriteria } from "@/lib/search/criteria";
import {
  defaultSearchValues,
  parseSearchValues,
  searchHref,
  type SearchValues,
} from "@/lib/search/search-query";
import TokenInput from "./token-input";

type FieldName = keyof SearchValues;
type FieldErrors = Partial<Record<FieldName, string[]>>;

const locationLabels = {
  uk: "Anywhere in the UK",
  ...Object.fromEntries(
    [...UK_NATIONS, ...UK_CITIES].map((place) => [
      place.toLowerCase().replaceAll(" ", "-"),
      place,
    ]),
  ),
};

const workModeLabels = {
  unspecified: "No preference",
  remote: "Remote",
  hybrid: "Hybrid",
  "in-office": "In-office",
} satisfies Record<SearchCriteria["workMode"], string>;

const salaryPeriodLabels = {
  year: "Per year",
  day: "Per day",
  hour: "Per hour",
} satisfies Record<NonNullable<SearchCriteria["salaryPeriod"]>, string>;

const salaryCurrencyLabels = {
  GBP: "GBP (£)",
  EUR: "EUR (€)",
  USD: "USD ($)",
} satisfies Record<NonNullable<SearchCriteria["salaryCurrency"]>, string>;

const hints = {
  roles:
    "Enter a job title, then press Enter or choose Add role. Add up to five roles.",
  skills:
    "Enter a skill, then press Enter or choose Add skill. Add up to 15 skills.",
};

function Options({ labels }: { labels: Record<string, string> }) {
  return Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
}

export default function SearchForm({
  initialValues = defaultSearchValues,
}: {
  initialValues?: SearchValues;
}) {
  const router = useRouter();
  const [roles, setRoles] = useState(initialValues.roles);
  const [skills, setSkills] = useState(initialValues.skills);
  const [minSalary, setMinSalary] = useState(initialValues.minSalary);
  const [salaryPeriod, setSalaryPeriod] = useState(initialValues.salaryPeriod);
  const [salaryCurrency, setSalaryCurrency] = useState(
    initialValues.salaryCurrency,
  );
  const [errors, setErrors] = useState<FieldErrors>({});

  function clearError(name: string) {
    const field = name as FieldName;
    if (errors[field])
      setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function fieldProps(name: FieldName, hasHint = false) {
    const descriptions = [
      hasHint && `${name}-hint`,
      errors[name] && `${name}-error`,
    ];
    return {
      id: name,
      name,
      "aria-invalid": errors[name] ? true : undefined,
      "aria-describedby": descriptions.filter(Boolean).join(" ") || undefined,
    };
  }

  function field(
    name: FieldName,
    label: string,
    control: ReactNode,
    hint?: string,
  ) {
    return (
      <div className="search-form__field">
        <label htmlFor={name}>{label}</label>
        {hint && <p id={`${name}-hint`}>{hint}</p>}
        {control}
        {errors[name] && (
          <p id={`${name}-error`} className="search-form__error">
            {[...new Set(errors[name])].join(" ")}
          </p>
        )}
      </div>
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: FieldName) => String(form.get(name) ?? "");
    const roleDraft = read("roles").trim();
    const skillDraft = read("skills").trim();
    const result = parseSearchValues({
      roles: roleDraft ? [...roles, roleDraft] : roles,
      location: read("location"),
      workMode: read("workMode"),
      yearsExperience: read("yearsExperience"),
      minSalary: read("minSalary"),
      salaryPeriod: read("salaryPeriod"),
      salaryCurrency: read("salaryCurrency"),
      skills: skillDraft ? [...skills, skillDraft] : skills,
    });

    if (!result.success) {
      setErrors(flattenError(result.error).fieldErrors);
      return;
    }

    setErrors({});
    router.push(searchHref("/jobs", result.data));
  }

  function reset() {
    setRoles(initialValues.roles);
    setSkills(initialValues.skills);
    setMinSalary(initialValues.minSalary);
    setSalaryPeriod(initialValues.salaryPeriod);
    setSalaryCurrency(initialValues.salaryCurrency);
    setErrors({});
  }

  const salaryEntered = minSalary.trim() !== "";
  const messages = [
    ...new Set(Object.values(errors).flatMap((error) => error ?? [])),
  ];

  return (
    <form
      className="search-form"
      noValidate
      onSubmit={submit}
      onReset={reset}
      onChange={(event) => {
        if (
          event.target instanceof HTMLInputElement ||
          event.target instanceof HTMLSelectElement
        ) {
          clearError(event.target.name);
        }
      }}
    >
      <div role="alert" className="sr-only">
        {messages.join(" ")}
      </div>

      {field(
        "roles",
        "Roles",
        <TokenInput
          {...fieldProps("roles", true)}
          name="roles"
          tokens={roles}
          aria-required="true"
          onTokensChange={(tokens) => {
            setRoles(tokens);
            clearError("roles");
          }}
        />,
        hints.roles,
      )}
      {field(
        "location",
        "Location",
        <select
          {...fieldProps("location")}
          defaultValue={initialValues.location}
          required
        >
          <Options labels={locationLabels} />
        </select>,
      )}
      {field(
        "workMode",
        "Work mode",
        <select
          {...fieldProps("workMode")}
          defaultValue={initialValues.workMode}
          required
        >
          <Options labels={workModeLabels} />
        </select>,
      )}
      {field(
        "yearsExperience",
        "Years of experience (optional)",
        <input
          {...fieldProps("yearsExperience")}
          inputMode="numeric"
          defaultValue={initialValues.yearsExperience}
        />,
      )}
      {field(
        "minSalary",
        "Minimum salary (optional)",
        <input
          {...fieldProps("minSalary")}
          inputMode="numeric"
          value={minSalary}
          onChange={(event) => setMinSalary(event.target.value)}
        />,
      )}
      {salaryEntered && (
        <div className="search-form__salary-options">
          {field(
            "salaryPeriod",
            "Salary period",
            <select
              {...fieldProps("salaryPeriod")}
              value={salaryPeriod}
              onChange={(event) => setSalaryPeriod(event.target.value)}
              required
            >
              <Options labels={salaryPeriodLabels} />
            </select>,
          )}
          {field(
            "salaryCurrency",
            "Currency",
            <select
              {...fieldProps("salaryCurrency")}
              value={salaryCurrency}
              onChange={(event) => setSalaryCurrency(event.target.value)}
              required
            >
              <Options labels={salaryCurrencyLabels} />
            </select>,
          )}
        </div>
      )}
      {field(
        "skills",
        "Skills (optional)",
        <TokenInput
          {...fieldProps("skills", true)}
          name="skills"
          tokens={skills}
          onTokensChange={(tokens) => {
            setSkills(tokens);
            clearError("skills");
          }}
        />,
        hints.skills,
      )}
      <div className="search-form__actions">
        <button type="submit">Show jobs</button>
        <button type="reset">Reset</button>
      </div>
    </form>
  );
}
