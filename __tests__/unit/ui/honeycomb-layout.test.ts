import { describe, expect, it } from "vitest";
import {
  HONEYCOMB_CELL_RADIUS,
  HONEYCOMB_CLEAR_SHARE,
  layoutHoneycomb,
  type HoneycombCell,
} from "@/components/ui/honeycomb-layout";

const PAGE_WIDTH = 1440;
const LONG_PAGE_HEIGHT = 4000;
const SHORT_PAGE_HEIGHT = 900;
const BAND_COUNT = 4;
const MIN_TOP_CLUSTERS = 3;
const MAX_TOP_CLUSTER_SHARE = 0.5;
const MIN_BOTTOM_CONNECTED_SHARE = 0.9;
const WIDE_PAGE_WIDTH = 2560;
const TALL_PAGE_HEIGHT = 8000;
const MAX_CELLS = 6000;

function bands(cells: HoneycombCell[]): HoneycombCell[][] {
  let top = Infinity;
  let bottom = -Infinity;
  for (const cell of cells) {
    top = Math.min(top, cell.y);
    bottom = Math.max(bottom, cell.y);
  }
  const bandHeight = (bottom - top) / BAND_COUNT;
  const result: HoneycombCell[][] = [];
  for (let band = 0; band < BAND_COUNT; band++) result.push([]);
  for (const cell of cells) {
    const band = Math.min(
      BAND_COUNT - 1,
      Math.floor((cell.y - top) / bandHeight),
    );
    result[band].push(cell);
  }
  return result;
}

function clusterSizes(cells: HoneycombCell[]): number[] {
  const touching = 2 * HONEYCOMB_CELL_RADIUS;
  const seen = new Set<HoneycombCell>();
  const sizes: number[] = [];
  for (const start of cells) {
    if (seen.has(start)) continue;
    seen.add(start);
    const queue = [start];
    let size = 0;
    while (queue.length > 0) {
      const cell = queue.pop();
      if (!cell) break;
      size += 1;
      for (const other of cells) {
        if (seen.has(other)) continue;
        if (Math.hypot(other.x - cell.x, other.y - cell.y) <= touching) {
          seen.add(other);
          queue.push(other);
        }
      }
    }
    sizes.push(size);
  }
  return sizes;
}

function average(values: number[]): number {
  let total = 0;
  for (const value of values) total += value;
  return total / values.length;
}

describe("layoutHoneycomb", () => {
  it("leaves the top of the page clear on long and short pages", () => {
    for (const height of [LONG_PAGE_HEIGHT, SHORT_PAGE_HEIGHT]) {
      const cells = layoutHoneycomb(PAGE_WIDTH, height);

      expect(cells.length).toBeGreaterThan(0);
      for (const cell of cells) {
        expect(cell.y).toBeGreaterThanOrEqual(height * HONEYCOMB_CLEAR_SHARE);
      }
    }
  });

  it("fills more of the page further down, ending in full rows", () => {
    const cells = layoutHoneycomb(PAGE_WIDTH, LONG_PAGE_HEIGHT);
    const counts = bands(cells).map((band) => band.length);

    for (let band = 1; band < counts.length; band++) {
      expect(counts[band]).toBeGreaterThan(counts[band - 1]);
    }
    let lowest = -Infinity;
    for (const cell of cells) lowest = Math.max(lowest, cell.y);
    const bottomRow = cells.filter((cell) => cell.y === lowest);
    const columnWidth = Math.sqrt(3) * HONEYCOMB_CELL_RADIUS;
    expect(bottomRow.length).toBeGreaterThanOrEqual(
      Math.floor(PAGE_WIDTH / columnWidth),
    );
  });

  it("starts as small separate clusters that join into one connected comb", () => {
    const [topBand, , , bottomBand] = bands(
      layoutHoneycomb(PAGE_WIDTH, LONG_PAGE_HEIGHT),
    );
    const topClusters = clusterSizes(topBand);
    const bottomClusters = clusterSizes(bottomBand);

    expect(topClusters.length).toBeGreaterThanOrEqual(MIN_TOP_CLUSTERS);
    expect(Math.max(...topClusters) / topBand.length).toBeLessThanOrEqual(
      MAX_TOP_CLUSTER_SHARE,
    );
    expect(Math.max(...bottomClusters) / bottomBand.length).toBeGreaterThan(
      MIN_BOTTOM_CONNECTED_SHARE,
    );
  });

  it("gets darker and more gold further down", () => {
    const [topBand, , , bottomBand] = bands(
      layoutHoneycomb(PAGE_WIDTH, LONG_PAGE_HEIGHT),
    );
    const share = (band: HoneycombCell[], tone: HoneycombCell["tone"]) =>
      band.filter((cell) => cell.tone === tone).length / band.length;

    expect(average(topBand.map((cell) => cell.opacity))).toBeLessThan(
      average(bottomBand.map((cell) => cell.opacity)),
    );
    expect(share(topBand, "accent")).toBeLessThan(share(bottomBand, "accent"));
    expect(share(topBand, "light")).toBeGreaterThan(share(bottomBand, "light"));
  });

  it("draws the same cells for the same page size", () => {
    expect(layoutHoneycomb(PAGE_WIDTH, LONG_PAGE_HEIGHT)).toEqual(
      layoutHoneycomb(PAGE_WIDTH, LONG_PAGE_HEIGHT),
    );
  });

  it("stays a modest number of cells on a wide, very long page", () => {
    expect(
      layoutHoneycomb(WIDE_PAGE_WIDTH, TALL_PAGE_HEIGHT).length,
    ).toBeLessThanOrEqual(MAX_CELLS);
  });
});
