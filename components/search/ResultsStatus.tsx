"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";

const SetResultsStatus = createContext<(text: string) => void>(() => {});

export function ResultsStatusProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState("");

  return (
    <SetResultsStatus value={setText}>
      <p role="status" data-results-status className="sr-only">
        {text}
      </p>
      {children}
    </SetResultsStatus>
  );
}

export function ResultsCount({ value }: { value: string }) {
  const setText = useContext(SetResultsStatus);

  useEffect(() => {
    setText(value);
  }, [setText, value]);

  return null;
}
