"use client";

import { useState, type ReactNode } from "react";
import FormField from "@/components/FormField";
import { Badge, ExampleTag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import ModalDialog from "@/components/ui/modal-dialog";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { ReasonChips } from "@/components/ui/reason-chips";
import { SectionRow } from "@/components/ui/section-row";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { UndoToast } from "@/components/ui/toast";
import { Token } from "@/components/ui/token";

const BUTTON_VARIANTS = [
  { variant: "primary", label: "Primary" },
  { variant: "secondary", label: "Secondary" },
  { variant: "ghost", label: "Ghost" },
  { variant: "quiet", label: "Quiet" },
  { variant: "danger", label: "Danger" },
] as const;

const INITIAL_SKILLS = ["TypeScript", "React"];

const SAMPLE_REASONS = ["Title matches Backend", "Remote in the UK"];

function Actions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2.5">{children}</div>;
}

function ButtonExamples() {
  return (
    <div className="grid gap-3">
      <Actions>
        {BUTTON_VARIANTS.map(({ variant, label }) => (
          <Button key={variant} type="button" variant={variant}>
            {label}
          </Button>
        ))}
      </Actions>
      <Actions>
        <Button type="button" size="sm">
          Small
        </Button>
        <Button type="button" disabled>
          Disabled
        </Button>
        <Button type="button" variant="secondary" aria-disabled="true">
          Not available
        </Button>
      </Actions>
    </div>
  );
}

function FieldExamples() {
  return (
    <div className="grid max-w-xl gap-5">
      <FormField id="gallery-role" label="Role">
        {(props) => <Input {...props} defaultValue="Backend Engineer" />}
      </FormField>
      <FormField
        id="gallery-city"
        label="City"
        error="Enter a UK city or region."
      >
        {(props) => <Input {...props} defaultValue="Paris" />}
      </FormField>
      <FormField id="gallery-disabled" label="Employer">
        {(props) => <Input {...props} disabled defaultValue="Monzo" />}
      </FormField>
      <FormField id="gallery-work-mode" label="Work mode">
        {(props) => (
          <NativeSelect {...props} className="w-full" defaultValue="remote">
            <NativeSelectOption value="remote">Remote</NativeSelectOption>
            <NativeSelectOption value="hybrid">Hybrid</NativeSelectOption>
            <NativeSelectOption value="in-office">In office</NativeSelectOption>
          </NativeSelect>
        )}
      </FormField>
      <FormField id="gallery-summary" label="Summary">
        {(props) => <Textarea {...props} />}
      </FormField>
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5">
        <Checkbox defaultChecked />
        Visa sponsorship
      </label>
    </div>
  );
}

function TokenExamples() {
  const [skills, setSkills] = useState(INITIAL_SKILLS);

  function remove(skill: string) {
    setSkills((current) => current.filter((item) => item !== skill));
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-1.5">
        {skills.map((skill) => (
          <Token key={skill} label={skill} onRemove={() => remove(skill)} />
        ))}
      </div>
      {skills.length < INITIAL_SKILLS.length ? (
        <Actions>
          <Button
            type="button"
            variant="quiet"
            onClick={() => setSkills(INITIAL_SKILLS)}
          >
            Restore skills
          </Button>
        </Actions>
      ) : null}
    </div>
  );
}

function BadgeExamples() {
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <Badge>New</Badge>
        <Badge tone="sage">Applied</Badge>
        <Badge tone="grey">Paused</Badge>
        <Badge tone="red">Role closed</Badge>
        <Badge tone="outline">Archived</Badge>
        <ExampleTag />
      </div>
      <ReasonChips reasons={SAMPLE_REASONS} />
    </div>
  );
}

function DialogExample() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Actions>
        <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
          Open dialog
        </Button>
      </Actions>
      {open ? (
        <ModalDialog title="Delete this search?" onClose={() => setOpen(false)}>
          <p>Its runs and matches are deleted too.</p>
          <Actions>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => setOpen(false)}
            >
              Delete
            </Button>
          </Actions>
        </ModalDialog>
      ) : null}
    </>
  );
}

function ToastExample() {
  const [undone, setUndone] = useState(false);

  return (
    <UndoToast
      className="static w-auto max-w-full translate-x-0"
      message={undone ? "Job restored to Saved." : "Job removed from Saved."}
      onUndo={undone ? undefined : () => setUndone(true)}
    />
  );
}

export default function PrimitiveGallery() {
  return (
    <div className="mt-8 border-b border-divider">
      <SectionRow heading="Buttons">
        <ButtonExamples />
      </SectionRow>
      <SectionRow heading="Fields">
        <FieldExamples />
      </SectionRow>
      <SectionRow heading="Tokens">
        <TokenExamples />
      </SectionRow>
      <SectionRow heading="Badges and reasons">
        <BadgeExamples />
      </SectionRow>
      <SectionRow heading="Card">
        <Card>
          <h3 className="text-row-title font-extrabold">Backend Engineer</h3>
          <p className="text-muted">Monzo · London · Hybrid</p>
          <Separator className="my-3" />
          <p>A card holds one self-contained item.</p>
        </Card>
      </SectionRow>
      <SectionRow heading="Undo toast">
        <ToastExample />
      </SectionRow>
      <SectionRow heading="Dialog">
        <DialogExample />
      </SectionRow>
    </div>
  );
}
