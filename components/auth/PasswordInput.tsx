"use client";

import { useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function PasswordInput(
  props: Omit<ComponentProps<typeof Input>, "type">,
) {
  const [isShown, setIsShown] = useState(false);

  return (
    <div className="flex gap-2">
      <Input
        {...props}
        type={isShown ? "text" : "password"}
        autoCapitalize="none"
        spellCheck={false}
      />
      <Button
        type="button"
        variant="secondary"
        className="px-3"
        aria-pressed={isShown}
        aria-controls={props.id}
        onClick={() => setIsShown(!isShown)}
      >
        {isShown ? "Hide" : "Show"} <span className="sr-only">password</span>
      </Button>
    </div>
  );
}
