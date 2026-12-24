import { useRef, useState, type ComponentProps, type RefCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type TokenValue = { tokens: string[]; draft: string };

type TokenInputProps = Pick<
  ComponentProps<"input">,
  "id" | "onBlur" | "aria-describedby" | "aria-invalid" | "aria-required"
> & {
  name: "roles" | "skills";
  value: TokenValue;
  onChange: (value: TokenValue) => void;
  ref: RefCallback<HTMLInputElement>;
};

export default function TokenInput({
  name,
  value: { tokens, draft },
  onChange,
  ref,
  ...inputProps
}: TokenInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [announcement, setAnnouncement] = useState("");
  const item = name === "roles" ? "role" : "skill";

  function addToken() {
    inputRef.current?.focus();
    const value = draft.trim();
    if (!value) return;

    const token = name === "skills" ? value.toLowerCase() : value;
    if (tokens.includes(token)) {
      onChange({ tokens, draft: "" });
      setAnnouncement(`${token} is already added.`);
      return;
    }
    onChange({ tokens: [...tokens, token], draft: "" });
    setAnnouncement(`${token} added. ${tokens.length + 1} ${name}.`);
  }

  function removeToken(index: number) {
    onChange({
      tokens: tokens.filter((_, tokenIndex) => tokenIndex !== index),
      draft,
    });
    inputRef.current?.focus();
    setAnnouncement(`${tokens[index]} removed. ${tokens.length - 1} ${name}.`);
  }

  return (
    <>
      {tokens.length > 0 && (
        <ul
          role="list"
          className="flex flex-wrap gap-2"
          aria-label={`Added ${name}`}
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
        <Input
          {...inputProps}
          ref={(input) => {
            inputRef.current = input;
            ref(input);
          }}
          name={name}
          value={draft}
          autoComplete="off"
          className="min-w-0"
          onChange={(event) => onChange({ tokens, draft: event.target.value })}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.nativeEvent.isComposing &&
              draft.trim()
            ) {
              event.preventDefault();
              addToken();
            }
          }}
        />
        <Button type="button" variant="secondary" onClick={addToken}>
          Add {item}
        </Button>
      </div>
      <span className="sr-only" role="status">
        {announcement}
      </span>
    </>
  );
}
