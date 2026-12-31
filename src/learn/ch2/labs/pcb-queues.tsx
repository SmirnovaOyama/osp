import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowRight } from '../../../components/icons';
import { Foot, ink, play, reducedMotion, useDrag, useDraft, useLevel, useWidth } from '../../kit';
import { chain, follow, LEVELS, NAME, pack, pointer, unpack, type Cell, type Frame, type Head, type Level, type Move } from './pcb-queues.sim';

/* The PCBs stand where they are, and only what's in the pointers changes. The
   value in a pointer is taken and put into another; every line on the board
   follows from the values, and so do the queues that are read off under it. */

const HUE: Record<Head, number> = { R: 2, B: 10, X: 5 };
/** A PCB and its number stay on one line. */
const whole = (text?: string) => text?.replace(/PCB (?=\d)/g, 'PCB\u00a0');

/* ── where things stand ── */

const TOP = 52;
const ROW = 82;
const TALL = 38;
/** A head, the number of a PCB, and the link in it. */
const [HEAD, NO, LINK] = [40, 28, 34];
const PCB = NO + LINK;
const BOARD = TOP + 2 * ROW + TALL / 2 + 30;

interface Place {
    row: number;
    /** −1 for a head. */
    col: number;
    /** Its left edge and its middle. */
    x: number;
    y: number;
}
function places(l: Level, wide: number) {
    const gap = Math.min(46, (wide - HEAD - 3 * PCB - 12) / 3);
    const from = (wide - HEAD - 3 * (PCB + gap)) / 2;
    const at = new Map<Cell, Place>();
    l.rows.forEach(({ head, pcbs }, row) => {
        const y = TOP + row * ROW;
        at.set(head, { row, col: -1, x: from, y });
        pcbs.forEach((p, col) => at.set(p, { row, col, x: from + HEAD + gap + col * (PCB + gap), y }));
    });
    return { at, gap, from };
}

type Dot = readonly [x: number, y: number];
/** A line with its corners taken off, and the head of an arrow at its end. */
function drawn(dots: readonly Dot[]) {
    const n = dots.length - 1;
    let d = `M${dots[0].join(' ')}`;
    for (let i = 1; i < n; i++) {
        const [p, q, r] = [dots[i - 1], dots[i], dots[i + 1]];
        const [a, b] = [Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, Math.hypot(r[0] - q[0], r[1] - q[1]) || 1];
        const c = Math.min(7, a / 2, b / 2);
        const near = (to: Dot, len: number) => `${q[0] + ((to[0] - q[0]) / len) * c} ${q[1] + ((to[1] - q[1]) / len) * c}`;
        d += `L${near(p, a)}Q${q.join(' ')} ${near(r, b)}`;
    }
    const [[x0, y0], [x, y]] = [dots[n - 1], dots[n]];
    const [ux, uy] = [Math.sign(x - x0), Math.sign(y - y0)];
    return { line: `${d}L${x} ${y}`, head: `M${x - 6 * ux - 4 * uy} ${y - 6 * uy - 4 * ux}L${x} ${y}L${x - 6 * ux + 4 * uy} ${y - 6 * uy + 4 * ux}` };
}

