"use client";

/*
 * Rounded pie chart (Panelo UI), adapted for this project:
 * - Plain JS (types stripped); `cn` reuses the app util.
 * - `data` items may carry an explicit `color`; otherwise slices are shaded
 *   by rank (largest = darkest) as in the original.
 * - Wedge geometry is clamped for dominant (>95%) and tiny (<6%) slices, and
 *   a single 100% slice renders as a full circle instead of a degenerate wedge.
 * - Theme vars here are HSL channel triplets, so color-mix wraps them in hsl().
 */
import { useId, useState } from "react";
import { cn } from "@/lib/utils";

const SIZE = 240;
const R = 112; // outer radius, corners included
const ROUND = 13; // corner radius
const GAP = 7; // space between slices

/** Polar to x/y, with 0 at twelve o'clock going clockwise. */
const at = (angle, radius) => [SIZE / 2 + radius * Math.sin(angle), SIZE / 2 - radius * Math.cos(angle)];

/** The inset wedge: edges pushed in by ROUND + GAP/2, outer arc pulled in by ROUND. */
function wedge(start, end) {
  const sweep = end - start;
  const inset = ROUND + GAP / 2;
  const r = R - ROUND;
  if (sweep >= 2 * Math.PI - 1e-4) {
    // Full circle: two arcs (a single wedge path degenerates at 360°).
    return `M ${SIZE / 2} ${SIZE / 2 - R} A ${R} ${R} 0 1 1 ${SIZE / 2 - 0.01} ${SIZE / 2 - R} Z`;
  }
  const apexRadius = Math.min(inset / Math.sin(Math.min(sweep, 2 * Math.PI - 1e-6) / 2), R);
  const apex = at(start + sweep / 2, apexRadius);
  // Clamp the corner trim so tiny slices don't invert (start+trim >= end-trim).
  const trim = Math.min(Math.asin(Math.min(1, inset / r)), Math.max(0, sweep / 2 - 0.01));
  const a = at(start + trim, r);
  const b = at(end - trim, r);
  const large = sweep - 2 * trim > Math.PI ? 1 : 0;
  return `M${apex[0]},${apex[1]} L${a[0]},${a[1]} A${r},${r} 0 ${large} 1 ${b[0]},${b[1]} Z`;
}

export function PieChart({ data = [], title = "Chart", className }) {
  const [active, setActive] = useState(null);
  const titleId = useId();
  const total = data.reduce((sum, d) => sum + d.value, 0);

  // Shade by size when no explicit color is given: largest share = full ink.
  const rank = [...data.keys()].sort((x, y) => data[y].value - data[x].value);
  const shade = (i) => {
    const step = rank.indexOf(i) / Math.max(1, data.length - 1);
    return Math.round(88 - step * 66);
  };

  let cursor = 0;
  const slices = data.map((d, i) => {
    const start = (cursor / total) * 2 * Math.PI;
    cursor += d.value;
    const end = (cursor / total) * 2 * Math.PI;
    const mid = (start + end) / 2;
    const share = total > 0 ? d.value / total : 0;
    const pos = at(mid, R * (share < 0.1 ? 0.74 : share > 0.4 ? 0.5 : 0.64));
    const lift = at(mid, 7);
    const fill = d.color ?? `color-mix(in oklab, hsl(var(--foreground)) ${shade(i)}%, hsl(var(--card)))`;
    return {
      ...d,
      i,
      path: wedge(start, end),
      pos,
      lift: [lift[0] - SIZE / 2, lift[1] - SIZE / 2],
      pct: Math.round(share * 100),
      share,
      fill,
      labelFill: d.color ? "#fff" : shade(i) > 40 ? "hsl(var(--card))" : "hsl(var(--foreground))",
    };
  });

  return (
    <section aria-labelledby={titleId} className={cn("flex flex-col gap-5", className)}>
      <h2 id={titleId} className="text-base leading-6 font-medium tracking-tight">
        {title}
      </h2>
      <div className="flex flex-col items-center gap-6">
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label={`${title}: ${slices.map((s) => `${s.label} ${s.value} (${s.pct}%)`).join(", ")}`}
          className="w-full max-w-[260px] shrink-0 overflow-visible"
          onPointerLeave={() => setActive(null)}
        >
          {slices.map((s) => {
            const on = active === s.i;
            return (
              <g
                key={s.label}
                onPointerEnter={() => setActive(s.i)}
                className="transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none"
                style={{
                  transform: on ? `translate(${s.lift[0]}px, ${s.lift[1]}px)` : undefined,
                  opacity: active === null || on ? 1 : 0.55,
                }}
              >
                <path d={s.path} fill={s.fill} stroke={s.fill} strokeWidth={ROUND * 2} strokeLinejoin="round" />
                {s.share >= 0.06 && (
                  <text
                    x={s.pos[0]}
                    y={s.pos[1]}
                    textAnchor="middle"
                    dominantBaseline="central"
                    aria-hidden
                    className="text-[11px] font-semibold tabular-nums"
                    fill={s.labelFill}
                  >
                    {s.pct}%
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <ul className="grid w-full max-w-[260px] gap-1">
          {[...slices]
            .sort((x, y) => y.value - x.value)
            .map((s) => (
              <li key={s.label}>
                <div
                  onPointerEnter={() => setActive(s.i)}
                  onPointerLeave={() => setActive(null)}
                  aria-label={`${s.label}: ${s.value}, ${s.pct}%`}
                  className={cn(
                    "flex h-9 w-full cursor-default items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors",
                    active === s.i ? "bg-muted" : "hover:bg-muted/60"
                  )}
                >
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-[3px]"
                    style={{ background: s.fill }}
                  />
                  <span className="flex-1 truncate text-start text-foreground/85">{s.label}</span>
                  <span className="font-mono text-[12px] font-medium tabular-nums">{s.pct}%</span>
                </div>
              </li>
            ))}
        </ul>
      </div>
    </section>
  );
}
