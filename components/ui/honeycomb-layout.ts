export const HONEYCOMB_CELL_RADIUS = 40;
export const HONEYCOMB_CLEAR_SHARE = 0.08;

const MIN_CLEAR_HEIGHT = 160;
const FULL_SHARE = 0.95;
const MIN_GROWTH_ROWS = 3;
const CLUSTER_SPACING = 2;
const CLUSTER_WEIGHT = 0.8;
const NOISE_FLOOR = 0.2;
const NOISE_CEILING = 0.8;
const GROWTH_CURVE = 1.2;
const ACCENT_CURVE = 2;
const TOP_OPACITY = 0.1;
const OPACITY_CURVE = 1.4;
const BOTTOM_OPACITY = 1;
const TOP_ACCENT_SHARE = 0.01;
const BOTTOM_ACCENT_SHARE = 0.4;
const TOP_LIGHT_SHARE = 0.7;
const BOTTOM_LIGHT_SHARE = 0.25;
const CLUSTER_SALT = 1;
const JITTER_SALT = 2;
const TONE_SALT = 3;
const HASH_X = 374761393;
const HASH_Y = 668265263;
const HASH_SALT = 1442695041;
const HASH_MIX_FIRST = 0x85ebca6b;
const HASH_MIX_SECOND = 0xc2b2ae35;
const HASH_RANGE = 4294967296;
const OPACITY_PRECISION = 100;

export type HoneycombTone = "accent" | "light" | "deep";

export type HoneycombCell = {
  x: number;
  y: number;
  tone: HoneycombTone;
  opacity: number;
};

function hashUnit(column: number, row: number, salt: number): number {
  let hash = Math.imul(column, HASH_X) + Math.imul(row, HASH_Y);
  hash = (hash + Math.imul(salt, HASH_SALT)) | 0;
  hash ^= hash >>> 16;
  hash = Math.imul(hash, HASH_MIX_FIRST);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, HASH_MIX_SECOND);
  hash ^= hash >>> 16;
  return (hash >>> 0) / HASH_RANGE;
}

function smooth(value: number): number {
  return value * value * (3 - 2 * value);
}

function between(start: number, end: number, progress: number): number {
  return start + (end - start) * progress;
}

function clusterNoise(column: number, row: number): number {
  const left = Math.floor(column / CLUSTER_SPACING);
  const top = Math.floor(row / CLUSTER_SPACING);
  const across = smooth(column / CLUSTER_SPACING - left);
  const down = smooth(row / CLUSTER_SPACING - top);
  const upper = between(
    hashUnit(left, top, CLUSTER_SALT),
    hashUnit(left + 1, top, CLUSTER_SALT),
    across,
  );
  const lower = between(
    hashUnit(left, top + 1, CLUSTER_SALT),
    hashUnit(left + 1, top + 1, CLUSTER_SALT),
    across,
  );
  return between(upper, lower, down);
}

function cellNoise(column: number, row: number): number {
  const noise = between(
    hashUnit(column, row, JITTER_SALT),
    clusterNoise(column, row),
    CLUSTER_WEIGHT,
  );
  const stretched = (noise - NOISE_FLOOR) / (NOISE_CEILING - NOISE_FLOOR);
  return Math.min(1, Math.max(0, stretched));
}

function toneFor(column: number, row: number, progress: number): HoneycombTone {
  const roll = hashUnit(column, row, TONE_SALT);
  const accentShare = between(
    TOP_ACCENT_SHARE,
    BOTTOM_ACCENT_SHARE,
    progress ** ACCENT_CURVE,
  );
  if (roll < accentShare) return "accent";
  const lightShare = between(TOP_LIGHT_SHARE, BOTTOM_LIGHT_SHARE, progress);
  return roll < accentShare + lightShare ? "light" : "deep";
}

function growthRange(height: number, rowHeight: number) {
  const start = Math.max(height * HONEYCOMB_CLEAR_SHARE, MIN_CLEAR_HEIGHT);
  const end = Math.max(
    height * FULL_SHARE,
    start + MIN_GROWTH_ROWS * rowHeight,
  );
  return { start, end };
}

export function layoutHoneycomb(
  width: number,
  height: number,
): HoneycombCell[] {
  const cells: HoneycombCell[] = [];
  const columnWidth = Math.sqrt(3) * HONEYCOMB_CELL_RADIUS;
  const rowHeight = 1.5 * HONEYCOMB_CELL_RADIUS;
  const growth = growthRange(height, rowHeight);
  for (let row = 0; row * rowHeight <= height + HONEYCOMB_CELL_RADIUS; row++) {
    const y = row * rowHeight;
    if (y < growth.start) continue;
    const progress = Math.min(
      1,
      (y - growth.start) / (growth.end - growth.start),
    );
    const threshold = 1 - progress ** GROWTH_CURVE;
    const offset = row % 2 === 0 ? 0 : columnWidth / 2;
    for (
      let column = -1;
      column * columnWidth <= width + columnWidth;
      column++
    ) {
      if (cellNoise(column, row) < threshold) continue;
      cells.push({
        x: Math.round(column * columnWidth + offset),
        y: Math.round(y),
        tone: toneFor(column, row, progress),
        opacity:
          Math.round(
            between(TOP_OPACITY, BOTTOM_OPACITY, progress ** OPACITY_CURVE) *
              OPACITY_PRECISION,
          ) / OPACITY_PRECISION,
      });
    }
  }
  return cells;
}
