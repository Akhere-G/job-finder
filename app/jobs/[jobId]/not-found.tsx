import { BackToResults } from "../job-presentation";

export default function JobNotFound() {
  return (
    <div className="site-content grid justify-items-start gap-3 py-8 sm:py-12">
      <h1 className="text-4xl leading-tight font-bold tracking-tight">
        Job not found
      </h1>
      <p>We couldn&apos;t find this role in BuzzScout.</p>
      <BackToResults criteria={null} />
    </div>
  );
}
