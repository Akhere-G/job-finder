"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  FormProvider,
  useForm,
  type Resolver,
  type ResolverResult,
  type SubmitHandler,
} from "react-hook-form";
import FormField from "@/components/FormField";
import SearchCriteriaFields from "@/components/search/SearchCriteriaFields";
import {
  toFormDefaults,
  validateCriteriaValues,
  type SearchFormValues,
} from "@/components/search/search-form-values";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FieldDetail } from "@/lib/api/respond";
import { MAX_SAVED_SEARCH_NAME_LENGTH } from "@/lib/domain/default-saved-search-name";
import type { SearchCriteria } from "@/lib/search/criteria";
import type { SearchValues } from "@/lib/search/search-query";
import { postSavedSearch } from "@/components/onboarding/onboarding-requests";
import { updateSavedSearch } from "./search-requests";

type EditorValues = SearchFormValues & { name: string };
type EditorSubmission = { name: string; criteria: SearchCriteria };

type SavedSearchEditorProps = { initialValues: SearchValues } & (
  | { mode: "create" }
  | {
      mode: "edit";
      searchId: string;
      initialName: string;
      criteriaVersion: number;
    }
);

const NAME_REQUIRED = "Enter a name.";
const NAME_TOO_LONG = `The name must be ${MAX_SAVED_SEARCH_NAME_LENGTH} characters or fewer.`;
const SAVE_FAILED_MESSAGE =
  "We couldn’t save this search. Your entries are kept here. Try again.";
const CONFLICT_MESSAGE =
  "This search was changed somewhere else. Reload to see the latest version.";
const CRITERIA_PREFIX = "criteria.";
const NO_VERSION = 0;

function editorDefaults(name: string, values: SearchValues): EditorValues {
  return { ...toFormDefaults(values), name };
}

function nameError(name: string, isNameRequired: boolean) {
  if (isNameRequired && name === "") {
    return { type: "required", message: NAME_REQUIRED };
  }
  if (name.length > MAX_SAVED_SEARCH_NAME_LENGTH) {
    return { type: "maxLength", message: NAME_TOO_LONG };
  }
  return null;
}

function resolverFor(
  isNameRequired: boolean,
): Resolver<EditorValues, unknown, EditorSubmission> {
  return (values): ResolverResult<EditorValues, EditorSubmission> => {
    const name = values.name.trim();
    const criteria = validateCriteriaValues(values);
    const problem = nameError(name, isNameRequired);
    if (criteria.success && !problem) {
      return { values: { name, criteria: criteria.criteria }, errors: {} };
    }
    const errors: Record<string, { type: string; message: string }> = {};
    if (!criteria.success) Object.assign(errors, criteria.errors);
    if (problem) errors.name = problem;
    return { values: {}, errors };
  };
}

function runMessage(runStatus: string | null): string {
  if (runStatus === "complete") return "Saved. Your results are updated.";
  if (runStatus === "failed") return "Saved, but the new run couldn’t finish.";
  if (runStatus) return "Saved. Your results are being updated.";
  return "Saved.";
}

