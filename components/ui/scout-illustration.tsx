import type { ComponentType } from "react";

const INK = "#211b12";
const GOLD = "#f6c34c";
const PAPER = "#fffcf5";
const WASH = "#fbe7b0";
const STEAM = "#917023";
const HEIGHT_RATIO = 0.82;

type ScoutMood = "rest" | "happy" | "searching" | "worried";

type ScoutIllustrationProps = {
  size?: number;
  mood?: ScoutMood;
};

function Eyes({ y }: { y: number }) {
  return (
    <>
      <circle cx="99" cy={y} r="3" fill={INK} />
      <circle cx="111" cy={y} r="3" fill={INK} />
    </>
  );
}

function RestFace() {
  return (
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
  );
}

function HappyFace() {
  return (
    <>
      <Eyes y={50} />
      <path
        d="M99 59q6 5 12 0"
        stroke={INK}
        strokeWidth="2.6"
        fill="none"
        strokeLinecap="round"
      />
    </>
  );
}

function SearchingFace() {
  return (
    <>
      <Eyes y={50} />
      <path
        d="M101 60h8"
        stroke={INK}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle
        cx="136"
        cy="70"
        r="11"
        fill={PAPER}
        stroke={INK}
        strokeWidth="3"
      />
      <path
        d="M128 78l-8 8"
        stroke={INK}
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  );
}

function WorriedFace() {
  return (
    <>
      <Eyes y={51} />
      <path
        d="M94 44l7 2M116 44l-7 2"
        stroke={INK}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M100 61q5-4 10 0"
        stroke={INK}
        strokeWidth="2.6"
        fill="none"
        strokeLinecap="round"
      />
    </>
  );
}

const FACES: Record<ScoutMood, ComponentType> = {
  rest: RestFace,
  happy: HappyFace,
  searching: SearchingFace,
  worried: WorriedFace,
};

function ScoutFace({ mood }: { mood: ScoutMood }) {
  const Face = FACES[mood];
  return <Face />;
}

function ScoutIllustration({
  size = 120,
  mood = "rest",
}: ScoutIllustrationProps) {
  return (
    <svg
      data-slot="scout-illustration"
      aria-hidden="true"
      data-mood={mood}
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
      <ScoutFace mood={mood} />
    </svg>
  );
}

export { ScoutIllustration, type ScoutMood };
