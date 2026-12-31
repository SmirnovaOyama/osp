import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as Ptr, type ReactNode } from 'react';
import { play } from '../../lib/sound';
import { reducedMotion } from '../../lib/spring';
import { ink, type Tone } from './figures';
import { rem, unit, useUnit } from './size';

/* Things and the lines between them: processes and what they wait for, a tree
   of directories, who sends what to whom. Things stand where they're told, in
   % across and px down, and the lines find their way from edge to edge. */

export interface GraphNode {
    id: string;
    /** Its middle: across in %, down in px. */
    x: number;
    y: number;
    name: ReactNode;
    sub?: ReactNode;
    k?: number;
    tone?: Tone;
    /** A box (a program, a file), a round one (a process), or only words. */
    shape?: 'box' | 'round' | 'plain';
    /** Only its outline: a place that nobody has taken. */
    ghost?: boolean;
    /** Its size in px: 72 × 40 for a box, 44 for a round one. */
    w?: number;
    h?: number;
    /** Its name for a screen reader. */
    says?: string;
}

export interface GraphEdge {
    from: string;
    to: string;
    name?: string;
    k?: number;
    tone?: Tone;
    dash?: boolean;
    /** How far its middle is pulled aside, in px: for two lines between the same two. */
    bend?: number;
    /** No arrowhead. */
    plain?: boolean;
    /** Another line between the same two needs a key of its own. */
    id?: string;
}

const size = (n: GraphNode) => (n.shape === 'round' ? { w: n.w ?? 44, h: n.h ?? n.w ?? 44 } : { w: n.w ?? 72, h: n.h ?? 40 });

