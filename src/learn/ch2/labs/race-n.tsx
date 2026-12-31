import { useMemo, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as Ptr } from 'react';
import { Foot, Odometer, RunRow, ink, play, useDraft, useLevel, useReel } from '../../kit';
import { CODE, judge, LEN, LEVELS, LOOPS, SHORT, settled, shorter, spot, switches, toward, whole, type Frame, type Way, type Who } from './race-n.sim';

/* The reader is what decides who runs next, and for how long: a line from one
   corner of a square to the other, along it for A and down it for B. Between
   the tiles nothing is under way; a line that turns inside of one stops a
   program between its fetching and its putting back. What that costs turns
   red as it is run. */

const HUE: Record<Who, number> = { A: 2, B: 5 };
/** Room for what's written along the two edges. */
const EDGE = 25;
const BLANK: Frame = { n: 0, r: {}, stale: { A: false, B: false }, lost: { A: [], B: [] }, wiped: 0 };
const each = (n: number) => Array.from({ length: n }, (_, i) => i);

interface Piece {
    who: Who;
    lost: boolean;
    done: boolean;
    d: string;
}
/** The way in pieces that look the same from end to end. */
function pieces(way: Way, ran: number, lost: Frame['lost']): Piece[] {
    const all: Piece[] = [];
    const at = { A: 0, B: 0 };
    [...way].forEach((c, i) => {
        const who = c as Who;
        const from = `M${at.A} ${at.B}`;
        const gone = lost[who].includes(Math.floor(at[who] / CODE.length));
        at[who]++;
        const done = i < ran;
        const before = all[all.length - 1];
        const to = `L${at.A} ${at.B}`;
        if (before && before.who === who && before.lost === (gone && done) && before.done === done) before.d += to;
        else all.push({ who, lost: gone && done, done, d: from + to });
    });
    return all;
}

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    const [way, keep] = useDraft(String(level), '');
    /** Where it would go if the finger were lifted now. */
    const [aim, setAim] = useState<Way>();
    const run = useMemo(() => (whole(way) ? judge(l, way) : undefined), [l, way]);
    const near = (at: number) => [-1, 0, 1, 2].some(d => at + d > 0 && at + d < way.length && way[at + d] !== way[at + d - 1]);
    const reel = useReel(
        2 * LEN,
        at => (near(at) ? 440 : 190),
        at => play(run!.frames[at].wiped ? 'unplug' : way.slice(0, at).split(way[at - 1]).length % CODE.length === 1 ? 'place' : 'tick'),
    );
    const ran = reel.at;
    const f = (ran === undefined ? undefined : run?.frames[ran]) ?? BLANK;
    const shown = aim ?? way;
    const end = spot(ran === undefined ? shown : way.slice(0, ran));
    const turns = switches(shown);
    const over = l.most !== undefined && turns > l.most;
    const won = reel.over && !!run?.won;

    const change = (next: Way) => {
        if (next === way) return;
        play(next.length < way.length ? 'lift' : 'place');
        reel.clear();
        keep(next);
    };
    const under = (e: Ptr<HTMLElement>) => {
        const box = e.currentTarget.getBoundingClientRect();
        const [x, y] = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height].map(v => Math.max(0, Math.min(LEN, Math.round(v * LEN))));
        return toward(way, x, y, l.least);
    };
    const hands = {
        onPointerDown: (e: Ptr<HTMLElement>) => {
            if (reel.running || e.button !== 0 || !e.isPrimary) return;
            try {
                e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
                /* let go of already */
            }
            reel.clear();
            setAim(under(e));
        },
        onPointerMove: (e: Ptr<HTMLElement>) => {
            if (aim === undefined) return;
            const next = under(e);
            if (next === aim) return;
            play('notch');
            setAim(next);
        },
        onPointerUp: (e: Ptr<HTMLElement>) => {
            if (aim === undefined) return;
            change(under(e));
            setAim(undefined);
        },
        onPointerCancel: () => setAim(undefined),
    };
    const keys = (e: KeyboardEvent) => {
        if (reel.running) return;
        const next = e.key === 'ArrowRight' ? settled(`${way}A`, l.least) : e.key === 'ArrowDown' ? settled(`${way}B`, l.least) : ['Backspace', 'ArrowLeft', 'ArrowUp'].includes(e.key) ? shorter(way, l.least) : undefined;
        if (next === undefined) return;
        e.preventDefault();
        change(next);
    };

    /** The instruction a program carried out last. */
    const last = (who: Who) => (end[who] ? (end[who] - 1) % CODE.length : undefined);
    const program = (who: Who) => (
        <div className="grid content-start gap-1" style={ink(HUE[who])}>
            <p className="flex h-6 items-baseline justify-between text-sm">
                <span className="font-semibold text-[var(--c-ink)]">程序 {who}</span>
                <span className={`tabular-nums ${f.stale[who] ? 'text-[var(--danger)] line-through' : 'text-[var(--text-muted)]'}`}>R {f.r[who] ?? '–'}</span>
            </p>
            {CODE.map((text, i) => (
                <code key={text} className="flex h-7 items-center rounded-[8px] px-1.5 text-[0.8125rem]! whitespace-nowrap transition-colors duration-150" style={last(who) === i ? { color: 'var(--c-ink)', background: 'color-mix(in oklab, var(--c) 13%, var(--bg))', fontWeight: 600 } : { background: 'var(--surface-muted)' }}>
                    {text}
                </code>
            ))}
        </div>
    );
    const edge = (who: Who) => (
        <div aria-hidden className={`grid text-xs leading-none ${who === 'A' ? 'col-start-2 mb-[9px] grid-flow-col' : 'row-start-2 mr-[11px]'}`} style={{ ...ink(HUE[who]), [who === 'A' ? 'gridTemplateColumns' : 'gridTemplateRows']: `repeat(${LEN}, minmax(0, 1fr))` }}>
            {each(LEN).map(i => (
                <span key={i} className="self-center justify-self-center" style={end[who] === i + 1 ? { color: 'var(--c-ink)', fontWeight: 600 } : { color: 'var(--text-muted)' }}>
                    {SHORT[i % CODE.length]}
                </span>
            ))}
        </div>
    );
    const wiped = f.lost.A.length + f.lost.B.length;
    const open = ran === undefined && !whole(shown);
    return (
        <>
            <div className="grid items-center gap-x-6 gap-y-4 @min-[30rem]:grid-cols-[minmax(0,1fr)_15.75rem]">
                <div className="grid grid-cols-[minmax(0,1fr)_4rem_minmax(0,1fr)] gap-2 @min-[30rem]:order-2">
                    {program('A')}
                    <div className="grid content-start justify-items-center text-xs whitespace-nowrap text-[var(--text-muted)] tabular-nums">
                        <span className="h-6 font-mono text-sm text-[var(--text)]">N</span>
                        <span className="mb-1.5 font-display text-[2.75rem] leading-none font-light text-[var(--text)]">
                            <Odometer value={f.n} decimals={0} places={2} />
                        </span>
                        <span className={over ? 'text-[var(--danger)]' : ''}>切换 {turns} 次</span>
                        <span className={wiped ? 'text-[var(--danger)]' : ''}>丢失 {wiped} 次</span>
                    </div>
                    {program('B')}
                </div>
                <div className="grid" style={{ gridTemplateColumns: `${EDGE}px minmax(0, 1fr)`, gridTemplateRows: `${EDGE}px auto`, paddingInlineEnd: 6 }}>
                    {edge('A')}
                    {edge('B')}
                    <div
                        role="application"
                        tabIndex={0}
                        data-way={way}
                        aria-label={`执行次序：程序 A 已安排 ${end.A} 条指令，程序 B 已安排 ${end.B} 条指令，系统切换 ${turns} 次`}
                        className={`relative col-start-2 row-start-2 aspect-square touch-none rounded-[8px] select-none ${reel.running ? '' : 'cursor-crosshair'}`}
                        onKeyDown={keys}
                        {...hands}
                    >
                        {/* The line begins and ends at the very corners: a finger may come down beside them. */}
                        <span className="absolute -inset-3" />
                        <svg viewBox={`0 0 ${LEN} ${LEN}`} className="pointer-events-none absolute inset-0 size-full overflow-visible" fill="none" strokeLinecap="round" strokeLinejoin="round">
                            {each(LOOPS * LOOPS).map(i => {
                                const [x, y] = [(i % LOOPS) * CODE.length, Math.floor(i / LOOPS) * CODE.length];
                                return (
                                    <g key={i}>
                                        <rect x={x + 0.2} y={y + 0.2} width={CODE.length - 0.4} height={CODE.length - 0.4} rx={0.4} style={{ fill: 'var(--surface-muted)' }} />
                                        {each(4).map(d => (
                                            <circle key={d} cx={x + 1 + (d % 2)} cy={y + 1 + (d >> 1)} r={0.07} style={{ fill: 'var(--text-muted)' }} />
                                        ))}
                                    </g>
                                );
                            })}
                            <circle cx={LEN} cy={LEN} r={0.26} strokeWidth={0.1} style={{ fill: 'var(--bg)', stroke: 'var(--text)' }} />
                            {pieces(shown, ran ?? 0, f.lost).map((p, i) => (
                                <path key={i} d={p.d} strokeWidth={p.done ? 0.32 : 0.14} style={{ ...ink(HUE[p.who]), stroke: p.lost ? 'var(--danger)' : 'var(--c)' }} />
                            ))}
                            {open && (
                                <g strokeWidth={0.14}>
                                    <path d={`M${end.A + 0.62} ${end.B - 0.26}l0.26 0.26l-0.26 0.26`} style={{ ...ink(HUE.A), stroke: 'var(--c)' }} />
                                    <path d={`M${end.A - 0.26} ${end.B + 0.62}l0.26 0.26l0.26 -0.26`} style={{ ...ink(HUE.B), stroke: 'var(--c)' }} />
                                </g>
                            )}
                        </svg>
                        <span className="pointer-events-none absolute size-3 -translate-1/2 rounded-full border-2 border-[var(--bg)] bg-[var(--text)] transition-[left,top] duration-150 ease-linear motion-reduce:transition-none" style={{ left: `${(end.A / LEN) * 100}%`, top: `${(end.B / LEN) * 100}%`, ...(aim === undefined ? null : { transitionDuration: '0ms' }) } as CSSProperties} />
                    </div>
                </div>
            </div>
            <Foot won={won} says={reel.over ? run?.says : undefined} tone={reel.over && !won ? 'bad' : undefined} hints={l.hints}>
                <RunRow reel={reel} disabled={!run || aim !== undefined}>
                    执行
                </RunRow>
            </Foot>
        </>
    );
}

export default function RaceN() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}

