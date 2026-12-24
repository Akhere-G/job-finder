import type { Ref } from "react";
import { AUTH_LEDE_CLASS, AUTH_TITLE_CLASS } from "./AuthPage";

export default function AuthHeading({
  title,
  lede,
  headingRef,
}: {
  title: string;
  lede?: string;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} className={AUTH_TITLE_CLASS}>
        {title}
      </h1>
      {lede && <p className={AUTH_LEDE_CLASS}>{lede}</p>}
    </>
  );
}
