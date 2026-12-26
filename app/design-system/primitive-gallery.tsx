"use client";

import { useState, type ReactNode } from "react";
import FormField from "@/components/FormField";
import { Accordion } from "@/components/ui/accordion";
import {
  ActionsMenu,
  type ActionsMenuItem,
} from "@/components/ui/actions-menu";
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
import { PageCard, PageCardSection } from "@/components/ui/page-card";
import { ReasonChips } from "@/components/ui/reason-chips";
import { RowList } from "@/components/ui/row-list";
import { SectionRow } from "@/components/ui/section-row";
import { Separator } from "@/components/ui/separator";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { StateBlock } from "@/components/ui/state-block";
import { ToggleGroup } from "@/components/ui/toggle-group";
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

const SAMPLE_ROWS = [
  { title: "Backend Engineer", facts: "Monzo · London · Hybrid" },
  { title: "Platform Engineer", facts: "Wise · Remote (UK)" },
  { title: "Frontend Engineer", facts: "Octopus Energy · Manchester" },
];

const SAMPLE_DAYS = [
  { title: "Today", meta: "Thu 25 Dec", count: "2 new", isNew: true },
  { title: "Yesterday", meta: "Wed 24 Dec", count: "1 job", isNew: false },
];

const SCOUT_STATES = [
  { mood: "rest", title: "No saved jobs yet" },
  { mood: "happy", title: "All caught up" },
  { mood: "searching", title: "Finding today's matches" },
  { mood: "worried", title: "We couldn't load your jobs" },
] as const;

const SKELETON_ROW_COUNT = 2;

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
      <ToggleGroup
        legend="Work mode"
        name="gallery-work-mode"
        defaultValue="remote"
        options={[
          { value: "any", label: "Any", hiddenLabel: "work mode" },
          { value: "remote", label: "Remote" },
          { value: "hybrid", label: "Hybrid" },
        ]}
      />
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

function SampleRow({ title, facts }: { title: string; facts: string }) {
  return (
    <div className="px-4 py-4 sm:px-5">
      <p className="font-bold">{title}</p>
      <p className="text-sm text-muted">{facts}</p>
    </div>
  );
}

function PageCardExample() {
  return (
    <PageCard>
      <PageCardSection heading="How it fits you" headingLevel={3}>
        <p>Sections are separated by spacing and their heading.</p>
      </PageCardSection>
      <PageCardSection
        heading="About this listing"
        headingLevel={3}
        lede="From the employer's Greenhouse board."
      >
        <p>No line sits above a section heading.</p>
      </PageCardSection>
    </PageCard>
  );
}

function RowListExample() {
  return (
    <PageCard padded={false}>
      <RowList label="Sample jobs">
        {SAMPLE_ROWS.map((row) => (
          <SampleRow key={row.title} {...row} />
        ))}
      </RowList>
    </PageCard>
  );
}

function AccordionExample() {
  return (
    <PageCard padded={false}>
      {SAMPLE_DAYS.map((day, index) => (
        <Accordion
          key={day.title}
          title={day.title}
          meta={day.meta}
          count={day.count}
          countTone={day.isNew ? "new" : "default"}
          defaultOpen={index === 0}
        >
          <RowList>
            {SAMPLE_ROWS.slice(0, day.isNew ? 2 : 1).map((row) => (
              <SampleRow key={row.title} {...row} />
            ))}
          </RowList>
        </Accordion>
      ))}
    </PageCard>
  );
}

function ActionsMenuExample() {
  const [dismissed, setDismissed] = useState(false);
  const items: ActionsMenuItem[] = [
    { kind: "link", label: "View job", href: "/design-system" },
    {
      kind: "link",
      label: "Apply on employer",
      href: "https://boards.greenhouse.io/",
      external: true,
    },
    {
      kind: "button",
      label: "Not for me",
      tone: "danger",
      onSelect: () => setDismissed(true),
    },
  ];

  return (
    <div className="flex items-center justify-between gap-3">
      <p role="status">{dismissed ? "Marked as not for you." : ""}</p>
      <ActionsMenu label="More actions for Backend Engineer" items={items} />
    </div>
  );
}

function StateExamples() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {SCOUT_STATES.map(({ mood, title }) => (
        <PageCard key={mood} padded={false}>
          <StateBlock
            mood={mood}
            title={title}
            headingLevel={3}
            actions={
              <Button type="button" variant="secondary">
                Search jobs
              </Button>
            }
          >
            Scout mood: {mood}.
          </StateBlock>
        </PageCard>
      ))}
    </div>
  );
}

function SkeletonExample() {
  return (
    <PageCard padded={false}>
      <SkeletonRows rows={SKELETON_ROW_COUNT} trailing label="Loading jobs" />
    </PageCard>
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
      <SectionRow heading="Page card">
        <PageCardExample />
      </SectionRow>
      <SectionRow heading="Row list">
        <RowListExample />
      </SectionRow>
      <SectionRow heading="Accordion">
        <AccordionExample />
      </SectionRow>
      <SectionRow heading="Actions menu">
        <ActionsMenuExample />
      </SectionRow>
      <SectionRow heading="States">
        <StateExamples />
      </SectionRow>
      <SectionRow heading="Skeleton rows">
        <SkeletonExample />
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
