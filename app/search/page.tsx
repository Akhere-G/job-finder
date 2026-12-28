import type { Metadata } from "next";
import { Suspense } from "react";
import { loadSearchProfileAction } from "@/app/actions/search-profile";
import CatalogueCoverage from "@/components/catalogue/CatalogueCoverage";
import { ResultsStatusProvider } from "@/components/search/ResultsStatus";
import { PageCard } from "@/components/ui/page-card";
import { PageHero } from "@/components/ui/page-hero";
import {
  profileExperienceNote,
  profileSearchValues,
} from "@/lib/search/profile-search";
import { readResultView } from "@/lib/search/result-view";
import {
  defaultSearchValues,
  parseSearchValues,
  readSearchValues,
} from "@/lib/search/search-query";
import SearchForm from "./SearchForm";
import SearchResults, { ResultsLoading } from "./search-results";

export const metadata: Metadata = {
  title: "Search",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

const ROLES_PARAM = "roles";

async function SearchFromUrl({ searchParams }: PageProps<"/search">) {
  const query = await searchParams;
  const profile = await loadSearchProfileAction();
  const fromUrl = query[ROLES_PARAM] !== undefined;
  const values = fromUrl
    ? readSearchValues(query)
    : profile
      ? profileSearchValues(profile)
      : defaultSearchValues;
  const criteria = parseSearchValues(values);
  const view = readResultView(query);

  return (
    <ResultsStatusProvider>
      <PageCard>
        <SearchForm
          key={JSON.stringify(values)}
          initialValues={values}
          canResetToProfile={profile !== null}
          experienceNote={
            profile ? profileExperienceNote(profile, new Date()) : null
          }
        />
        {criteria.success ? null : (
          <Suspense fallback={null}>
            <CatalogueCoverage className="mt-6 text-muted" />
          </Suspense>
        )}
      </PageCard>
      {criteria.success ? (
        <div className="mt-6">
          <Suspense fallback={<ResultsLoading />}>
            <SearchResults
              criteria={criteria.data}
              view={view}
              profile={profile}
            />
          </Suspense>
        </div>
      ) : null}
    </ResultsStatusProvider>
  );
}

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <div className="site-content pb-8 [overflow-wrap:anywhere]">
      <PageHero title="Search" />
      <Suspense
        fallback={
          <PageCard>
            <p role="status">Loading search…</p>
          </PageCard>
        }
      >
        <SearchFromUrl {...props} />
      </Suspense>
    </div>
  );
}
