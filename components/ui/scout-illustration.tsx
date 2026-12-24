const INK = "#211b12";
const GOLD = "#f6c34c";
const PAPER = "#fffcf5";
const WASH = "#fbe7b0";
const STEAM = "#917023";
const HEIGHT_RATIO = 0.82;

type ScoutIllustrationProps = {
  size?: number;
  mood?: "rest" | "happy";
};

function ScoutIllustration({
  size = 120,
  mood = "rest",
}: ScoutIllustrationProps) {
  return (
    <svg
      data-slot="scout-illustration"
      aria-hidden="true"
      width={size}
      height={Math.round(size * HEIGHT_RATIO)}
      viewBox="0 0 170 140"
    >
      <path d="M30 118 L60 96 L110 96 L140 118 L110 136 L60 136Z" fill={WASH} />
      <ellipse
        cx="62"
        cy="58"
        rx="24"
        ry="16"
        fill={PAPER}
        stroke={INK}
        strokeWidth="3"
        transform="rotate(-25 62 58)"
      />
      <ellipse
        cx="92"
        cy="86"
        rx="30"
        ry="24"
        fill={GOLD}
        stroke={INK}
        strokeWidth="3.4"
      />
      <path
        d="M80 64c-3 14-3 30 2 44M98 63c-2 14-1 30 4 44"
        stroke={INK}
        strokeWidth="7"
      />
      <circle
        cx="104"
        cy="52"
        r="20"
        fill={GOLD}
        stroke={INK}
        strokeWidth="3.4"
      />
      <path
        d="M98 34c-4-10-10-12-12-11M110 33c3-11 9-13 11-12"
        stroke={INK}
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      {mood === "rest" ? (
        <>
          <path
            d="M96 51q4 3 8 0M108 51q4 3 8 0"
            stroke={INK}
            strokeWidth="2.6"
            fill="none"
            strokeLinecap="round"
          />
          <rect
            x="122"
            y="62"
            width="16"
            height="14"
            rx="3"
            fill={PAPER}
            stroke={INK}
            strokeWidth="2.6"
          />
          <path
            d="M127 56q-3-5 0-8M133 56q-3-5 0-8"
            stroke={STEAM}
            strokeWidth="2"
            fill="none"
          />
        </>
      ) : (
        <>
          <circle cx="99" cy="50" r="3" fill={INK} />
          <circle cx="111" cy="50" r="3" fill={INK} />
          <path
            d="M99 59q6 5 12 0"
            stroke={INK}
            strokeWidth="2.6"
            fill="none"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

export { ScoutIllustration };
