import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as Ptr, type ReactNode } from 'react';
import { play } from '../../lib/sound';
import { reducedMotion } from '../../lib/spring';
import { ink, type Tone } from './figures';
import { useWidth } from './graph';
import { lay, sag, type Box, type Plug } from './route';
import { useUnit } from './size';

/* A board of parts with sockets in them, and wires between the sockets. A
   wire is pulled from one to another, or the two are tapped one after the
   other; a wire that's tapped comes out. What it all does is the lab's to say:
   it's told how things are connected, and says what goes along which wire. */

export type Side = 'left' | 'right' | 'top' | 'bottom';
export interface Pin {
    id: string;
    /** Written beside it, inside the part. */
    name?: ReactNode;
    side: Side;
    /** Which way a signal passes through it. Two of a kind can't be joined; one without either goes with anything. */
    way?: 'in' | 'out';
    /** How many wires it takes: one for a way in, any number for a way out. */
    most?: number;
    /** What it is, for a screen reader: 「快表的输出端」. */
    says: string;
}
export interface Part {
    id: string;
    name: ReactNode;
    sub?: ReactNode;
    /** Its middle: across in %, down in px. */
    x: number;
    y: number;
    w?: number;
    h?: number;
    k?: number;
    tone?: Tone;
    pins: readonly Pin[];
}
/** From a socket to a socket: `cpu.addr`. */
export interface Wire {
    from: string;
    to: string;
    k?: number;
    tone?: Tone;
    /** Written on it: its number, where the order counts. */
    name?: string;
    /** It was there before, and stays. */
    fixed?: boolean;
}
/** Something on its way from one socket to another, or from a part itself. `id` changes with each. */
export interface Hop {
    from: string;
    to: string;
    word: ReactNode;
    k?: number;
    tone?: Tone;
    id: unknown;
}

const HEAD = 26;
const SUB = 16;
const PITCH = 26;
const REACH = 30;
type Spot = Plug & { pin: Pin; part: Part };

/** How tall a part is, and how far down its sockets begin, before it's drawn larger. */
function tall(p: Part) {
    const rows = Math.max(p.pins.filter(q => q.side === 'left').length, p.pins.filter(q => q.side === 'right').length);
    const named = p.pins.some(q => q.name && (q.side === 'left' || q.side === 'right'));
    const head = HEAD + (p.sub !== undefined ? SUB : 0);
    return { named, head, h: p.h ?? (named ? head + rows * PITCH + 4 : Math.max(head + 12, rows * PITCH + 8)) };
}
function spots(parts: readonly Part[], wide: number, u: number) {
    const all = new Map<string, Spot>();
    for (const part of parts) {
        const { named, head, h: high } = tall(part);
        const [w, h] = [(part.w ?? 88) * u, high * u];
        const left = (part.x / 100) * wide - w / 2;
        const top = part.y * u - h / 2;
        for (const side of ['left', 'right', 'top', 'bottom'] as const) {
            const row = part.pins.filter(p => p.side === side);
            row.forEach((pin, i) => {
                const along = side === 'left' || side === 'right' ? (named ? (head + (i + 0.5) * PITCH) * u : ((i + 0.5) / row.length) * h) : ((i + 0.5) / row.length) * w;
                const at = side === 'left' ? [left, top + along, -1, 0] : side === 'right' ? [left + w, top + along, 1, 0] : side === 'top' ? [left + along, top, 0, -1] : [left + along, top + h, 0, 1];
                all.set(`${part.id}.${pin.id}`, { x: at[0], y: at[1], dx: at[2], dy: at[3], pin, part });
            });
        }
    }
    return all;
}
/** The room each part takes up, as it is laid out. */
const rooms = (parts: readonly Part[], wide: number, u: number) =>
    parts.map((p): Box => {
        const [x, y, w, h] = [(p.x / 100) * wide, p.y * u, (p.w ?? 88) * u, tall(p).h * u];
        return { l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2 };
    });
const same = (a: Wire, b: Wire) => a.from === b.from && a.to === b.to;
const most = (p: Pin) => p.most ?? (p.way === 'in' ? 1 : Infinity);

/** Where what comes out of a socket goes, and where what goes into one comes from. */
export const leads = (wires: readonly Wire[], from: string) => wires.filter(w => w.from === from).map(w => w.to);
export const comes = (wires: readonly Wire[], to: string) => wires.filter(w => w.to === to).map(w => w.from);

