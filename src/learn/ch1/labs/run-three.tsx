import { useMemo, useState, type CSSProperties } from 'react';
import { Bars, Foot, RunRow, ink, play, reducedMotion, useDrag, useDraft, useLevel, useReel } from '../../kit';
import { alone, drawn, isIo, judge, lands, LEVELS, NAMES, pack, pieces, put, STEP, target, unpack, type Laid, type Span } from './run-three.sim';

/* The reader puts pieces of computing and of waiting together into programs.
   Then the time goes by and pushes along whatever is still waiting for its
   turn, so that the programs become their own time chart; what the CPU has
   been given is drawn over them, and the red in it is where it had nothing
   to do. A piece is one and the same element from the box to the chart. */

/** One for each program, none of them near the red of an idle CPU. */
const HUES = [2, 3, 5];
const NAME = 34;
const BAR = 28;
const PIECE = 38;
const GAP = 8;
/** Between two pieces in the box, in ms like everything across. */
const APART = 4;
const across = (ms: number, axis: number) => `(100% - ${NAME}px) * ${ms / axis}`;
const spanned = ({ from, to }: Span, axis: number): CSSProperties => ({ left: `calc(${NAME}px + ${across(from, axis)})`, width: `calc(${across(to - from, axis)})` });

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    const all = useMemo(() => pieces(l), [l]);
    const [before] = useDraft('1', '');
    // The third level has the second's computing: it's found as it was left there.
    const [text, keep] = useDraft(String(level), level === 2 ? pack(unpack(before, LEVELS[1]).map((p, i) => (isIo(i) ? undefined : p))) : '');
    const laid = useMemo(() => unpack(text, l), [text, l]);
    const run = useMemo(() => judge(l, laid), [l, laid]);
    const [picked, pick] = useState<number>();
    const reel = useReel((run?.end ?? 0) / STEP, l.pace, at => {
        const from = (at - 1) * STEP;
        // A CPU at work is heard, an idle one isn't.
        if (run!.spans.some((s, i) => isIo(i) && s.from === from)) play('flow');
        else if (!run!.gaps.some(g => g.from <= from && from < g.to)) play('tick');
    });
    const now = (reel.at ?? 0) * STEP;
    const at = drawn(l, laid, reel.at === undefined ? undefined : run, now);
    const won = reel.over && !!run?.won;

    const change = (next: Laid) => {
        reel.clear();
        pick(undefined);
        keep(pack(next));
    };
    const drop = (thing: string, place: string) => {
        const piece = Number(thing);
        if (place === 'box') return laid.includes(piece) ? change(laid.map(p => (p === piece ? undefined : p))) : undefined;
        const to = lands(l, laid, piece, Number(place));
        if (to !== undefined && laid[to] !== piece) change(put(laid, piece, to));
    };
    const drag = useDrag({ drop, can: () => !reel.running });
    const tap = (piece: number) => {
        const place = laid.indexOf(piece);
        const same = picked !== undefined && picked !== piece && all[picked].io === all[piece].io;
        if (same && (place >= 0 || laid.includes(picked))) {
            play('place');
            change(place >= 0 ? put(laid, picked, place) : put(laid, piece, laid.indexOf(picked)));
        } else {
            play('lift');
            pick(picked === piece ? undefined : piece);
        }
    };
    const hand = drag.held === null ? picked : Number(drag.held);
    const under = drag.held !== null && drag.over !== null && drag.over !== 'box' ? lands(l, laid, Number(drag.held), Number(drag.over)) : undefined;

    const first = BAR + GAP + (l.shared ? BAR + GAP : 0);
    const top = (place: number) => first + Math.floor(place / 3) * (PIECE + GAP);
    const foot = top(laid.length);
    const box = foot + 32;
    /** Where a piece lies as long as it's in no program. */
    const home = (piece: number): Span => {
        const mates = all.slice(all[piece].io ? l.compute.length : 0, piece);
        const from = mates.reduce((t, p) => t + p.ms + APART, 0);
        return { from, to: from + all[piece].ms };
    };
    const moves: CSSProperties = reducedMotion() ? { transitionDuration: '0ms' } : reel.running ? { transitionDuration: `${l.pace}ms`, transitionTimingFunction: 'linear' } : {};
    const until = (s: Span): Span => ({ from: s.from, to: Math.max(s.from, Math.min(s.to, now)) });
    const idle = reel.at === undefined || !run ? 0 : run.gaps.reduce((n, g) => n + Math.max(0, until(g).to - g.from), 0);
    const track = (name: string, y: number, places: readonly number[]) => (
        <div key={name} role="img" aria-label={`${name}：${reel.at === undefined || !run ? '尚未运行' : places.filter(i => run.spans[i].from < now).map(i => `程序 ${NAMES[Math.floor(i / 3)]} 从 ${run.spans[i].from} ms 到 ${until(run.spans[i]).to} ms`).join('，') || '空闲'}`}>
            <span className="lane-name absolute left-0" style={{ top: y + 5, padding: 0 }}>
                {name}
            </span>
            <span className="absolute right-0 rounded-[6px] bg-[var(--surface-muted)]" style={{ left: NAME, top: y, height: BAR }} />
            {reel.at !== undefined &&
                run &&
                places.map(i => {
                    const s = until(run.spans[i]);
                    return (
                        <span key={i} className="lane-bar transition-[width] duration-0" data-gone={run.spans[i].from > now || undefined} style={{ ...ink(HUES[Math.floor(i / 3)]), ...spanned(s, l.axis), top: y, bottom: 'auto', height: BAR, border: 0, borderRadius: 6, ...moves }}>
                            {s.to - s.from >= 20 && NAMES[Math.floor(i / 3)]}
                        </span>
                    );
                })}
        </div>
    );
    const places = laid.map((_, i) => i);
    const ticks = [...Array.from({ length: Math.ceil(target(l) / 50) }, (_, i) => i * 50).filter(t => target(l) - t >= 30), target(l)];
    return (
        <>
            <div {...drag.on} className="relative select-none" style={{ height: box + PIECE * 2 + 10 }}>
                {track('CPU', 0, places.filter(i => !isIo(i)))}
                {reel.at !== undefined &&
                    run?.gaps.map(g => (
                        <span key={g.from} className="lane-bar transition-[width] duration-0" data-tone="bad" data-gone={g.from > now || undefined} style={{ ...spanned(until(g), l.axis), top: 0, bottom: 'auto', height: BAR, border: 0, borderRadius: 6, color: 'var(--bg)', backgroundColor: 'var(--c)', ...moves }}>
                            {(until(g).to - g.from) / l.axis > 0.08 && until(g).to - g.from}
                        </span>
                    ))}
                {l.shared && track('磁盘', BAR + GAP, places.filter(isIo))}

                {NAMES.slice(0, laid.length / 3).map((name, i) => (
                    <span key={name} className="lane-name absolute left-0" data-k="" style={{ ...ink(HUES[i]), top: top(i * 3) + (PIECE - 18) / 2, padding: 0 }}>
                        {name}
                    </span>
                ))}
                {places.map(i => {
                    // A program's places leave nothing of its row uncovered.
                    const from = i % 3 ? at[i - 1].to : 0;
                    const wide = spanned({ from, to: i % 3 === 2 ? l.axis : at[i].to }, l.axis);
                    const empty = laid[i] === undefined;
                    const fits = empty && (under === i || (hand !== undefined && drag.held === null && all[hand].io === isIo(i)));
                    return (
                        <div key={i} data-drop={i} className="absolute" style={{ ...wide, top: top(i) - GAP / 2, height: PIECE + GAP }}>
                            {empty && (
                                <button
                                    type="button"
                                    className="absolute left-0 px-px"
                                    style={{ top: GAP / 2, height: PIECE, width: i % 3 === 2 ? `${((at[i].to - from) / (l.axis - from)) * 100}%` : '100%' }}
                                    aria-label={`程序 ${NAMES[Math.floor(i / 3)]} 的${['第一段计算', ' I/O', '第二段计算'][i % 3]}`}
                                    onClick={() => {
                                        if (picked === undefined || all[picked].io !== isIo(i)) return;
                                        play('place');
                                        change(put(laid, picked, i));
                                    }}
                                >
                                    <span className="grid h-full place-items-center rounded-[8px] text-[0.8125rem] text-[var(--text-muted)]" style={{ boxShadow: `inset 0 0 0 1px ${fits ? 'var(--accent)' : 'var(--border-strong)'}`, backgroundColor: isIo(i) ? undefined : 'var(--surface-muted)' }}>
                                        {isIo(i) ? 'I/O' : '计算'}
                                    </span>
                                </button>
                            )}
                        </div>
                    );
                })}

                {ticks.map(t => (
                    <span key={t} className="absolute -translate-x-1/2 text-xs tabular-nums" style={{ left: `calc(${NAME}px + ${across(t, l.axis)})`, top: foot, ...(t === target(l) ? { fontWeight: 600, color: 'var(--accent-ink)' } : { color: 'var(--text-muted)' }) }}>
                        {t}
                    </span>
                ))}
                <span className="lane-name absolute left-0" style={{ top: foot - 1, padding: 0 }}>
                    ms
                </span>

                <div data-drop="box" className="absolute inset-x-0" style={{ top: box, height: PIECE * 2 + 10 }}>
                    {laid.includes(undefined) ? (
                        ['计算', 'I/O'].map(
                            (name, i) =>
                                laid.some((p, place) => p === undefined && isIo(place) === !!i) && (
                                    <span key={name} className="lane-name absolute left-0" style={{ top: i * (PIECE + 6) + (PIECE - 18) / 2, padding: 0 }}>
                                        {name}
                                    </span>
                                ),
                        )
                    ) : (
                        <Bars
                            unit="ms"
                            max={alone(l)}
                            items={[
                                { name: '单道', value: alone(l) },
                                { name: '多道', value: reel.at === undefined ? NaN : now, tone: 'on' },
                                { name: 'CPU 空闲', value: reel.at === undefined ? NaN : idle, tone: idle ? 'bad' : undefined },
                            ]}
                        />
                    )}
                </div>

                <span className="pointer-events-none absolute w-[1.5px] bg-[var(--accent)]" style={{ left: `calc(${NAME}px + ${across(target(l), l.axis)} - 0.75px)`, top: -4, height: foot + 2 }} />

                {all.map((p, i) => {
                    const place = laid.indexOf(i);
                    const k = place < 0 ? undefined : HUES[Math.floor(place / 3)];
                    const y = place < 0 ? box + (p.io ? PIECE + 6 : 0) : top(place);
                    const lit = picked === i || (under !== undefined && under === place && drag.held !== String(i));
                    return (
                        <button
                            key={i}
                            type="button"
                            data-drag={i}
                            className="absolute touch-none px-px transition-[left,top,width,translate] duration-300 ease-out data-held:z-10 data-held:transition-none"
                            style={{ '--c': 'var(--text-muted)', '--c-ink': 'var(--text)', ...ink(k), ...spanned(place < 0 ? home(i) : at[place], l.axis), top: y, height: PIECE, ...(drag.held === String(i) ? null : moves) } as CSSProperties}
                            aria-label={`${p.io ? 'I/O' : '计算'} ${p.ms} ms${place < 0 ? '' : `，在程序 ${NAMES[Math.floor(place / 3)]} 中`}`}
                            aria-pressed={picked === i}
                            disabled={reel.running}
                            onClick={() => tap(i)}
                        >
                            <span
                                className="grid h-full place-items-center rounded-[8px] text-[0.8125rem] font-semibold tabular-nums"
                                style={{ color: 'var(--c-ink)', backgroundColor: p.io ? 'var(--bg)' : 'color-mix(in oklab, var(--c) 18%, var(--bg))', boxShadow: `inset 0 0 0 ${lit ? 2 : p.io ? 1 : 0}px ${lit ? 'var(--c-ink)' : 'var(--c)'}` }}
                            >
                                {p.ms}
                            </span>
                        </button>
                    );
                })}

                {reel.at !== undefined && <span className="pointer-events-none absolute z-10 w-[1.5px] bg-[var(--text)] transition-[left] duration-0" style={{ left: `calc(${NAME}px + ${across(now, l.axis)} - 0.75px)`, top: -4, height: foot + 2, ...moves }} />}
            </div>
            <Foot won={won} says={reel.over ? run?.says : undefined} tone={reel.over && !won ? 'bad' : undefined} hints={l.hints}>
                <RunRow reel={reel} disabled={!run}>
                    运行
                </RunRow>
            </Foot>
        </>
    );
}

export default function RunThree() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