/** The way from every pointer to its PCB. Next to each other it's straight; otherwise it runs between the rows, each on a track of its own. */
function lines(l: Level, m: Frame['m'], at: Map<Cell, Place>, gap: number, left: number) {
    const taken: { hall: number; from: number; to: number; track: number }[] = [];
    const came = new Map<string, number>();
    const track = (hall: number, a: number, b: number) => {
        const [from, to] = [Math.min(a, b) - 6, Math.max(a, b) + 6];
        let n = 0;
        while (taken.some(t => t.hall === hall && t.track === n && t.from < to && t.to > from)) n++;
        taken.push({ hall, from, to, track: n });
        // The first track leaves room for the head of an arrow.
        return hall ? TOP + (hall - 1) * ROW + TALL / 2 + 14 + 7 * n : TOP - TALL / 2 - 14 - 6 * n;
    };
    return [...at.entries()].flatMap(([cell, a]) => {
        const b = at.get(m[cell]);
        if (!m[cell] || !b) return [];
        const isHead = a.col < 0;
        if (a.row === b.row && b.col === a.col + 1) return [{ cell, ...drawn([[a.x + (isHead ? HEAD : PCB) + 3, a.y], [b.x - 4, b.y]]) }];
        const down = a.row === b.row ? a.row === l.rows.length - 1 : b.row > a.row;
        const below = a.row === b.row ? down : !down;
        const side = `${m[cell]}${below}`;
        const nth = came.get(side) ?? 0;
        came.set(side, nth + 1);
        // What comes from over it and what comes from under it don't meet in one line.
        const x = b.x + NO / 2 + (below ? 1 : -1) * [5, -4, 11, -11][nth % 4];
        const end: Dot = [x, b.y + (below ? 1 : -1) * (TALL / 2 + 4)];
        // The rows are apart by halls: hall 0 is over the first of them.
        const last = below ? b.row + 1 : b.row;
        const first = down ? a.row + 1 : a.row;
        const out = isHead ? a.x + HEAD + 6 + 4 * a.row : a.x + NO + LINK / 2;
        const start: Dot[] = isHead ? [[a.x + HEAD + 3, a.y], [out, a.y]] : [[out, a.y + (down ? 1 : -1) * (TALL / 2 + 3)]];
        if (isHead || first === last) {
            const y = track(last, out, x);
            return [{ cell, ...drawn([...start, [out, y], [x, y], end]) }];
        }
        // Through the row between them where a PCB is missing, or else beside the first of them.
        const between = l.rows[(a.row + b.row) / 2]?.pcbs.length ?? 0;
        const pass = between < 3 && Math.abs(a.row - b.row) === 2 ? Math.max(out, left + HEAD + gap + between * (PCB + gap) + NO + LINK / 2) : b.x - gap * 0.45;
        if (pass === out) {
            const y = track(last, out, x);
            return [{ cell, ...drawn([...start, [out, y], [x, y], end]) }];
        }
        const [y0, y1] = [track(first, out, pass), track(last, pass, x)];
        return [{ cell, ...drawn([...start, [out, y0], [pass, y0], [pass, y1], [x, y1], end]) }];
    });
}

/* ── the board ── */

const box = (k?: number, bad?: boolean): CSSProperties => ({ '--c': bad ? 'var(--danger)' : 'var(--text-muted)', '--c-ink': bad ? 'var(--danger)' : 'var(--text)', ...(bad ? null : ink(k)), color: 'var(--c-ink)' }) as CSSProperties;
const key = (s: string): Cell => (Number(s) ? Number(s) : (s as Cell));
const says = (v: number) => (v ? `值为 ${v}` : '空');

