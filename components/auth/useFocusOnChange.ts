import { useEffect, useRef } from "react";

export function useFocusOnChange(view: string) {
  const elementRef = useRef<HTMLHeadingElement>(null);
  const shownView = useRef(view);

  useEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    elementRef.current?.focus();
  }, [view]);

  return elementRef;
}
