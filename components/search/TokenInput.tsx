import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type RefCallback,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "cn";

export type TokenValue = { tokens: string[]; draft: string };

type Suggest = (draft: string, tokens: readonly string[]) => string[];

type TokenInputProps = Pick<
  ComponentProps<"input">,
  "id" | "onBlur" | "aria-describedby" | "aria-invalid" | "aria-required"
> & {
  name: string;
  item?: "role" | "skill";
  preserveCase?: boolean;
  suggest?: Suggest;
  value: TokenValue;
  onChange: (value: TokenValue) => void;
  ref: RefCallback<HTMLInputElement>;
};

type Option = { value: string; label: string };

const NO_OPTION = -1;

const OPTION_CLASS =
  "flex min-h-11 w-full cursor-pointer items-center rounded-md px-2.5 text-left text-[0.9375rem] font-semibold text-foreground [overflow-wrap:anywhere] hover:bg-primary-wash";

function sameText(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

function suggestionOptions(
  suggest: Suggest | undefined,
  tokens: readonly string[],
  draft: string,
): Option[] {
  const typed = draft.trim();
  if (!suggest || !typed) return [];
  const options: Option[] = [];
  for (const suggestion of suggest(draft, tokens)) {
    options.push({ value: suggestion, label: suggestion });
  }
  const typedIsListed = options.some((option) => sameText(option.value, typed));
  const typedIsAdded = tokens.some((token) => sameText(token, typed));
  if (!typedIsListed && !typedIsAdded) {
    options.push({ value: typed, label: `Add "${typed}"` });
  }
  return options;
}

function optionCountLabel(count: number): string {
  return count === 1 ? "1 suggestion." : `${count} suggestions.`;
}

function wrap(index: number, length: number): number {
  return (index + length) % length;
}

export default function TokenInput({
  name,
  item = name === "roles" ? "role" : "skill",
  preserveCase = false,
  suggest,
  value: { tokens, draft },
  onChange,
  onBlur,
  ref,
  ...inputProps
}: TokenInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const [announcement, setAnnouncement] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(NO_OPTION);
  const items = `${item}s`;
  const options = open ? suggestionOptions(suggest, tokens, draft) : [];
  const expanded = options.length > 0;
  const activeOption = expanded ? options[activeIndex] : undefined;
  const activeOptionId = activeOption
    ? `${listboxId}-${activeIndex}`
    : undefined;

  useEffect(() => {
    if (!activeOptionId) return;
    document
      .getElementById(activeOptionId)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeOptionId]);

  function close() {
    setOpen(false);
    setActiveIndex(NO_OPTION);
  }

  function addToken(entered = draft) {
    inputRef.current?.focus();
    close();
    const value = entered.trim();
    if (!value) return;

    const token =
      item === "skill" && !preserveCase ? value.toLowerCase() : value;
    if (tokens.includes(token)) {
      onChange({ tokens, draft: "" });
      setAnnouncement(`${token} is already added.`);
      return;
    }
    onChange({ tokens: [...tokens, token], draft: "" });
    setAnnouncement(`${token} added. ${tokens.length + 1} ${items}.`);
  }

  function removeToken(index: number) {
    onChange({
      tokens: tokens.filter((_, tokenIndex) => tokenIndex !== index),
      draft,
    });
    inputRef.current?.focus();
    setAnnouncement(`${tokens[index]} removed. ${tokens.length - 1} ${items}.`);
  }

  function reopen(step: number) {
    const reopened = suggestionOptions(suggest, tokens, draft);
    if (reopened.length === 0) return;
    setOpen(true);
    setActiveIndex(step > 0 ? 0 : reopened.length - 1);
  }

  function moveActive(step: number) {
    if (!expanded) {
      reopen(step);
      return;
    }
    if (activeIndex === NO_OPTION) {
      setActiveIndex(step > 0 ? 0 : options.length - 1);
      return;
    }
    setActiveIndex(wrap(activeIndex + step, options.length));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!suggest) return;
      event.preventDefault();
      moveActive(event.key === "ArrowDown" ? 1 : -1);
      return;
    }
    if (event.key === "Escape") {
      if (expanded) event.preventDefault();
      close();
      return;
    }
    if (event.key === "Tab") {
      close();
      return;
    }
    if (event.key === "Enter" && (activeOption || draft.trim())) {
      event.preventDefault();
      addToken(activeOption?.value);
    }
  }

  const comboboxProps = suggest
    ? {
        role: "combobox",
        "aria-autocomplete": "list" as const,
        "aria-expanded": expanded,
        "aria-controls": listboxId,
        "aria-activedescendant": activeOptionId,
      }
    : {};

  return (
    <>
      {tokens.length > 0 && (
        <ul
          role="list"
          className="flex flex-wrap gap-2"
          aria-label={`Added ${items}`}
        >
          {tokens.map((token, index) => (
            <li className="max-w-full" key={`${token}-${index}`}>
              <Button
                type="button"
                variant="secondary"
                className="h-auto min-h-11 max-w-full bg-accent whitespace-normal"
                aria-label={`Remove ${token}`}
                onClick={() => removeToken(index)}
              >
                <span className="min-w-0 text-start [overflow-wrap:anywhere]">
                  {token}
                </span>
                <span aria-hidden="true">×</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <div className="relative min-w-0">
          <Input
            {...inputProps}
            {...comboboxProps}
            ref={(input) => {
              inputRef.current = input;
              ref(input);
            }}
            name={name}
            value={draft}
            autoComplete="off"
            className="w-full min-w-0"
            onChange={(event) => {
              setOpen(true);
              setActiveIndex(NO_OPTION);
              onChange({ tokens, draft: event.target.value });
            }}
            onBlur={(event) => {
              close();
              onBlur?.(event);
            }}
            onKeyDown={handleKeyDown}
          />
          {suggest && expanded && (
            <ul
              id={listboxId}
              role="listbox"
              aria-label={`Suggested ${items}`}
              className="absolute top-full right-0 left-0 z-20 mt-1 grid max-h-[22rem] gap-0.5 overflow-y-auto rounded-[0.625rem] border border-divider bg-surface p-1.5 shadow-[0_10px_28px_rgba(33,27,18,0.14)]"
            >
              {options.map((option, index) => (
                <li
                  key={option.label}
                  id={`${listboxId}-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  className={cn(
                    OPTION_CLASS,
                    index === activeIndex &&
                      "bg-primary-wash ring-2 ring-focus ring-inset",
                  )}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => addToken(option.value)}
                >
                  {option.label}
                </li>
              ))}
            </ul>
          )}
        </div>
        <Button type="button" variant="secondary" onClick={() => addToken()}>
          Add {item}
        </Button>
      </div>
      <span className="sr-only" role="status">
        {announcement}
      </span>
      {suggest && (
        <span className="sr-only" role="status">
          {expanded ? optionCountLabel(options.length) : ""}
        </span>
      )}
    </>
  );
}
