import { redirect } from "next/navigation";
import { Suspense } from "react";

type JobsQuery = Awaited<PageProps<"/jobs">["searchParams"]>;

function toQueryString(query: JobsQuery) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    for (const item of typeof value === "string" ? [value] : (value ?? [])) {
      params.append(name, item);
    }
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

async function RedirectToSearch({ searchParams }: PageProps<"/jobs">) {
  redirect(`/search${toQueryString(await searchParams)}`);
  return null;
}

export default function JobsPage(props: PageProps<"/jobs">) {
  return (
    <Suspense fallback={null}>
      <RedirectToSearch {...props} />
    </Suspense>
  );
}
