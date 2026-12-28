"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useContext,
  useState,
  useTransition,
} from "react";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import { StateBlock } from "@/components/ui/state-block";

const LOADING_ROWS = 3;

type PendingNavigation = { title: string } | null;

type ResultsNavigation = {
  pending: PendingNavigation;
  navigate: (href: string, title: string) => void;
};

export const ResultsNavigationContext = createContext<ResultsNavigation>({
  pending: null,
  navigate: () => {},
});

export function useResultsNavigation() {
  return useContext(ResultsNavigationContext);
}

export function ResultsNavigationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [title, setTitle] = useState("");

  function navigate(href: string, nextTitle: string) {
    setTitle(nextTitle);
    startTransition(() => {
      router.push(href, { scroll: false });
    });
  }

  return (
    <ResultsNavigationContext
      value={{ pending: isPending ? { title } : null, navigate }}
    >
      {children}
    </ResultsNavigationContext>
  );
}

export function ResultsBody({ children }: { children: ReactNode }) {
  const { pending } = useResultsNavigation();
  if (!pending) return children;

  return (
    <>
      <StateBlock mood="searching" headingLevel={3} title={pending.title} />
      <SkeletonRows rows={LOADING_ROWS} trailing label={pending.title} />
    </>
  );
}

export function HiddenWhilePending({ children }: { children: ReactNode }) {
  const { pending } = useResultsNavigation();
  return pending ? null : children;
}
