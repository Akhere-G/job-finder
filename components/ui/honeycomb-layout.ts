export const HONEYCOMB_CELL_RADIUS = 40;
const CLEAR_HEIGHT = 60;
const GROWTH_HEIGHT = 3600;
const CLUSTER_SPACING = 2;
const CLUSTER_WEIGHT = 0.8;
const NOISE_SAMPLE_SIZE = 64;
const GROWTH_CURVE = 1.8;
const START_FILL = 0.12;
const EARLY_FILL = 0.3;
const EARLY_RAMP_START = 100;
const EARLY_RAMP_END = 220;
const ACCENT_CURVE = 2;
const TOP_OPACITY = 0.5;
const OPACITY_RAMP_START = 400;
const OPACITY_RAMP_END = 800;
const BOTTOM_OPACITY = 1;
const TOP_ACCENT_SHARE = 0.05;
const BOTTOM_ACCENT_SHARE = 0.5;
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
  return between(
    hashUnit(column, row, JITTER_SALT),
    clusterNoise(column, row),
    CLUSTER_WEIGHT,
  );
}

function sortedNoiseSample(phase: number): number[] {
  const sample: number[] = [];
  for (let row = phase; row < NOISE_SAMPLE_SIZE; row += CLUSTER_SPACING) {
    for (let column = 0; column < NOISE_SAMPLE_SIZE; column++) {
      sample.push(cellNoise(column, row));
    }
  }
  return sample.sort((first, second) => first - second);
}

function sortedNoiseByPhase(): number[][] {
  const samples: number[][] = [];
  for (let phase = 0; phase < CLUSTER_SPACING; phase++) {
    samples.push(sortedNoiseSample(phase));
  }
  return samples;
}

const SORTED_NOISE_BY_PHASE = sortedNoiseByPhase();

function thresholdForFill(fill: number, row: number): number {
  if (fill <= 0) return Infinity;
  if (fill >= 1) return -Infinity;
  const sorted = SORTED_NOISE_BY_PHASE[row % CLUSTER_SPACING];
  return sorted[Math.floor((1 - fill) * sorted.length)];
}

function opacityFor(y: number): number {
  const opacity = between(
    TOP_OPACITY,
    BOTTOM_OPACITY,
    ramp(y, OPACITY_RAMP_START, OPACITY_RAMP_END),
  );
  return Math.round(opacity * OPACITY_PRECISION) / OPACITY_PRECISION;
}

function ramp(y: number, start: number, end: number): number {
  return smooth(Math.min(1, Math.max(0, (y - start) / (end - start))));
}

function fillFor(y: number, progress: number): number {
  const early = between(
    START_FILL,
    EARLY_FILL,
    ramp(y, EARLY_RAMP_START, EARLY_RAMP_END),
  );
  return early + (1 - EARLY_FILL) * progress ** GROWTH_CURVE;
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

export function layoutHoneycomb(
  width: number,
  height: number,
): HoneycombCell[] {
  const cells: HoneycombCell[] = [];
  const columnWidth = Math.sqrt(3) * HONEYCOMB_CELL_RADIUS;
  const rowHeight = 1.5 * HONEYCOMB_CELL_RADIUS;
  for (let row = 0; row * rowHeight <= height + HONEYCOMB_CELL_RADIUS; row++) {
    const y = row * rowHeight;
    if (y < CLEAR_HEIGHT) continue;
    const progress = Math.min(1, (y - CLEAR_HEIGHT) / GROWTH_HEIGHT);
    const threshold = thresholdForFill(fillFor(y, progress), row);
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
        opacity: opacityFor(y),
      });
    }
  }
  return cells;
}
