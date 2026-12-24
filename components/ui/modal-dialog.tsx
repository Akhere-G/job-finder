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
    <div className="fixed inset-0 z-70 flex items-center justify-center bg-[rgba(33,27,18,0.45)] p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className="grid max-h-[calc(100vh-2rem)] w-full max-w-120 gap-4 overflow-auto rounded-[10px] border border-divider bg-surface p-6 [overflow-wrap:anywhere]"
      >
        <h2 id={titleId} className="m-0 text-section font-extrabold">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
