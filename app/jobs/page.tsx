import { redirect } from "next/navigation";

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

export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  redirect(`/search${toQueryString(await searchParams)}`);
}