function Board({ level: l, f, locked, onCopy }: { level: Level; f: Frame; locked: boolean; onCopy: (move: Move) => void }) {
    const [ref, wide] = useWidth();
    const [picked, pick] = useState<Cell>();
    const { at, gap, from } = useMemo(() => places(l, wide), [l, wide]);
    const drawnLines = useMemo(() => lines(l, f.m, at, gap, from), [l, f, at, gap, from]);
    /** The last copy, if it was made by two taps: the value has yet to go across. */
    const tapped = useRef(false);
    if (picked !== undefined && locked) pick(undefined);

    const copy = (from: Cell, to: Cell, byTap: boolean) => {
        pick(undefined);
        if (from === to) return;
        tapped.current = byTap;
        onCopy({ from, to });
    };
    const drag = useDrag({
        can: () => !locked,
        drop: (from, to) => copy(key(from), key(to), false),
        tap: s => (picked === undefined ? pick(key(s)) : copy(picked, key(s), true)),
    });
    useLayoutEffect(() => {
        const go = tapped.current;
        tapped.current = false;
        if (!go || !f.move || reducedMotion()) return;
        const chip = (c: Cell) => ref.current?.querySelector<HTMLElement>(`[data-drag="${c}"]`);
        const [a, b] = [chip(f.move.from), chip(f.move.to)];
        if (!a || !b) return;
        const [p, q] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
        b.animate([{ transform: `translate(${p.left - q.left}px, ${p.top - q.top}px)`, zIndex: 5 }, { transform: 'none', zIndex: 5 }], { duration: 300, easing: 'cubic-bezier(0.45, 0, 0.3, 1)' });
    }, [f, ref]);

    const source = drag.held !== null ? key(drag.held) : picked;
    const hue = (c: Cell) => (c === 'T' ? undefined : typeof c === 'number' ? (f.of[c] ? HUE[f.of[c]!] : undefined) : HUE[c]);
    const wrong = f.bad ? f.move?.to : undefined;
    return (
        <div ref={ref} className="relative select-none" style={{ height: BOARD }} role="group" aria-label="指针与 PCB" {...drag.on}>
            {wide > 0 && (
                <>
                    <svg width={wide} height={BOARD} className="pointer-events-none absolute inset-0" aria-hidden="true">
                        {drawnLines.map(x => (
                            <g key={x.cell} className="graph-edge" data-tone={f.lost.includes(x.cell as number) ? 'bad' : undefined} style={f.lost.includes(x.cell as number) ? undefined : ink(hue(x.cell))}>
                                <path d={x.line} />
                                <path d={x.head} />
                            </g>
                        ))}
                    </svg>
                    {[...at.entries()].map(([c, p]) => {
                        const isPcb = typeof c === 'number';
                        const gone = isPcb && f.lost.includes(c);
                        const over = drag.over === String(c) && source !== c;
                        const ring = c === wrong ? 'inset 0 0 0 1.5px var(--danger)' : c === source || over ? 'inset 0 0 0 2px var(--accent)' : source !== undefined ? 'inset 0 0 0 1.5px var(--accent)' : 'inset 0 0 0 1px color-mix(in oklch, var(--c) 50%, transparent)';
                        const value = <span className="text-sm font-semibold tabular-nums">{f.m[c] || '空'}</span>;
                        const chip = 'absolute inset-0 grid place-items-center rounded-[8px]';
                        return (
                            <div
                                key={c}
                                data-drop={c}
                                className="absolute flex rounded-[8px]"
                                style={{ ...box(hue(c), gone), left: p.x, top: p.y - TALL / 2, width: isPcb ? PCB : HEAD, height: TALL, background: gone ? undefined : 'color-mix(in oklab, var(--c) 16%, var(--bg))', outline: gone ? '1.5px dashed var(--danger)' : undefined, outlineOffset: -1.5 }}
                            >
                                {isPcb ? (
                                    <span className="grid place-items-center text-sm font-semibold tabular-nums" style={{ width: NO }}>
                                        {c}
                                    </span>
                                ) : (
                                    <span className="absolute -top-[1.375rem] left-0 w-full text-center text-xs font-semibold whitespace-nowrap">{NAME[c]}</span>
                                )}
                                <span className="relative flex-1">
                                    {/* What's taken is a copy: the value stays behind as well, and what's under the finger is the place, not the value. */}
                                    {drag.held === String(c) && <span className={chip} style={{ background: 'var(--bg)', boxShadow: ring }}>{value}</span>}
                                    <button
                                        type="button"
                                        data-drag={c}
                                        disabled={locked}
                                        aria-pressed={picked === c}
                                        aria-label={`${pointer(c).trim()}，${says(f.m[c])}`}
                                        className={`${chip} touch-none ${locked ? '' : 'cursor-grab'} ${drag.held === String(c) ? 'z-10' : ''}`}
                                        style={{ background: picked === c ? 'var(--accent)' : gone ? undefined : 'var(--bg)', color: picked === c ? 'var(--on-accent)' : 'var(--c-ink)', boxShadow: ring, pointerEvents: drag.held === String(c) ? 'none' : undefined }}
                                    >
                                        {value}
                                    </button>
                                </span>
                            </div>
                        );
                    })}
                </>
            )}
        </div>
    );
}

/* ── what comes of it ── */

