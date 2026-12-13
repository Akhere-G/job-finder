import { useRef, useState, type ComponentPropsWithoutRef } from "react";

type TokenInputProps = Pick<
  ComponentPropsWithoutRef<"input">,
  "aria-describedby" | "aria-invalid" | "aria-required"
> & {
  name: "roles" | "skills";
  tokens: string[];
  onTokensChange: (tokens: string[]) => void;
};

export default function TokenInput({
  name,
  tokens,
  onTokensChange,
  ...inputProps
}: TokenInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [announcement, setAnnouncement] = useState("");
  const item = name === "roles" ? "role" : "skill";

  function addToken() {
    const input = inputRef.current;
    const value = input?.value.trim();
    if (!input || !value) {
      input?.focus();
      return;
    }
    const token = name === "skills" ? value.toLowerCase() : value;
    input.value = "";
    input.focus();
    if (tokens.includes(token)) {
      setAnnouncement(`${token} is already added.`);
      return;
    }
    onTokensChange([...tokens, token]);
    setAnnouncement(`${token} added. ${tokens.length + 1} ${name}.`);
  }

  function removeToken(index: number) {
    onTokensChange(tokens.filter((_, tokenIndex) => tokenIndex !== index));
    inputRef.current?.focus();
    setAnnouncement(`${tokens[index]} removed. ${tokens.length - 1} ${name}.`);
  }

  return (
    <>
      {tokens.length > 0 && (
        <ul
          role="list"
          className="search-form__tokens"
          aria-label={`Added ${name}`}
        >
          {tokens.map((token, index) => (
            <li key={`${token}-${index}`}>
              <button
                type="button"
                aria-label={`Remove ${token}`}
                onClick={() => removeToken(index)}
              >
                {token} <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="search-form__token-entry">
        <input
          {...inputProps}
          ref={inputRef}
          id={name}
          name={name}
          autoComplete="off"
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              if (!event.currentTarget.value.trim()) return;
              event.preventDefault();
              addToken();
            }
          }}
        />
        <button type="button" onClick={addToken}>
          Add {item}
        </button>
      </div>
      <span className="sr-only" role="status">
        {announcement}
      </span>
    </>
  );
}
