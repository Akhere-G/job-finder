"use client";

import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "cn";

type ActionsMenuLink = {
  kind: "link";
  label: string;
  href: string;
  external?: boolean;
  onSelect?: () => void;
};

type ActionsMenuButton = {
  kind: "button";
  label: string;
  onSelect: () => void;
  tone?: "default" | "danger";
};

type ActionsMenuItem = ActionsMenuLink | ActionsMenuButton;

type ActionsMenuProps = {
  label: string;
  items: ActionsMenuItem[];
  className?: string;
};

type Opening = "first" | "last";

const ITEM_CLASS =
  "flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-left text-[0.9375rem] font-semibold text-foreground no-underline hover:bg-primary-wash focus-visible:bg-primary-wash";

function wrapIndex(index: number, length: number): number {
  return (index + length) % length;
}

function selectLink(item: ActionsMenuLink, close: () => void) {
  close();
  item.onSelect?.();
}

function ActionsMenu({ label, items, className }: ActionsMenuProps) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    if (!open) {
      return;
    }
    itemRefs.current[activeIndex]?.focus();
  }, [open, activeIndex]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function closeOnOutsidePointer(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        rootRef.current?.contains(event.target)
      ) {
        return;
      }
      setOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
    };
  }, [open]);

  function openMenu(start: Opening) {
    setActiveIndex(start === "first" ? 0 : items.length - 1);
    setOpen(true);
  }

  function closeMenu() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openMenu("first");
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      openMenu("last");
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, number> = {
      ArrowDown: wrapIndex(activeIndex + 1, items.length),
      ArrowUp: wrapIndex(activeIndex - 1, items.length),
      Home: 0,
      End: items.length - 1,
    };
    const next = moves[event.key];
    if (next !== undefined) {
      event.preventDefault();
      setActiveIndex(next);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (event.key === "Tab") {
      setOpen(false);
    }
  }

  function select(item: ActionsMenuButton) {
    closeMenu();
    item.onSelect();
  }

  return (
    <div
      ref={rootRef}
      data-slot="actions-menu"
      className={cn("relative inline-flex", className)}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? setOpen(false) : openMenu("first"))}
        onKeyDown={onTriggerKeyDown}
        className="inline-flex size-11 cursor-pointer items-center justify-center rounded-lg border border-transparent bg-transparent text-muted hover:border-divider hover:bg-primary-wash hover:text-foreground aria-expanded:border-divider aria-expanded:bg-primary-wash aria-expanded:text-foreground"
      >
        <MoreHorizontal aria-hidden="true" className="size-5" />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          className="absolute top-full right-0 z-20 mt-1 grid w-max max-w-[calc(100vw-2rem)] min-w-[13.75rem] gap-0.5 rounded-[0.625rem] border border-divider bg-surface p-1.5 shadow-[0_10px_28px_rgba(33,27,18,0.14)]"
        >
          {items.map((item, index) => {
            const tabIndex = index === activeIndex ? 0 : -1;
            const setRef = (element: HTMLElement | null) => {
              itemRefs.current[index] = element;
            };
            if (item.kind === "button") {
              return (
                <button
                  key={item.label}
                  ref={setRef}
                  type="button"
                  role="menuitem"
                  tabIndex={tabIndex}
                  onClick={() => select(item)}
                  className={cn(
                    ITEM_CLASS,
                    item.tone === "danger" && "text-error",
                  )}
                >
                  {item.label}
                </button>
              );
            }
            if (item.external) {
              return (
                <a
                  key={item.label}
                  ref={setRef}
                  role="menuitem"
                  tabIndex={tabIndex}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => selectLink(item, () => setOpen(false))}
                  className={ITEM_CLASS}
                >
                  {item.label}
                  <span aria-hidden="true">↗</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              );
            }
            return (
              <Link
                key={item.label}
                ref={setRef}
                role="menuitem"
                tabIndex={tabIndex}
                href={item.href}
                prefetch={false}
                onClick={() => selectLink(item, () => setOpen(false))}
                className={ITEM_CLASS}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export { ActionsMenu, type ActionsMenuItem };
