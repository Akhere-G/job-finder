const ART_WIDTH = 2400;
const ART_HEIGHT = 280;
const CELL_RADIUS = 54;
const CELL_GAP = 3;
const GROUND_LEVEL = 70;
const GROUND_WAVE_HEIGHT = 40;
const GROUND_WAVE_LENGTH = 260;
const FADE_DEPTH = 160;
const MIN_OPACITY = 0.55;
const RANDOM_SEED = 21;
const RANDOM_MODULUS = 2147483647;
const RANDOM_MULTIPLIER = 16807;
const ACCENT_SHARE = 0.12;
const LIGHT_SHARE = 0.4;

type CellTone = "accent" | "light" | "deep";

type Cell = { x: number; y: number; opacity: number };

const TONE_CLASSES: Record<CellTone, string> = {
  accent: "fill-primary",
  light: "fill-hill",
  deep: "fill-hill2",
};

const TONES: CellTone[] = ["deep", "light", "accent"];

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * RANDOM_MULTIPLIER) % RANDOM_MODULUS;
    return state / RANDOM_MODULUS;
  };
}

function hexagonPath(radius: number): string {
  const halfWidth = (Math.sqrt(3) / 2) * radius;
  const half = radius / 2;
  return `M0 ${-radius}L${halfWidth} ${-half}V${half}L0 ${radius}L${-halfWidth} ${half}V${-half}Z`;
}

function toneFor(roll: number): CellTone {
  if (roll < ACCENT_SHARE) return "accent";
  if (roll < LIGHT_SHARE) return "light";
  return "deep";
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function layoutCells(): Record<CellTone, Cell[]> {
  const cells: Record<CellTone, Cell[]> = { accent: [], light: [], deep: [] };
  const random = seededRandom(RANDOM_SEED);
  const columnWidth = Math.sqrt(3) * CELL_RADIUS;
  const rowHeight = 1.5 * CELL_RADIUS;
  for (let row = 0; row * rowHeight < ART_HEIGHT + CELL_RADIUS; row++) {
    const offset = row % 2 === 0 ? 0 : columnWidth / 2;
    for (
      let column = -1;
      column * columnWidth < ART_WIDTH + columnWidth;
      column++
    ) {
      const x = column * columnWidth + offset;
      const y = row * rowHeight;
      const ground =
        GROUND_LEVEL + GROUND_WAVE_HEIGHT * Math.sin(x / GROUND_WAVE_LENGTH);
      if (y < ground) continue;
      const depth = Math.min(1, (y - ground) / FADE_DEPTH);
      const opacity = round(MIN_OPACITY + (1 - MIN_OPACITY) * depth);
      cells[toneFor(random())].push({ x: round(x), y: round(y), opacity });
    }
  }
  return cells;
}

const CELLS = layoutCells();
const CELL_PATH_ID = "honeycomb-cell";

function HoneycombGround({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-slot="honeycomb-ground"
      className={className}
      viewBox={`0 0 ${ART_WIDTH} ${ART_HEIGHT}`}
      preserveAspectRatio="xMidYMax slice"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <path id={CELL_PATH_ID} d={hexagonPath(CELL_RADIUS - CELL_GAP)} />
      </defs>
      {TONES.map((tone) => (
        <g key={tone} className={TONE_CLASSES[tone]}>
          {CELLS[tone].map((cell) => (
            <use
              key={`${cell.x},${cell.y}`}
              href={`#${CELL_PATH_ID}`}
              x={cell.x}
              y={cell.y}
              opacity={cell.opacity < 1 ? cell.opacity : undefined}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}

export { HoneycombGround };
