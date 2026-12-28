"use client";

import { X } from "lucide-react";
import {
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type RefObject,
  type ReactNode,
} from "react";

const AUTOFOCUS_SELECTOR = "[data-autofocus]";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type ModalDialogProps = {
  title: string;
  onClose: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  closeLabel?: string;
  children: ReactNode;
};

function focusableIn(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  );
}

function initialFocusIn(container: HTMLElement): HTMLElement {
  return (
    container.querySelector<HTMLElement>(AUTOFOCUS_SELECTOR) ??
    focusableIn(container)[0] ??
    container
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
  closeLabel,
  children,
}: ModalDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const returnTarget = returnFocusRef?.current ?? document.activeElement;
    if (dialog) initialFocusIn(dialog).focus();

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
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="m-0 text-section font-extrabold">
            {title}
          </h2>
          {closeLabel ? (
            <button
              type="button"
              aria-label={closeLabel}
              onClick={onClose}
              className="-mt-2 -mr-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-primary-wash hover:text-foreground"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          ) : null}
        </div>
        {children}
      </div>
    </div>
  );
}
