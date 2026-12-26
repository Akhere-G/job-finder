import type { ComponentType } from "react";

const HEIGHT_RATIO = 0.88;
const OUTLINE = 4.5;
const LINE = 3.6;
const ARM = 5;
const BODY = "M100 60a58 56 0 1 0 0.01 0Z";
const STRIPES =
  "M45.08 134H154.92A58 56 0 0 1 148.3 147H51.7A58 56 0 0 1 45.08 134ZM60.49 157H139.51A58 56 0 0 1 115.37 170H84.63A58 56 0 0 1 60.49 157Z";

type ScoutMood = "rest" | "happy" | "searching" | "worried";

type ScoutIllustrationProps = {
  size?: number;
  mood?: ScoutMood;
};

function Line({ d, width = LINE }: { d: string; width?: number }) {
  return (
    <path
      d={d}
      className="stroke-foreground"
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  );
}

function Ground() {
  return <ellipse cx="100" cy="184" rx="54" ry="8" className="fill-hill2" />;
}

function Body({ wingsUp = false }: { wingsUp?: boolean }) {
  const wingY = wingsUp ? 54 : 62;
  return (
    <>
      <ellipse
        cx="68"
        cy={wingY}
        rx="27"
        ry="17"
        transform={`rotate(-32 68 ${wingY})`}
        className="fill-surface stroke-foreground"
        strokeWidth="4"
      />
      <ellipse
        cx="132"
        cy={wingY}
        rx="27"
        ry="17"
        transform={`rotate(32 132 ${wingY})`}
        className="fill-surface stroke-foreground"
        strokeWidth="4"
      />
      <path
        d={`M60 ${wingY + 4}q8-6 18-4M140 ${wingY + 4}q-8-6-18-4`}
        className="stroke-divider"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />
      <Line d="M88 64q-6-20-16-30M112 64q6-20 16-30" width={4} />
      <circle cx="71" cy="33" r="6" className="fill-foreground" />
      <circle cx="129" cy="33" r="6" className="fill-foreground" />
      <path d={BODY} className="fill-primary" />
      <path d={STRIPES} className="fill-foreground" />
      <ellipse
        cx="80"
        cy="78"
        rx="20"
        ry="10"
        className="fill-primary-soft"
        opacity="0.6"
      />
      <path
        d={BODY}
        className="stroke-foreground"
        strokeWidth={OUTLINE}
        fill="none"
      />
    </>
  );
}

function Cheeks() {
  return (
    <>
      <ellipse
        cx="68"
        cy="114"
        rx="8.5"
        ry="5"
        className="fill-primary-border"
        opacity="0.35"
      />
      <ellipse
        cx="132"
        cy="114"
        rx="8.5"
        ry="5"
        className="fill-primary-border"
        opacity="0.35"
      />
    </>
  );
}

function Eyes({ dx = 0, dy = 0 }: { dx?: number; dy?: number }) {
  return (
    <>
      <ellipse
        cx={82 + dx}
        cy={100 + dy}
        rx="6.2"
        ry="7.4"
        className="fill-foreground"
      />
      <ellipse
        cx={118 + dx}
        cy={100 + dy}
        rx="6.2"
        ry="7.4"
        className="fill-foreground"
      />
      <circle cx={84 + dx} cy={97 + dy} r="2.2" className="fill-surface" />
      <circle cx={120 + dx} cy={97 + dy} r="2.2" className="fill-surface" />
    </>
  );
}

function Sparkle({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <path
      d={`M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`}
      className="fill-primary-hover"
    />
  );
}

function Hexagon({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const points: string[] = [];
  for (let corner = 0; corner < 6; corner++) {
    const angle = ((corner * 60 - 90) * Math.PI) / 180;
    points.push(
      `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`,
    );
  }
  return (
    <polygon
      points={points.join(" ")}
      className="fill-primary-soft stroke-foreground"
      strokeWidth="4"
      strokeLinejoin="round"
    />
  );
}

function RestScout() {
  return (
    <>
      <Ground />
      <Body />
      <Line d="M75 101q7 6 14 0M111 101q7 6 14 0" width={4} />
      <Cheeks />
      <Line d="M94 116q6 5 12 0" />
      <Line d="M150 128q6 4 4 10" width={ARM} />
      <Line d="M163 116q6 0 6 6q0 6-6 6" />
      <rect
        x="139"
        y="112"
        width="25"
        height="24"
        rx="5"
        className="fill-surface stroke-foreground"
        strokeWidth={LINE}
      />
      <rect
        x="143"
        y="116"
        width="17"
        height="5"
        rx="2"
        className="fill-primary-soft"
      />
      <path
        d="M146 104q-4-6 0-12M155 104q-4-6 0-12"
        className="stroke-primary-border"
        strokeWidth="2.6"
        strokeLinecap="round"
        fill="none"
      />
    </>
  );
}

function HappyScout() {
  return (
    <>
      <Ground />
      <Sparkle x={30} y={46} s={9} />
      <Sparkle x={172} y={40} s={7} />
      <Sparkle x={170} y={92} s={5} />
      <Line d="M46 112q-14-8-16-26" width={ARM} />
      <Line d="M154 112q14-8 16-26" width={ARM} />
      <Body wingsUp />
      <Eyes />
      <Cheeks />
      <path
        d="M86 113q14 16 28 0Z"
        className="fill-foreground stroke-foreground"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </>
  );
}

function SearchingScout() {
  return (
    <>
      <ellipse cx="100" cy="184" rx="48" ry="8" className="fill-hill2" />
      <path
        d="M8 168q22-50 48-30"
        className="stroke-primary-border"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="1 9"
        fill="none"
      />
      <g transform="rotate(-6 100 116)">
        <Body />
        <Eyes dx={5} />
        <Cheeks />
        <Line d="M97 118h12" />
        <Line d="M150 130q8-2 10-10" width={ARM} />
      </g>
      <circle
        cx="160"
        cy="104"
        r="21"
        className="fill-surface stroke-foreground"
        fillOpacity="0.75"
        strokeWidth={ARM}
      />
      <Line d="M175 119l14 14" width={9} />
    </>
  );
}

function WorriedScout() {
  return (
    <>
      <Ground />
      <Body />
      <Line d="M71 88l14-5M129 88l-14-5" width={3.8} />
      <Eyes dy={3} />
      <Cheeks />
      <Line d="M88 121q4-5 8 0q4 5 8 0q4-5 8 0" />
      <path
        d="M150 74q-7 10-7 15a7 7 0 0 0 14 0q0-5-7-15Z"
        className="fill-surface stroke-foreground"
        strokeWidth="3"
      />
      <Line d="M52 140q-6 4-10 4" width={ARM} />
      <Hexagon cx={40} cy={150} r={20} />
      <Line d="M40 130l-4 10l7 5l-5 9l4 6" width={3} />
    </>
  );
}

const SCOUTS: Record<ScoutMood, ComponentType> = {
  rest: RestScout,
  happy: HappyScout,
  searching: SearchingScout,
  worried: WorriedScout,
};

function ScoutIllustration({
  size = 120,
  mood = "rest",
}: ScoutIllustrationProps) {
  const Scout = SCOUTS[mood];
  return (
    <svg
      data-slot="scout-illustration"
      aria-hidden="true"
      data-mood={mood}
      width={size}
      height={Math.round(size * HEIGHT_RATIO)}
      viewBox="0 20 200 176"
    >
      <Scout />
    </svg>
  );
}

export { ScoutIllustration, type ScoutMood };