function fieldFromDetail(detail: FieldDetail): keyof EditorValues | null {
  const field = detail.field.startsWith(CRITERIA_PREFIX)
    ? detail.field.slice(CRITERIA_PREFIX.length)
    : detail.field;
  const name = field.split(/[.[]/)[0];
  const known = [
    "name",
    "roles",
    "location",
    "workMode",
    "yearsExperience",
    "minSalary",
    "salaryPeriod",
    "salaryCurrency",
    "skills",
  ] as const;
  return known.find((candidate) => candidate === name) ?? null;
}

export function SavedSearchEditor(props: SavedSearchEditorProps) {
  const router = useRouter();
  const isEdit = props.mode === "edit";
  const initialName = props.mode === "edit" ? props.initialName : "";
  const serverVersion =
    props.mode === "edit" ? props.criteriaVersion : NO_VERSION;
  const latestValues = useRef(props.initialValues);
  const [attempt, setAttempt] = useState<{
    fingerprint: string;
    key: string;
  } | null>(null);
  const [savedVersion, setSavedVersion] = useState(NO_VERSION);
  const [conflictVersion, setConflictVersion] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const form = useForm<EditorValues, unknown, EditorSubmission>({
    defaultValues: editorDefaults(initialName, props.initialValues),
    resolver: resolverFor(isEdit),
  });
  const {
    register,
    handleSubmit,
    reset,
    getValues,
    setError,
    formState: { errors, isDirty },
  } = form;
  const version = Math.max(serverVersion, savedVersion);
  const hasConflict = conflictVersion === serverVersion;

  useEffect(() => {
    latestValues.current = props.initialValues;
  });

  useEffect(() => {
    reset(editorDefaults(initialName, latestValues.current));
  }, [reset, initialName, serverVersion]);

  function showServerErrors(details: FieldDetail[]) {
    let shown = false;
    for (const detail of details) {
      const field = fieldFromDetail(detail);
      if (!field) continue;
      setError(field, { type: "server", message: detail.message });
      shown = true;
    }
    if (!shown) setMessage(SAVE_FAILED_MESSAGE);
  }

  function idempotencyKeyFor(body: unknown): string {
    const fingerprint = JSON.stringify(body);
    if (attempt?.fingerprint === fingerprint) return attempt.key;
    const key = crypto.randomUUID();
    setAttempt({ fingerprint, key });
    return key;
  }

  async function create({ name, criteria }: EditorSubmission) {
    const body = { ...(name && { name }), criteria };
    const outcome = await postSavedSearch(idempotencyKeyFor(body), body);
    if (outcome.kind === "created") {
      return router.push(`/searches/${outcome.searchId}`);
    }
    if (outcome.kind === "rejected") return showServerErrors(outcome.details);
    setMessage(SAVE_FAILED_MESSAGE);
  }

  async function edit(searchId: string, { name, criteria }: EditorSubmission) {
    const outcome = await updateSavedSearch(searchId, {
      name,
      criteria,
      expectedCriteriaVersion: version,
    });
    if (outcome.kind === "saved") {
      setSavedVersion(outcome.criteriaVersion ?? version);
      reset(getValues());
      setMessage(runMessage(outcome.runStatus));
      return router.refresh();
    }
    if (outcome.kind === "conflict") return setConflictVersion(serverVersion);
    if (outcome.kind === "rejected") return showServerErrors(outcome.details);
    setMessage(SAVE_FAILED_MESSAGE);
  }

  const submit: SubmitHandler<EditorSubmission> = async (submission) => {
    setIsSaving(true);
    setMessage("");
    if (props.mode === "edit") await edit(props.searchId, submission);
    else await create(submission);
    setIsSaving(false);
  };

  const validationMessages = [
    ...new Set(Object.values(errors).map((error) => error?.message)),
  ]
    .filter(Boolean)
    .join(" ");
  const status = (() => {
    if (isSaving) return "Saving…";
    if (isEdit && isDirty) return "You have unsaved changes.";
    return message;
  })();

  return (
    <FormProvider {...form}>
      <form
        id="edit"
        className="grid gap-5 rounded-2xl border border-divider bg-surface p-4 sm:p-8"
        noValidate
        aria-busy={isSaving}
        onSubmit={handleSubmit(submit)}
      >
        <div role="alert" className="sr-only">
          {validationMessages}
        </div>
        <FormField
          id="name"
          label={isEdit ? "Name" : "Name (optional)"}
          error={errors.name?.message}
        >
          {(fieldProps) => <Input {...register("name")} {...fieldProps} />}
        </FormField>
        <SearchCriteriaFields />
        {hasConflict && (
          <div
            role="alert"
            className="grid gap-2 rounded-lg border border-divider p-3"
          >
            <p>{CONFLICT_MESSAGE}</p>
            <Button
              type="button"
              variant="secondary"
              className="justify-self-start"
              onClick={() => router.refresh()}
            >
              Reload
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button
            type="submit"
            className="border-(--primary-border) px-6 font-semibold"
            disabled={isSaving || (isEdit && !isDirty)}
          >
            {isEdit ? "Save changes" : "Create search"}
          </Button>
          <p role="status" className="text-sm text-muted">
            {status}
          </p>
        </div>
      </form>
    </FormProvider>
  );
}
