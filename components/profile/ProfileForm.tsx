"use client";

import { useState, type FormEvent } from "react";
import { FormProvider, useForm } from "react-hook-form";
import SubmitButton from "@/components/auth/SubmitButton";
import { PageCard } from "@/components/ui/page-card";
import type { CvSuggestion } from "@/lib/domain/normalise-cv-suggestion";
import { applyCvSuggestion } from "./apply-cv-suggestion";
import CvUploadRow from "./CvUploadRow";
import ExperienceList from "./ExperienceList";
import ProfileFormAlerts from "./ProfileFormAlerts";
import {
  LookingForSection,
  OtherSkillsSection,
  useHomeTownOptions,
} from "./ProfileSections";
import { CompanyPreferencesSection } from "./CompanyPreferencesSection";
import ProjectList from "./ProjectList";
import { toFormValues, type ProfileValues } from "./profile-form-values";
import type { StoredProfile } from "./profile-requests";
import { useProfileSave } from "./use-profile-save";

const SAVE_LABEL = "Save profile";
const SAVED_MESSAGE = "Profile saved";
const RERUN_HINT = "Saving finds today's jobs again.";

export default function ProfileForm({
  initial,
  onReload,
  cvImportEnabled = false,
}: {
  initial: StoredProfile | null;
  onReload: () => void;
  cvImportEnabled?: boolean;
}) {
  const [savedMessage, setSavedMessage] = useState("");
  const homeTowns = useHomeTownOptions();
  const form = useForm<ProfileValues>({
    defaultValues: toFormValues(initial),
  });
  const saving = useProfileSave({ form, initial, homeTowns });

  function fillFromCv(suggestion: CvSuggestion) {
    setSavedMessage("");
    form.reset(applyCvSuggestion(form.getValues(), suggestion), {
      keepDefaultValues: true,
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavedMessage("");
    const { result } = await saving.save();
    if (result === "saved") setSavedMessage(SAVED_MESSAGE);
  }

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={save} className="grid gap-4">
        <ProfileFormAlerts {...saving} onReload={onReload} />
        <PageCard>
          {cvImportEnabled ? <CvUploadRow onSuggestion={fillFromCv} /> : null}
          <LookingForSection homeTowns={homeTowns} />
          <ExperienceList />
          <ProjectList />
          <OtherSkillsSection />
          <CompanyPreferencesSection />
          <div className="mt-9 flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
            <p className="text-sm text-muted">{RERUN_HINT}</p>
            <div className="w-full sm:w-auto">
              <SubmitButton
                label={SAVE_LABEL}
                busyLabel={SAVE_LABEL}
                isBusy={saving.isBusy}
              />
            </div>
            <p role="status" className="w-full text-right text-sm text-muted">
              {savedMessage}
            </p>
          </div>
        </PageCard>
      </form>
    </FormProvider>
  );
}
