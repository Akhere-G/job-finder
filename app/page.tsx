import Link from "next/link";

export default function Home() {
  return (
    <div className="site-content py-12 sm:py-20">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
        Find UK tech jobs
      </h1>
      <p className="text-muted mt-4 max-w-prose text-lg">
        Find roles that fit your skills, location and preferred way of working.
      </p>
      <Link
        href="/search"
        className="bg-primary hover:bg-primary-hover mt-6 inline-flex min-h-11 items-center rounded-md px-5 font-semibold"
      >
        Start a search
      </Link>
    </div>
  );
}
