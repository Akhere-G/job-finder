import type { ReactNode } from "react";

type PageHeroProps = {
  title: ReactNode;
  lede?: ReactNode;
  children?: ReactNode;
};

function PageHero({ title, lede, children }: PageHeroProps) {
  return (
    <div
      data-slot="page-hero"
      className="relative mb-4 border-b border-divider pt-4 pb-3 sm:mb-6 sm:pt-6 sm:pb-4.5"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 -right-8 -z-10 hidden h-full w-[45%] bg-[radial-gradient(80%_70%_at_100%_100%,var(--hill2)_45%,transparent_46%),radial-gradient(70%_60%_at_70%_115%,var(--hill)_50%,transparent_51%)] opacity-90 sm:block"
      />
      <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-[-0.03em] [overflow-wrap:anywhere] sm:text-title">
        {title}
      </h1>
      {lede ? (
        <p className="mt-1.5 max-w-[62ch] text-[0.9375rem] text-muted sm:text-[1.0625rem]">
          {lede}
        </p>
      ) : null}
      {children}
    </div>
  );
}

export { PageHero };
