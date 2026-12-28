import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

type PageHeroProps = {
  title: ReactNode;
  lede?: ReactNode;
  children?: ReactNode;
};

const HERO_CLASS =
  "mb-4 border-b border-divider pt-4 pb-3 sm:mb-6 sm:pt-6 sm:pb-4.5";
const TITLE_CLASS =
  "text-[1.75rem] leading-tight font-extrabold tracking-[-0.03em] [overflow-wrap:anywhere] sm:text-title";
const LEDE_CLASS =
  "mt-1.5 max-w-[62ch] text-[0.9375rem] text-muted sm:text-[1.0625rem]";

function PageHero({ title, lede, children }: PageHeroProps) {
  return (
    <div data-slot="page-hero" className={HERO_CLASS}>
      <h1 className={TITLE_CLASS}>{title}</h1>
      {lede ? <p className={LEDE_CLASS}>{lede}</p> : null}
      {children}
    </div>
  );
}

function PageHeroSkeleton({ lede = false }: { lede?: boolean }) {
  return (
    <div data-slot="page-hero" aria-hidden="true" className={HERO_CLASS}>
      <div className={TITLE_CLASS}>
        <Skeleton className="my-0 inline-block h-[0.75em] w-[12ch] max-w-full align-middle" />
      </div>
      {lede ? (
        <div className={LEDE_CLASS}>
          <Skeleton className="my-0 inline-block h-[0.75em] w-[24ch] max-w-full align-middle" />
        </div>
      ) : null}
    </div>
  );
}

export { PageHero, PageHeroSkeleton };