/** How wide the drawing is, in px. */
export function useWidth() {
    const box = useRef<HTMLDivElement>(null);
    const [w, setW] = useState(0);
    useLayoutEffect(() => {
        const el = box.current;
        if (!el) return;
        const measure = () => setW(el.clientWidth);
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    return [box, w] as const;
}

type XY = { x: number; y: number };
/** From the middle of `n` toward `p`, where its edge is. */
function rim(n: GraphNode, c: XY, p: XY, gap: number): XY {
    const { w, h } = size(n);
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const d = Math.hypot(dx, dy) || 1;
    const t = n.shape === 'round' ? w / 2 : Math.min(dx ? (w / 2 / Math.abs(dx)) * d : Infinity, dy ? (h / 2 / Math.abs(dy)) * d : Infinity);
    return { x: c.x + (dx / d) * (t + gap), y: c.y + (dy / d) * (t + gap) };
}

/** The line from one to the other, its arrowhead, and where its name goes. */
function way(a: GraphNode, b: GraphNode, w: number, bend = 0) {
    const p = { x: (a.x / 100) * w, y: a.y };
    const q = { x: (b.x / 100) * w, y: b.y };
    const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const mid = { x: (p.x + q.x) / 2 - ((q.y - p.y) / d) * bend * 2, y: (p.y + q.y) / 2 + ((q.x - p.x) / d) * bend * 2 };
    const s = rim(a, p, mid, 3);
    const e = rim(b, q, mid, 4);
    const back = Math.atan2(mid.y - e.y, mid.x - e.x);
    const head = [0.5, -0.5].map(t => `${(e.x + Math.cos(back + t) * 8).toFixed(1)} ${(e.y + Math.sin(back + t) * 8).toFixed(1)}`);
    return {
        line: `M${s.x.toFixed(1)} ${s.y.toFixed(1)}Q${mid.x.toFixed(1)} ${mid.y.toFixed(1)} ${e.x.toFixed(1)} ${e.y.toFixed(1)}`,
        head: `M${head[0]}L${e.x.toFixed(1)} ${e.y.toFixed(1)}L${head[1]}`,
        at: { x: (s.x + 2 * mid.x + e.x) / 4, y: (s.y + 2 * mid.y + e.y) / 4 },
    };
}

const SLOP = 6;

/** Lines drawn by hand: a stroke from one thing to another, or one pressed and then the other. */
function useJoin(nodes: readonly GraphNode[], w: number, join: ((from: string, to: string) => void) | undefined, can: (from: string, to: string) => boolean) {
    const [picked, pick] = useState<string>();
    const [pen, setPen] = useState<{ from: string; to?: string; x: number; y: number }>();
    const press = useRef<{ id: number; x: number; y: number; from: string; moved: boolean } | null>(null);
    const from = join ? pen?.from ?? picked : undefined;
    // What was picked may have gone meanwhile, or nothing may be joined just now.
    if (picked !== undefined && (!join || !nodes.some(n => n.id === picked))) pick(undefined);

    const make = (a: string, b: string) => {
        pick(undefined);
        if (can(a, b)) join!(a, b);
    };
    const under = (e: Ptr<HTMLElement>) => {
        const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.graph-node');
        return el && e.currentTarget.contains(el) ? el.dataset.id : undefined;
    };
    const end = () => {
        const s = press.current;
        press.current = null;
        setPen(undefined);
        return s;
    };
    return {
        from,
        /** Whether a line could be brought to it now. */
        open: (id: string) => from !== undefined && id !== from && can(from, id),
        /** The two ends of what's being drawn. */
        at: (id: string) => id === from || (pen !== undefined && id === pen.to),
        tap: (id: string) => {
            if (picked === undefined) play('lift');
            if (picked === undefined || picked === id) pick(picked === id ? undefined : id);
            else make(picked, id);
        },
        /** The loose end leaves its thing at the rim, as the lines do. */
        loose: () => {
            const n = pen && nodes.find(x => x.id === pen.from);
            if (!n) return undefined;
            const s = rim(n, { x: (n.x / 100) * w, y: n.y }, pen, 3);
            return `M${s.x.toFixed(1)} ${s.y.toFixed(1)}L${pen.x.toFixed(1)} ${pen.y.toFixed(1)}`;
        },
        on: join && {
            onPointerDown: (e: Ptr<HTMLElement>) => {
                const id = under(e);
                if (id !== undefined && e.isPrimary && !e.button) press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: id, moved: false };
            },
            onPointerMove: (e: Ptr<HTMLElement>) => {
                const s = press.current;
                if (s?.id !== e.pointerId) return;
                if (!s.moved) {
                    if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < SLOP) return;
                    s.moved = true;
                    play('lift');
                    pick(undefined);
                    try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                        /* let go of already */
                    }
                }
                const r = e.currentTarget.getBoundingClientRect();
                const z = r.width / e.currentTarget.offsetWidth || 1;
                const to = under(e);
                setPen({ from: s.from, to: to !== undefined && to !== s.from && can(s.from, to) ? to : undefined, x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z });
            },
            onPointerUp: (e: Ptr<HTMLElement>) => {
                if (press.current?.id !== e.pointerId) return;
                const to = under(e);
                const s = end()!;
                if (!s.moved) return;
                if (to !== undefined && to !== s.from) make(s.from, to);
                // The click that follows a stroke isn't a tap.
                const stop = (c: Event) => {
                    c.stopPropagation();
                    c.preventDefault();
                };
                window.addEventListener('click', stop, { capture: true, once: true });
                setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50);
            },
            onPointerCancel: (e: Ptr<HTMLElement>) => {
                if (press.current?.id === e.pointerId) end();
            },
        },
    };
}

