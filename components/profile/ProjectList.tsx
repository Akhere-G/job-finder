"use client";

import { useState, type ReactNode } from "react";
import {
  Controller,
  useFieldArray,
  useFormContext,
  useWatch,
} from "react-hook-form";
import FormField from "@/components/FormField";
import TokenInput from "@/components/search/TokenInput";
import { suggestSkills } from "@/lib/domain/skill-suggestions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageCardSection } from "@/components/ui/page-card";
import { Textarea } from "@/components/ui/textarea";
import { tokensWithDraft } from "@/lib/search/search-field-options";
import { EntryActions, EntryList, EntrySummary } from "./EntryFrame";
import { emptyProject, type ProfileValues } from "./profile-form-values";

const UNTITLED = "Untitled project";

function ProjectFieldsFor({ index }: { index: number }) {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<ProfileValues>();
  const fieldErrors = errors.projects?.[index];
  const prefix = `projects.${index}` as const;

  return (
    <div className="grid gap-4">
      <FormField
        id={`${prefix}.name`}
        label="Project name"
        error={fieldErrors?.name?.message}
      >
        {(props) => <Input {...register(`${prefix}.name`)} {...props} />}
      </FormField>
      <FormField
        id={`${prefix}.description`}
        label="What it is (optional)"
        error={fieldErrors?.description?.message}
      >
        {(props) => (
          <Textarea {...register(`${prefix}.description`)} {...props} />
        )}
      </FormField>
      <Controller
        name={`${prefix}.skills`}
        control={control}
        render={({ field, fieldState }) => (
          <FormField
            id={field.name}
            label="Skills used in this project"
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

const PROJECTS_LEDE =
  "Side projects, open source or course work. Their skills help a match but don't add years or raise your level.";

export default function ProjectList({ lede }: { lede?: ReactNode } = {}) {
  const {
    control,
    formState: { errors },
  } = useFormContext<ProfileValues>();
  const { fields, append, remove } = useFieldArray({
    control,
    name: "projects",
  });
  const projects = useWatch({ control, name: "projects" });
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());

  function toggle(id: string) {
    const next = new Set(openIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setOpenIds(next);
  }

  return (
    <PageCardSection
      heading="Projects"
      lede={
        <>
          {lede ? <>{lede} </> : null}
          {PROJECTS_LEDE}
        </>
      }
      action={
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => append(emptyProject())}
        >
          Add project
        </Button>
      }
    >
      <EntryList>
        {fields.map((field, index) => {
          const project = projects[index] ?? emptyProject();
          const name = project.name.trim() || UNTITLED;
          const isOpen =
            openIds.has(field.id) ||
            Boolean(errors.projects?.[index]) ||
            !project.name.trim();
          return (
            <li key={field.id} className="grid gap-3">
              <EntrySummary
                heading={name}
                description={isOpen ? "" : project.description}
                skills={isOpen ? [] : tokensWithDraft(project.skills)}
              />
              {isOpen && <ProjectFieldsFor index={index} />}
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
