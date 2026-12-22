"use client";

import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type RefObject,
  type ReactNode,
} from "react";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type ModalDialogProps = {
  title: string;
  onClose: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
};

function focusableIn(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  );
}

function wrapFocus(event: KeyboardEvent<HTMLElement>, container: HTMLElement) {
  const focusable = focusableIn(container);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first || !last) return;

  const atEdge = event.shiftKey
    ? document.activeElement === first || document.activeElement === container
    : document.activeElement === last;
  if (!atEdge) return;

  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}

export default function ModalDialog({
  title,
  onClose,
  returnFocusRef,
  children,
}: ModalDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const returnTarget = returnFocusRef?.current ?? document.activeElement;
    if (dialog) (focusableIn(dialog)[0] ?? dialog).focus();

    return () => {
      if (returnTarget instanceof HTMLElement) returnTarget.focus();
    };
  }, [returnFocusRef]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key === "Tab" && dialogRef.current) {
      wrapFocus(event, dialogRef.current);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className="grid w-full max-w-md gap-4 rounded-xl border border-divider bg-surface p-5 shadow-lg [overflow-wrap:anywhere] sm:p-6"
      >
        <h2 id={titleId} className="text-xl leading-tight font-bold">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
