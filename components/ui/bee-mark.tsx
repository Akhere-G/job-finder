function BeeMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path
        d="M17 9c-2-4-5-5-6-4M31 9c2-4 5-5 6-4"
        className="stroke-foreground"
        strokeWidth="2.4"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M24 44c-9-5-13-12-13-20a13 13 0 0 1 26 0c0 8-4 15-13 20Z"
        className="fill-primary stroke-foreground"
        strokeWidth="2.4"
      />
      <path
        d="M12.5 21h23M11.8 28h24.4"
        className="stroke-foreground"
        strokeWidth="4.4"
      />
      <path d="M15 34.5h18" className="stroke-foreground" strokeWidth="3.6" />
    </svg>
  );
}

export { BeeMark };
