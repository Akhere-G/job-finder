"use client";

import { useState } from "react";
import {
  useFieldArray,
  useFormContext,
  type FieldErrors,
} from "react-hook-form";
import FormField from "@/components/FormField";
import type { FieldProblem } from "@/components/search/ErrorSummary";
import { Button } from "@/components/ui/button";
import {
  FieldDescription,
  FieldError,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MAX_ROLES } from "@/lib/search/criteria";
import type { SearchRoleValues } from "@/lib/search/search-query";

type RoleRowsValues = { roles: SearchRoleValues[] };

const ROLES_ID = "roles";
const EMPTY_ROLE: SearchRoleValues = { title: "", years: "" };

function roleFieldId(
  index: number,
  field: keyof SearchRoleValues,
  idPrefix = ROLES_ID,
) {
  return `${idPrefix}-${index}-${field}`;
}

function roleLabel(index: number) {
  return `Role ${index + 1}`;
}

function yearsLabel(index: number) {
  return `Years of experience for role ${index + 1}`;
}

function rolesLeft(count: number) {
  return count === 1 ? "1 role left." : `${count} roles left.`;
}

function rolesMessage(errors: FieldErrors<RoleRowsValues>["roles"]) {
  return errors?.message ?? errors?.root?.message;
}

export function roleProblems(
  errors: FieldErrors<RoleRowsValues>["roles"],
): FieldProblem[] {
  const problems: FieldProblem[] = [];
  const message = rolesMessage(errors);
  if (message) {
    problems.push({ id: roleFieldId(0, "title"), label: "Roles", message });
  }
  if (!Array.isArray(errors)) return problems;
  errors.forEach((row, index) => {
    const title = row?.title?.message;
    const years = row?.years?.message;
    if (title) {
      problems.push({
        id: roleFieldId(index, "title"),
        label: roleLabel(index),
        message: title,
      });
    }
    if (years) {
      problems.push({
        id: roleFieldId(index, "years"),
        label: yearsLabel(index),
        message: years,
      });
    }
  });
  return problems;
}

export default function RoleRows({
  idPrefix = ROLES_ID,
}: {
  idPrefix?: string;
}) {
  const hintId = `${idPrefix}-hint`;
  const errorId = `${idPrefix}-error`;
  const limitId = `${idPrefix}-limit`;
  const {
    control,
    register,
    setFocus,
    formState: { errors },
  } = useFormContext<RoleRowsValues>();
  const { fields, append, remove } = useFieldArray({ control, name: "roles" });
  const [announcement, setAnnouncement] = useState("");
  const message = rolesMessage(errors.roles);
  const atLimit = fields.length >= MAX_ROLES;
  const describedBy = [hintId, message && errorId].filter(Boolean).join(" ");

  function addRole() {
    const index = fields.length;
    append(EMPTY_ROLE, { focusName: `roles.${index}.title` });
    setAnnouncement(`${roleLabel(index)} added.`);
  }

  function removeRole(index: number) {
    remove(index);
    setFocus(`roles.${Math.max(index - 1, 0)}.title`);
    setAnnouncement(
      `${roleLabel(index)} removed. ${rolesLeft(fields.length - 1)}`,
    );
  }

  return (
    <FieldSet
      id={idPrefix}
      aria-describedby={describedBy}
      className="min-w-0 gap-3"
    >
      <FieldLegend variant="label" className="mb-0 font-semibold leading-snug">
        Roles
      </FieldLegend>
      <FieldDescription id={hintId}>
        Add up to five roles. Years of experience is optional.
      </FieldDescription>
      {message && (
        <FieldError id={errorId} role={undefined}>
          {message}
        </FieldError>
      )}
      {fields.map((field, index) => {
        const rowErrors = errors.roles?.[index];
        return (
          <div
            key={field.id}
            className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-start"
          >
            <FormField
              id={roleFieldId(index, "title", idPrefix)}
              label="Role"
              error={rowErrors?.title?.message}
            >
              {(props) => (
                <Input
                  {...register(`roles.${index}.title`)}
                  {...props}
                  aria-label={roleLabel(index)}
                  autoComplete="off"
                />
              )}
            </FormField>
            <FormField
              id={roleFieldId(index, "years", idPrefix)}
              label="Years of experience"
              error={rowErrors?.years?.message}
            >
              {(props) => (
                <Input
                  {...register(`roles.${index}.years`)}
                  {...props}
                  aria-label={yearsLabel(index)}
                  inputMode="numeric"
                />
              )}
            </FormField>
            {fields.length > 1 && (
              <Button
                type="button"
                variant="quiet"
                className="justify-self-start sm:mt-6.5"
                aria-label={`Remove role ${index + 1}`}
                onClick={() => removeRole(index)}
              >
                Remove
              </Button>
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="secondary"
          disabled={atLimit}
          aria-describedby={atLimit ? limitId : undefined}
          onClick={addRole}
        >
          Add another role
        </Button>
        {atLimit && (
          <p id={limitId} className="text-sm text-muted">
            You can add up to five roles.
          </p>
        )}
      </div>
      <span className="sr-only" role="status">
        {announcement}
      </span>
    </FieldSet>
  );
}
