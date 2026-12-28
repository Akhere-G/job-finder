"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  HONEYCOMB_CELL_RADIUS,
  layoutHoneycomb,
  type HoneycombCell,
  type HoneycombTone,
} from "./honeycomb-layout";

const CELL_GAP = 2.5;
const SIZE_STEP = 16;
const PATH_PRECISION = 10;
const CELL_PATH_ID = "hc";

const TONE_CLASSES: Record<HoneycombTone, string> = {
  accent: "fill-primary",
  light: "fill-hill",
  deep: "fill-hill2",
};

const TONES: HoneycombTone[] = ["deep", "light", "accent"];

type ArtSize = { width: number; height: number };

function hexagonPath(radius: number): string {
  const halfWidth =
    Math.round((Math.sqrt(3) / 2) * radius * PATH_PRECISION) / PATH_PRECISION;
  const half = radius / 2;
  return `M0 ${-radius}L${halfWidth} ${-half}V${half}L0 ${radius}L${-halfWidth} ${half}V${-half}Z`;
}

function stepped(value: number): number {
  return Math.round(value / SIZE_STEP) * SIZE_STEP;
}

function groupByTone(
  cells: HoneycombCell[],
): Record<HoneycombTone, HoneycombCell[]> {
  const groups: Record<HoneycombTone, HoneycombCell[]> = {
    accent: [],
    light: [],
    deep: [],
  };
  for (const cell of cells) groups[cell.tone].push(cell);
  return groups;
}

function useArtSize(target: RefObject<SVGSVGElement | null>): ArtSize | null {
  const [size, setSize] = useState<ArtSize | null>(null);
  useEffect(() => {
    const element = target.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const width = stepped(entry.contentRect.width);
      const height = stepped(entry.contentRect.height);
      setSize((current) =>
        current?.width === width && current.height === height
          ? current
          : { width, height },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [target]);
  return size;
}

function HoneycombGround({ className }: { className?: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const size = useArtSize(svgRef);
  const groups = useMemo(
    () => groupByTone(size ? layoutHoneycomb(size.width, size.height) : []),
    [size],
  );

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      focusable="false"
      data-slot="honeycomb-ground"
      className={className}
      viewBox={size ? `0 0 ${size.width} ${size.height}` : undefined}
      preserveAspectRatio="xMidYMin slice"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <path
          id={CELL_PATH_ID}
          d={hexagonPath(HONEYCOMB_CELL_RADIUS - CELL_GAP)}
        />
      </defs>
      {TONES.map((tone) => (
        <g key={tone} className={TONE_CLASSES[tone]}>
          {groups[tone].map((cell) => (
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
