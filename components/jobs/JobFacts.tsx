import { Laptop, MapPin, Wallet } from "lucide-react";

export function JobFacts({
  location,
  workMode,
  salary,
}: {
  location: string;
  workMode?: string;
  salary: string;
}) {
  const facts = [
    { icon: MapPin, text: location },
    ...(workMode ? [{ icon: Laptop, text: workMode }] : []),
    { icon: Wallet, text: salary },
  ];

  return (
    <p className="mt-1 flex flex-wrap gap-x-3.5 gap-y-0.5 text-[0.9375rem]">
      {facts.map(({ icon: Icon, text }) => (
        <span key={text} className="inline-flex items-center gap-1.5">
          <Icon aria-hidden="true" className="size-4 flex-none" />
          {text}
        </span>
      ))}
    </p>
  );
}
