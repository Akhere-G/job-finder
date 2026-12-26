const MONOGRAM = "M24 16H56a17 17 0 0 1 8 32a19 19 0 0 1-6 38H24Z";

function BeeMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      data-slot="bee-mark"
      width={size}
      height={size}
      viewBox="7 0 90 90"
      aria-hidden="true"
    >
      <path
        d="M36 16q-3-8-8-11M48 16q3-8 8-11"
        className="stroke-foreground"
        strokeWidth="3.4"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="27" cy="5" r="3.4" className="fill-foreground" />
      <circle cx="57" cy="5" r="3.4" className="fill-foreground" />
      <path d={MONOGRAM} className="fill-primary" />
      <path
        d="M24 58H78A19.24 19.24 0 0 1 80.1 65H24ZM24 71H79.8A19.24 19.24 0 0 1 76.8 78H24Z"
        className="fill-foreground"
      />
      <path
        d={MONOGRAM}
        className="stroke-foreground"
        strokeWidth="4.4"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="43" cy="31" r="3.6" className="fill-foreground" />
      <circle cx="56" cy="31" r="3.6" className="fill-foreground" />
      <path
        d="M45 39q5 4 10 0"
        className="stroke-foreground"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export { BeeMark };