export function Graph({
    h: high,
    nodes: things,
    edges = [],
    bands: strips = [],
    onNode,
    onEdge,
    onJoin,
    canJoin = () => true,
    label,
    children,
}: {
    h: number;
    nodes: GraphNode[];
    edges?: GraphEdge[];
    /** Stretches behind it all, with a name: user mode over kernel mode. */
    bands?: { name: string; from: number; to: number }[];
    onNode?: (id: string) => void;
    onEdge?: (e: GraphEdge) => void;
    /** The reader draws a line from one thing to another; leave it out while nothing may be drawn. What it does when there's one already is the lab's affair, and so is its sound. */
    onJoin?: (from: string, to: string) => void;
    canJoin?: (from: string, to: string) => boolean;
    label?: string;
    children?: ReactNode;
}) {
    const [box, w] = useWidth();
    const u = useUnit();
    const h = high * u;
    const nodes = things.map(n => {
        const s = size(n);
        return { ...n, y: n.y * u, w: s.w * u, h: s.h * u };
    });
    const bands = strips.map(b => ({ ...b, from: b.from * u, to: b.to * u }));
    const by = new Map(nodes.map(n => [n.id, n]));
    const hand = useJoin(nodes, w, onJoin, canJoin);
    const press = onJoin ? hand.tap : onNode;
    const loose = hand.loose();
    return (
        <div ref={box} className="graph" style={{ height: h }} role="group" aria-label={label} data-join={onJoin ? '' : undefined} {...hand.on}>
            {bands.map((b, i) => (
                <div key={i} className="graph-band" style={{ top: b.from, height: b.to - b.from }}>
                    <span>{b.name}</span>
                </div>
            ))}
            {w > 0 && (
                <svg width={w} height={h} aria-hidden="true">
                    {edges.map(e => {
                        const [a, b] = [by.get(e.from), by.get(e.to)];
                        if (!a || !b) return null;
                        const p = way(a, b, w, (e.bend ?? 0) * u);
                        return (
                            <g key={e.id ?? `${e.from}>${e.to}`} data-tone={e.tone} data-k={e.k ? '' : undefined} data-dash={e.dash || undefined} style={ink(e.k)} className="graph-edge">
                                <path d={p.line} pathLength={e.dash ? undefined : 1} />
                                {!e.plain && <path d={p.head} className="graph-head" />}
                                {onEdge && <path d={p.line} className="graph-hit" onClick={() => onEdge(e)} />}
                            </g>
                        );
                    })}
                    {loose && (
                        <g className="graph-edge" data-tone="on">
                            <path d={loose} />
                        </g>
                    )}
                </svg>
            )}
            {w > 0 &&
                edges.map(e => {
                    const [a, b] = [by.get(e.from), by.get(e.to)];
                    if (!e.name || !a || !b) return null;
                    const p = way(a, b, w, (e.bend ?? 0) * u).at;
                    // It stands on the page or on a band, and breaks its line with the same ground.
                    const band = bands.some(x => p.y > x.from && p.y < x.to);
                    return (
                        <span key={`n${e.id ?? `${e.from}>${e.to}`}`} className="graph-name" data-tone={e.tone} data-k={e.k ? '' : undefined} data-band={band || undefined} style={{ left: p.x, top: p.y, ...ink(e.k) }}>
                            {e.name}
                        </span>
                    );
                })}
            {nodes.map(n => {
                const s = size(n);
                const rest = { className: 'graph-node', 'data-id': n.id, 'data-shape': n.shape ?? 'box', 'data-ghost': n.ghost || undefined, 'data-open': hand.open(n.id) || undefined, 'data-end': hand.at(n.id) || undefined, 'data-tone': n.tone, 'data-k': n.k ? '' : undefined, style: { left: `${n.x}%`, top: n.y, width: s.w, minHeight: s.h, ...ink(n.k) } as CSSProperties, 'aria-label': n.says };
                const inside = (
                    <>
                        <span>{n.name}</span>
                        {n.sub !== undefined && <small>{n.sub}</small>}
                    </>
                );
                return press ? (
                    <button key={n.id} type="button" {...rest} aria-pressed={onJoin ? hand.from === n.id : undefined} onClick={() => press(n.id)}>
                        {inside}
                    </button>
                ) : (
                    <span key={n.id} {...rest}>
                        {inside}
                    </span>
                );
            })}
            {children}
        </div>
    );
}

/** What goes from one thing on a Graph to another: a word that sets out from
 *  `from` and stops at `to` each time `step` changes. */
export function Carried({ from, to, step, children, k }: { from: GraphNode; to: GraphNode; step: unknown; children: ReactNode; k?: number }) {
    const el = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
        const x = el.current;
        const wide = x?.parentElement?.clientWidth;
        if (!x || !wide || reducedMotion()) return;
        const dx = ((from.x - to.x) / 100) * wide;
        const dy = (from.y - to.y) * unit();
        const a = x.animate(
            [
                { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px)`, opacity: 0 },
                { opacity: 1, offset: 0.15 },
                { opacity: 1, offset: 0.85 },
                { transform: 'translate(-50%, -50%)', opacity: 0 },
            ],
            { duration: Math.min(1100, 500 + Math.hypot(dx, dy) * 1.6), easing: 'cubic-bezier(0.45, 0, 0.3, 1)' },
        );
        return () => a.cancel();
        // Once a step.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [step]);
    return (
        <span ref={el} className="graph-carried" style={{ left: `${to.x}%`, top: rem(to.y), ...ink(k) }} aria-hidden="true">
            {children}
        </span>
    );
}
