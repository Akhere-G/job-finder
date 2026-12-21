import type { Ref } from "react";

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
      <h1
        ref={headingRef}
        tabIndex={-1}
        className={`${lede ? "mb-3" : "mb-7"} text-4xl leading-tight font-bold tracking-tight`}
      >
        {title}
      </h1>
      {lede && <p className="mb-7 text-muted">{lede}</p>}
    </>
  );
}