export function Wires({ h: high, parts, wires, onWires, hop, label, children }: { h: number; parts: readonly Part[]; wires: readonly Wire[]; /** Without it nothing can be moved. */ onWires?: (next: Wire[]) => void; hop?: Hop; label: string; children?: ReactNode }) {
    const [box, wide] = useWidth();
    const u = useUnit();
    const h = high * u;
    const at = spots(parts, wide, u);
    const boxes = rooms(parts, wide, u);
    // The wires are laid afresh only when a part or a wire has moved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const ways = useMemo(() => lay(wires, at, boxes, wide, h), [JSON.stringify([boxes, [...at.keys()], wires.map(w => [w.from, w.to]), h])]);
    const loose = useRef<SVGPathElement>(null);
    const press = useRef<{ id: number; x: number; y: number; pin: string; pulled?: Wire; moved: boolean } | null>(null);
    const [held, setHeld] = useState<{ from: string; to?: string; pulled?: Wire }>();
    const [armed, setArmed] = useState<string>();

    const fits = (a: string, b: string) => {
        const [p, q] = [at.get(a), at.get(b)];
        return !!p && !!q && a !== b && p.part !== q.part && !(p.pin.way && p.pin.way === q.pin.way);
    };
    const join = (a: string, b: string, gone?: Wire) => {
        if (!onWires || !fits(a, b)) return;
        // Signals go from a way out to a way in, whichever was taken hold of first.
        const turn = at.get(a)!.pin.way === 'in' || at.get(b)!.pin.way === 'out';
        const wire: Wire = turn ? { from: b, to: a } : { from: a, to: b };
        const rest = wires.filter(w => !(gone && same(w, gone)) && !same(w, wire));
        const room = (key: string, end: 'from' | 'to') => {
            const n = most(at.get(key)!.pin);
            const there = rest.filter(w => w[end] === key);
            return there.length < n ? [] : there.slice(0, there.length - n + 1);
        };
        const out = [...room(wire.from, 'from'), ...room(wire.to, 'to')];
        if (out.some(w => w.fixed)) return play('lift');
        play('plug');
        onWires([...rest.filter(w => !out.includes(w)), wire]);
    };
    const pull = (w: Wire) => {
        if (!onWires || w.fixed) return;
        play('unplug');
        onWires(wires.filter(x => !same(x, w)));
    };
    const near = (from: string, x: number, y: number) => {
        let best: string | undefined;
        let least = REACH;
        for (const [key, s] of at) {
            const d = Math.hypot(s.x - x, s.y - y);
            if (d < least && fits(from, key)) [best, least] = [key, d];
        }
        return best;
    };
    /** What letting go there would do. A plug pulled out of its socket hangs from the other end of its wire;
     *  brought to a way out it's back where it was, and another wire begins at the socket instead. */
    const aim = ({ pin, pulled }: { pin: string; pulled?: Wire }, x: number, y: number) => {
        const from = pulled?.from ?? pin;
        const to = near(from, x, y);
        const other = pulled && !to ? near(pin, x, y) : undefined;
        return other ? { from: pin, to: other } : { from, to, pulled };
    };
    const letGo = () => {
        press.current = null;
        setHeld(undefined);
    };
    const place = (e: Ptr<HTMLElement>) => {
        const r = e.currentTarget.getBoundingClientRect();
        // The page may be drawn larger or smaller than it's laid out.
        const z = r.width / (e.currentTarget.offsetWidth || 1) || 1;
        return { x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z };
    };
    const hands = {
        onPointerDown: (e: Ptr<HTMLElement>) => {
            const pin = (e.target as HTMLElement).closest<HTMLElement>('[data-pin]')?.dataset.pin;
            if (!pin || !onWires || e.button !== 0 || !e.isPrimary) return;
            press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, pin, moved: false };
        },
        onPointerMove: (e: Ptr<HTMLElement>) => {
            const p = press.current;
            if (p?.id !== e.pointerId) return;
            if (!p.moved) {
                const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
                if (Math.hypot(dx, dy) < 6) return;
                p.moved = true;
                // A plug comes out of a way in by its end. Of several in one socket, it's the one whose wire leads that way.
                const s = at.get(p.pin)!;
                const along = (w: Wire) => {
                    const [x, y] = [at.get(w.from)!.x - s.x, at.get(w.from)!.y - s.y];
                    return (x * dx + y * dy) / Math.hypot(x, y);
                };
                if (s.pin.way === 'in') p.pulled = wires.filter(w => w.to === p.pin && !w.fixed).sort((a, b) => along(b) - along(a))[0];
                try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                    /* let go of already */
                }
                play('lift');
                setArmed(undefined);
            }
            const { x, y } = place(e);
            const next = aim(p, x, y);
            if (next.from !== held?.from || next.to !== held.to) setHeld(next);
            loose.current?.setAttribute('d', sag(at.get(next.from)!, next.to ? at.get(next.to)! : { x, y, dx: 0, dy: 0 }));
        },
        onPointerUp: (e: Ptr<HTMLElement>) => {
            const p = press.current;
            if (p?.id !== e.pointerId) return;
            const { x, y } = place(e);
            letGo();
            if (!p.moved) return;
            const { from, to, pulled } = aim(p, x, y);
            if (to) join(from, to, pulled);
            else if (pulled) pull(pulled);
            const stop = (c: Event) => {
                c.stopPropagation();
                c.preventDefault();
            };
            window.addEventListener('click', stop, { capture: true, once: true });
            setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50);
        },
        onPointerCancel: (e: Ptr<HTMLElement>) => {
            if (press.current?.id === e.pointerId) letGo();
        },
    };
    const tap = (pin: string) => {
        if (!onWires) return;
        if (armed && fits(armed, pin)) {
            setArmed(undefined);
            return join(armed, pin);
        }
        play('lift');
        setArmed(armed === pin ? undefined : pin);
    };
    const keys = (e: KeyboardEvent, pin: string) => {
        if (e.key === 'Escape') setArmed(undefined);
        if (e.key !== 'Delete' && e.key !== 'Backspace') return;
        const w = wires.filter(x => !x.fixed && (x.from === pin || x.to === pin)).pop();
        if (w) pull(w);
        e.preventDefault();
    };
    const end = (key: string): Plug | undefined => {
        const part = parts.find(p => p.id === key);
        return at.get(key) ?? (part && { x: (part.x / 100) * wide, y: part.y * u, dx: 0, dy: 0 });
    };
    const from = held?.from ?? armed;
    return (
        <div ref={box} className="wires" style={{ height: h }} role="group" aria-label={label} data-held={held ? '' : undefined} {...hands}>
            {wide > 0 &&
                parts.map(p => {
                    const { named, h: own } = tall(p);
                    return (
                        <div key={p.id} className="board-part" data-tone={p.tone} data-k={p.k ? '' : undefined} data-named={named || undefined} style={{ left: `${p.x}%`, top: p.y * u, width: (p.w ?? 88) * u, height: own * u, ...ink(p.k) }}>
                            <span className="board-name">
                                {p.name}
                                {p.sub !== undefined && <small>{p.sub}</small>}
                            </span>
                        </div>
                    );
                })}
            {wide > 0 && (
                <svg width={wide} height={h} aria-hidden="true">
                    {wires.map(w => {
                        const [a, way] = [at.get(w.from), ways.get(`${w.from}>${w.to}`)];
                        if (!a || !way || (held?.pulled && same(w, held.pulled))) return null;
                        const { d } = way;
                        return (
                            <g key={`${w.from}>${w.to}`} className="wire" data-tone={w.tone} data-k={(w.k ?? a.part.k) ? '' : undefined} style={ink(w.k ?? a.part.k)}>
                                <path d={d} pathLength={1} />
                                {onWires && !w.fixed && <path d={d} className="graph-hit" onClick={() => pull(w)} />}
                            </g>
                        );
                    })}
                    {held && <path ref={loose} className="wire-loose" />}
                </svg>
            )}
            {wide > 0 &&
                wires.map(w => {
                    const [a, way] = [at.get(w.from), ways.get(`${w.from}>${w.to}`)];
                    if (!w.name || !a || !way || (held?.pulled && same(w, held.pulled))) return null;
                    return (
                        <span key={`n${w.from}>${w.to}`} className="wire-name" data-tone={w.tone} data-k={(w.k ?? a.part.k) ? '' : undefined} style={{ left: way.word.x, top: way.word.y, ...ink(w.k ?? a.part.k) }}>
                            {w.name}
                        </span>
                    );
                })}
            {wide > 0 &&
                [...at].map(([key, s]) => {
                    const used = wires.some(w => (w.from === key || w.to === key) && !(held?.pulled && same(w, held.pulled)));
                    return (
                        <button
                            key={key}
                            type="button"
                            className="pin"
                            data-pin={key}
                            data-side={s.pin.side}
                            data-used={used || undefined}
                            data-armed={armed === key || held?.from === key || undefined}
                            data-over={held?.to === key || undefined}
                            data-fits={(from && fits(from, key)) || undefined}
                            data-k={s.part.k ? '' : undefined}
                            style={{ left: s.x, top: s.y, ...ink(s.part.k) }}
                            aria-label={s.pin.says}
                            aria-pressed={armed === key}
                            disabled={!onWires}
                            onClick={() => tap(key)}
                            onKeyDown={e => keys(e, key)}
                        >
                            {s.pin.name !== undefined && <span aria-hidden="true">{s.pin.name}</span>}
                        </button>
                    );
                })}
            {hop && wide > 0 && <Going key={String(hop.id)} hop={hop} way={ways.get(`${hop.from}>${hop.to}`)?.d ?? (end(hop.from) && end(hop.to) ? sag(end(hop.from)!, end(hop.to)!) : '')} />}
            {children}
        </div>
    );
}

/** The word on its way: it sets out from one socket and is taken in by the other. */
function Going({ hop, way }: { hop: Hop; way: string }) {
    const el = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
        const x = el.current;
        if (!x || !way) return;
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', way);
        const long = path.getTotalLength();
        const spot = (t: number) => {
            const p = path.getPointAtLength(long * t);
            return `translate(-50%, -50%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
        };
        if (reducedMotion()) {
            x.style.transform = spot(0.5);
            x.style.opacity = '1';
            return;
        }
        const n = 18;
        const a = x.animate(
            Array.from({ length: n + 1 }, (_, i) => ({ transform: spot(i / n), opacity: i === 0 || i === n ? 0 : 1 })),
            { duration: Math.min(950, 420 + long * 1.7), easing: 'cubic-bezier(0.45, 0, 0.35, 1)' },
        );
        play('flow');
        return () => a.cancel();
        // Once for each word: the board may be measured again on the way.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return (
        <span ref={el} className="graph-carried wire-word" data-tone={hop.tone} style={ink(hop.k)} aria-hidden="true">
            {hop.word}
        </span>
    );
}
