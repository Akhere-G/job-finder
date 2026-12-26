import Link from "next/link";
import FormField from "@/components/FormField";
import { Accordion } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PageCard } from "@/components/ui/page-card";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  DEFAULT_DIRECTORY_QUERY,
  DIRECTORY_LEVELS,
  type DirectoryLevel,
  type DirectoryPlace,
  type DirectoryQuery,
} from "@/lib/domain/employer-browse";
import { ROLE_SUGGESTIONS } from "@/lib/domain/role-suggestions";
import {
  activeFilterCount,
  DIRECTORY_PARAM_NAMES,
  directoryHref,
  EMPLOYERS_PATH,
} from "@/lib/search/employer-directory-query";

const ROLE_LIST_ID = "employer-role-options";
const SKILL_LIST_ID = "employer-skill-options";
const FLAG_ON = "1";

const LEVEL_LABELS = {
  junior: "Junior",
  mid: "Mid",
  senior: "Senior",
  lead: "Lead",
} satisfies Record<DirectoryLevel, string>;

const CHECKBOXES = [
  { key: "remote", label: "Remote roles" },
  { key: "hybrid", label: "Hybrid roles" },
  { key: "showsPay", label: "Roles that show pay" },
] as const;

export function clearFiltersHref(query: DirectoryQuery): string {
  return directoryHref({ ...DEFAULT_DIRECTORY_QUERY, sort: query.sort });
}

function FilterFields({
  query,
  locations,
  skills,
}: {
  query: DirectoryQuery;
  locations: readonly DirectoryPlace[];
  skills: readonly string[];
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField id="employer-role" label="Hiring for">
        {(props) => (
          <Input
            {...props}
            name={DIRECTORY_PARAM_NAMES.role}
            defaultValue={query.role ?? ""}
            list={ROLE_LIST_ID}
            autoComplete="off"
          />
        )}
      </FormField>
      <datalist id={ROLE_LIST_ID}>
        {ROLE_SUGGESTIONS.map((role) => (
          <option key={role.title} value={role.title} />
        ))}
      </datalist>
      <FormField id="employer-location" label="Location">
        {(props) => (
          <NativeSelect
            {...props}
            name={DIRECTORY_PARAM_NAMES.location}
            defaultValue={query.location ?? ""}
            className="w-full"
          >
            <NativeSelectOption value="">Anywhere in the UK</NativeSelectOption>
            {locations.map((place) => (
              <NativeSelectOption key={place.key} value={place.key}>
                {place.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </FormField>
      <FormField id="employer-level" label="Level">
        {(props) => (
          <NativeSelect
            {...props}
            name={DIRECTORY_PARAM_NAMES.level}
            defaultValue={query.level ?? ""}
            className="w-full"
          >
            <NativeSelectOption value="">Any level</NativeSelectOption>
            {DIRECTORY_LEVELS.map((level) => (
              <NativeSelectOption key={level} value={level}>
                {LEVEL_LABELS[level]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </FormField>
      <FormField id="employer-skill" label="Tech skill">
        {(props) => (
          <Input
            {...props}
            name={DIRECTORY_PARAM_NAMES.skill}
            defaultValue={query.skill ?? ""}
            list={SKILL_LIST_ID}
            autoComplete="off"
          />
        )}
      </FormField>
      <datalist id={SKILL_LIST_ID}>
        {skills.map((skill) => (
          <option key={skill} value={skill} />
        ))}
      </datalist>
      <fieldset className="grid gap-2 sm:col-span-2">
        <legend className="mb-1 font-semibold">Employer has</legend>
        {CHECKBOXES.map(({ key, label }) => (
          <label key={key} className="flex min-h-11 items-center gap-3">
            <Checkbox
              name={DIRECTORY_PARAM_NAMES[key]}
              value={FLAG_ON}
              defaultChecked={query[key]}
            />
            {label}
          </label>
        ))}
      </fieldset>
    </div>
  );
}

export function EmployerFilters({
  query,
  locations,
  skills,
}: {
  query: DirectoryQuery;
  locations: readonly DirectoryPlace[];
  skills: readonly string[];
}) {
  const activeCount = activeFilterCount(query);

  return (
    <PageCard padded={false}>
      <Accordion
        title="Filters"
        count={activeCount > 0 ? `${activeCount} on` : undefined}
        defaultOpen={activeCount > 0}
      >
        <form
          method="get"
          action={EMPLOYERS_PATH}
          role="search"
          aria-label="Filter employers"
          className="grid gap-5 px-4 py-4 sm:px-5"
        >
          <FilterFields query={query} locations={locations} skills={skills} />
          {query.sort !== DEFAULT_DIRECTORY_QUERY.sort ? (
            <input
              type="hidden"
              name={DIRECTORY_PARAM_NAMES.sort}
              value={query.sort}
            />
          ) : null}
          <div className="flex flex-wrap gap-3">
            <Button type="submit">Apply filters</Button>
            <Button asChild variant="secondary">
              <Link href={clearFiltersHref(query)}>Clear filters</Link>
            </Button>
          </div>
        </form>
      </Accordion>
    </PageCard>
  );
}