/** A queue as whoever follows it from its head finds it. */
function read(f: Frame, h: Head | 'T') {
    const { list, back } = chain(f.m, h);
    if (back === undefined) return list.length ? list.join(' ') : '空';
    const ring = list.slice(list.indexOf(back));
    return `${[...list, ...ring, ...ring, ...ring].slice(0, Math.max(6, list.length + 1)).join(' ')} …`;
}

function Queues({ level: l, f, copies }: { level: Level; f: Frame; copies: number }) {
    const cols = 'grid grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-2';
    return (
        <div role="table" aria-label="各指针通向的 PCB">
            <div role="row" className={`${cols} h-6 text-xs text-[var(--text-muted)]`}>
                <span role="columnheader">指针</span>
                <span role="columnheader">现在</span>
                <span role="columnheader">目标</span>
            </div>
            {l.rows.map(({ head: h }) => {
                const { list, back } = chain(f.m, h);
                const goal = h === 'T' ? undefined : (l.goal[h] ?? []);
                const good = goal && !back && list.join() === goal.join();
                return (
                    <div key={h} role="row" className={`${cols} h-8 border-t border-[var(--border)] text-sm whitespace-nowrap tabular-nums`}>
                        <span role="cell" className="font-semibold text-[var(--c-ink,var(--text))]" style={h === 'T' ? undefined : ink(HUE[h])}>
                            {NAME[h]}
                        </span>
                        <span role="cell" className={`font-semibold ${good ? 'text-[var(--status-positive)]' : ''}`}>
                            {read(f, h)}
                        </span>
                        <span role="cell">{goal ? goal.join(' ') || '空' : '任意'}</span>
                    </div>
                );
            })}
            <div role="row" className={`${cols} h-8 border-t border-[var(--border)] text-sm tabular-nums`}>
                <span role="cell" className="text-[var(--text-muted)]">
                    改写
                </span>
                <span role="cell">{copies} 次</span>
                <span role="cell">{l.most ? `至多 ${l.most} 次` : `${l.least} 次即可`}</span>
            </div>
        </div>
    );
}

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    const [text, keep] = useDraft(String(level), '');
    const run = useMemo(() => follow(l, unpack(text)), [l, text]);
    const [back, setBack] = useState(0);
    const [no, refuse] = useState<{ says: string }>();
    const last = run.moves.length;
    const at = Math.max(0, last - back);
    const f = run.frames[at];
    const end = at === last;
    const won = run.won && end;

    const go = (to: number) => {
        play('tick');
        refuse(undefined);
        setBack(last - to);
    };
    const copy = (move: Move) => {
        if (f.m[move.from] === f.m[move.to]) return refuse({ says: `${pointer(move.from)}与${pointer(move.to)}的值本来相同，复制没有改变任何指针。`.trim() });
        refuse(undefined);
        setBack(0);
        keep(pack([...run.moves.slice(0, at), move]));
    };
    return (
        <>
            <p className="min-h-[3rem] text-sm @min-[36rem]:min-h-0">{whole(l.event)}</p>
            <div className="grid items-center gap-3 @min-[36rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] @min-[36rem]:gap-8">
                <Board level={l} f={f} locked={run.over && end} onCopy={copy} />
                <Queues level={l} f={f} copies={at} />
            </div>
            <Foot won={won} says={whole(no?.says ?? f.says)} turn={no ?? at} tone={!no && f.bad ? 'bad' : undefined} hints={l.hints}>
                <button type="button" className="lab-icon" aria-label="上一步" title="上一步" disabled={!at} onClick={() => go(at - 1)}>
                    <ArrowLeft size={18} />
                </button>
                <button type="button" className="lab-icon" aria-label="下一步" title="下一步" disabled={end} onClick={() => go(at + 1)}>
                    <ArrowRight size={18} />
                </button>
                <button type="button" className="btn-secondary btn-sm" disabled={!at} onClick={() => go(0)}>
                    重来
                </button>
            </Foot>
        </>
    );
}

export default function PcbQueues() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
