"use client";

import { useState, type ReactNode } from "react";
import {
  Controller,
  useFieldArray,
  useFormContext,
  useWatch,
  type FieldErrors,
} from "react-hook-form";
import FormField from "@/components/FormField";
import TokenInput from "@/components/search/TokenInput";
import { suggestSkills } from "@/lib/domain/skill-suggestions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PageCardSection } from "@/components/ui/page-card";
import { Textarea } from "@/components/ui/textarea";
import { tokensWithDraft } from "@/lib/search/search-field-options";
import { EntryActions, EntryList, EntrySummary } from "./EntryFrame";
import ExperienceSummary from "./ExperienceSummary";
import MonthYearField, { formatMonth } from "./MonthYearField";
import {
  emptyExperience,
  type ExperienceValues,
  type ProfileValues,
} from "./profile-form-values";

const UNTITLED = "Untitled role";

function roleName({ title, company }: ExperienceValues): string {
  const name = title.trim() || UNTITLED;
  const employer = company.trim();
  return employer ? `${name} · ${employer}` : name;
}

function roleDates(experience: ExperienceValues): string {
  const start = formatMonth(experience.startYear, experience.startMonth);
  const end = experience.isCurrent
    ? "now"
    : formatMonth(experience.endYear, experience.endMonth);
  return start && end ? `${start} – ${end}` : start;
}

function hasErrors(errors: FieldErrors<ProfileValues>, index: number) {
  return Boolean(errors.experiences?.[index]);
}

function ExperienceFieldsFor({ index }: { index: number }) {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<ProfileValues>();
  const fieldErrors = errors.experiences?.[index];
  const isCurrent = useWatch({
    control,
    name: `experiences.${index}.isCurrent`,
  });
  const prefix = `experiences.${index}` as const;

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id={`${prefix}.title`}
          label="Job title"
          error={fieldErrors?.title?.message}
        >
          {(props) => <Input {...register(`${prefix}.title`)} {...props} />}
        </FormField>
        <FormField
          id={`${prefix}.company`}
          label="Company (optional)"
          error={fieldErrors?.company?.message}
        >
          {(props) => <Input {...register(`${prefix}.company`)} {...props} />}
        </FormField>
      </div>
      <FormField
        id={`${prefix}.description`}
        label="What you did (optional)"
        error={fieldErrors?.description?.message}
      >
        {(props) => (
          <Textarea {...register(`${prefix}.description`)} {...props} />
        )}
      </FormField>
      <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
        <MonthYearField
          id={`${prefix}.startMonth`}
          legend="Start"
          month={register(`${prefix}.startMonth`)}
          year={register(`${prefix}.startYear`)}
          error={fieldErrors?.startMonth?.message}
        />
        {!isCurrent && (
          <MonthYearField
            id={`${prefix}.endMonth`}
            legend="End"
            month={register(`${prefix}.endMonth`)}
            year={register(`${prefix}.endYear`)}
            error={fieldErrors?.endMonth?.message}
          />
        )}
      </div>
      <label className="flex min-h-11 items-center gap-2.5 font-semibold">
        <Checkbox {...register(`${prefix}.isCurrent`)} />I work here now
      </label>
      <Controller
        name={`${prefix}.skills`}
        control={control}
        render={({ field, fieldState }) => (
          <FormField
            id={field.name}
            label="Skills used in this role"
            error={fieldState.error?.message}
          >
            {(props) => (
              <TokenInput
                {...field}
                {...props}
                item="skill"
                preserveCase
                suggest={suggestSkills}
              />
            )}
          </FormField>
        )}
      />
    </div>
  );
}

export default function ExperienceList({ lede }: { lede?: ReactNode } = {}) {
  const {
    control,
    formState: { errors },
  } = useFormContext<ProfileValues>();
  const { fields, append, remove } = useFieldArray({
    control,
    name: "experiences",
  });
  const experiences = useWatch({ control, name: "experiences" });
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());

  function toggle(id: string) {
    const next = new Set(openIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setOpenIds(next);
  }

  function addRole() {
    append(emptyExperience());
  }

  return (
    <PageCardSection
      heading="Experience"
      lede={lede}
      action={
        <Button type="button" size="sm" variant="secondary" onClick={addRole}>
          Add experience
        </Button>
      }
    >
      <ExperienceSummary />
      <EntryList>
        {fields.map((field, index) => {
          const experience = experiences[index] ?? emptyExperience();
          const name = roleName(experience);
          const isOpen =
            openIds.has(field.id) ||
            hasErrors(errors, index) ||
            !experience.title.trim();
          return (
            <li key={field.id} className="grid gap-3">
              <EntrySummary
                heading={name}
                meta={roleDates(experience)}
                description={isOpen ? "" : experience.description}
                skills={isOpen ? [] : tokensWithDraft(experience.skills)}
              />
              {isOpen && <ExperienceFieldsFor index={index} />}
              <EntryActions
                name={name}
                isOpen={isOpen}
                onToggle={() => toggle(field.id)}
                onRemove={() => remove(index)}
              />
            </li>
          );
        })}
      </EntryList>
    </PageCardSection>
  );
}
