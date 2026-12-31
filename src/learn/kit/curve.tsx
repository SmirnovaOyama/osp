import { useRef, type ReactNode } from 'react';
import { useRailPress } from '../../hooks/useRailPress';
import { useWidth } from './graph';
import { ink } from './figures';
import { useUnit } from './size';

/* How one number goes with another, as a thin line on two hairlines. With
   `onAt`, a finger run along it reads it off. */

export interface CurveLine {
    name?: string;
    k?: number;
    /** In order of x. */
    points: readonly (readonly [x: number, y: number])[];
    /** Goes up and down in steps, as a count does. */
    steps?: boolean;
}

/** The y of a line at `x`, between the two points it lies between. */
export function readAt(line: CurveLine, x: number): number {
    const p = line.points;
    if (x <= p[0][0]) return p[0][1];
    for (let i = 1; i < p.length; i++)
        if (x <= p[i][0]) {
            if (line.steps) return x === p[i][0] ? p[i][1] : p[i - 1][1];
            const t = (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0] || 1);
            return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t;
        }
    return p[p.length - 1][1];
}

export function Curve({ lines, x, y, h: high = 190, xName, yName, at, onAt, step = 0, marks = [], says }: {
    lines: CurveLine[];
    /** From where to where, across and up. */
    x: [number, number];
    y: [number, number];
    h?: number;
    xName: string;
    yName: string;
    /** Where it's being read. */
    at?: number;
    onAt?: (x: number) => void;
    /** Reads only at whole multiples of this. */
    step?: number;
    /** Places on x to point out. */
    marks?: { at: number; name: string }[];
    /** What stands beside the reading. */
    says?: (x: number) => ReactNode;
}) {
    const [box, w] = useWidth();
    const u = useUnit();
    const [h, TOP, FOOT] = [high * u, 26 * u, 24 * u];
    const px = (v: number) => ((v - x[0]) / (x[1] - x[0])) * w;
    const py = (v: number) => TOP + (1 - (v - y[0]) / (y[1] - y[0])) * (h - TOP - FOOT);
    const path = (l: CurveLine) => l.points.map(([a, b], i) => (i === 0 ? `M${px(a).toFixed(1)} ${py(b).toFixed(1)}` : l.steps ? `H${px(a).toFixed(1)}V${py(b).toFixed(1)}` : `L${px(a).toFixed(1)} ${py(b).toFixed(1)}`)).join('');
    const before = useRef(at ?? x[0]);
    const to = (v: number) => {
        const s = step ? Math.round(v / step) * step : v;
        onAt?.(Number(Math.min(x[1], Math.max(x[0], s)).toFixed(6)));
    };
    const press = useRailPress({
        begin: () => {
            before.current = at ?? x[0];
        },
        to: (el, cx) => {
            const r = el.getBoundingClientRect();
            to(x[0] + ((cx - r.left) / r.width) * (x[1] - x[0]));
        },
        undo: () => onAt?.(before.current),
        tap: true,
    });
    const live = !!onAt;
    const far = step || (x[1] - x[0]) / 40;
    return (
        <div
            ref={box}
            className="curve"
            data-live={live || undefined}
            style={{ height: h }}
            {...(live
                ? {
                      ...press,
                      role: 'slider',
                      tabIndex: 0,
                      'aria-label': xName,
                      'aria-valuemin': x[0],
                      'aria-valuemax': x[1],
                      'aria-valuenow': at,
                      onKeyDown: (e: React.KeyboardEvent) => {
                          const by = { ArrowRight: far, ArrowUp: far, ArrowLeft: -far, ArrowDown: -far }[e.key];
                          if (!by) return;
                          e.preventDefault();
                          to((at ?? x[0]) + by);
                      },
                  }
                : { role: 'img', 'aria-label': `${yName}随${xName}的变化` })}
        >
            <span className="curve-y">{yName}</span>
            <span className="curve-x">{xName}</span>
            {w > 0 && (
                <svg width={w} height={h} aria-hidden="true">
                    <path className="curve-axis" d={`M0 ${py(y[0])}H${w}`} />
                    {marks.map(m => (
                        <path key={m.name} className="curve-mark" d={`M${px(m.at)} ${TOP}V${py(y[0])}`} />
                    ))}
                    {lines.map((l, i) => (
                        <path key={l.name ?? i} className="curve-line" data-k={l.k ? '' : undefined} style={ink(l.k)} d={path(l)} />
                    ))}
                    {at !== undefined && <path className="curve-at" d={`M${px(at)} ${TOP}V${py(y[0])}`} />}
                    {at !== undefined && lines.map((l, i) => <circle key={l.name ?? i} className="curve-dot" data-k={l.k ? '' : undefined} style={ink(l.k)} cx={px(at)} cy={py(readAt(l, at))} r={4} />)}
                </svg>
            )}
            {w > 0 &&
                marks.map(m => (
                    <span key={m.name} className="curve-name" style={{ left: Math.min(w - 40, Math.max(0, px(m.at))) }} data-side={px(m.at) > w * 0.7 ? 'left' : undefined}>
                        {m.name}
                    </span>
                ))}
            {w > 0 && at !== undefined && says && (
                <span className="curve-says" style={{ left: px(at) }} data-side={px(at) > w * 0.55 ? 'left' : undefined}>
                    {says(at)}
                </span>
            )}
        </div>
    );
}

/** Names for lines, each in its own line's colour. */
export const Names = ({ items }: { items: { name: string; k: number }[] }) => (
    <p className="names">
        {items.map(i => (
            <span key={i.name} style={ink(i.k)}>
                {i.name}
            </span>
        ))}
    </p>
);
