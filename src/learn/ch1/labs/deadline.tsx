import { useMemo, useRef, type CSSProperties } from 'react';
import { useRailPress } from '../../../hooks/useRailPress';
import { Foot, RunRow, ink, play, reducedMotion, useDraft, useLevel, useReel } from '../../kit';
import { AXIS, drawn, judge, LATEST, LEVELS, pack, START, STEP, TASKS, unpack, type Piece } from './deadline.sim';

/* The reader slides three tasks along the time they arrive at. Then the time
   goes by and pushes along whatever is left of them, towards the lines that
   are their deadlines; what lies beyond its line is red as soon as it does. */

/** One for each task, none of them near the red of being late. */
const HUES = [2, 3, 5];
const TIMES = [0, 30, 60, 90, 120, 150];
const pct = (ms: number) => `${(ms / AXIS) * 100}%`;
const spanned = (from: number, to: number): CSSProperties => ({ left: pct(from), width: pct(to - from) });
const clamp = (ms: number) => Math.max(0, Math.min(LATEST, Math.round(ms / STEP) * STEP));

/** The present, in every track by itself: it would strike out the words between them. */
const Now = ({ at, moves }: { at?: number; moves: CSSProperties }) => at !== undefined && <i className="pointer-events-none absolute -inset-y-1 z-10 w-[1.5px] bg-[var(--text)]" style={{ left: `calc(${pct(at)} - 0.75px)`, ...moves }} aria-hidden="true" />;

interface LaneProps {
    i: number;
    at: number;
    pieces: readonly Piece[];
    /** How long it has taken so far, once it's under way. */
    took?: number;
    done: boolean;
    now?: number;
    locked: boolean;
    moves: CSSProperties;
    onMove: (at: number) => void;
}
function Lane({ i, at, pieces, took, done, now, locked, moves, onMove }: LaneProps) {
    const x = TASKS[i];
    const by = at + x.limit;
    /** Where in the block it was taken hold of, in ms. */
    const grip = useRef<number>();
    const before = useRef(at);
    const press = useRailPress({
        begin: () => {
            grip.current = undefined;
            before.current = at;
            if (!locked) play('lift');
        },
        to: (el, clientX) => {
            const r = el.getBoundingClientRect();
            const ms = ((clientX - r.left) / r.width) * AXIS;
            grip.current ??= ms >= at && ms <= Math.max(...pieces.map(p => p.to)) ? ms - at : x.need / 2;
            onMove(clamp(ms - grip.current));
        },
        end: () => !locked && play('place'),
        undo: () => onMove(before.current),
        tap: true,
    });
    const late = pieces.some(p => p.late);
    return (
        <div style={ink(HUES[i])}>
            <div className="flex items-baseline gap-2 text-xs whitespace-nowrap tabular-nums">
                <span className="text-sm font-semibold text-[var(--c-ink)]">{x.name}</span>
                <span className="text-[var(--text-muted)]">
                    {x.hard ? '硬实时' : '软实时'}，限 {x.limit} ms
                </span>
                {took === undefined ? (
                    <span className="ml-auto">{at} ms 到达</span>
                ) : (
                    <span className={`ml-auto ${late ? 'font-semibold text-[var(--danger)]' : done ? 'font-semibold' : ''}`}>历时 {took} ms</span>
                )}
            </div>
            <div
                role="slider"
                tabIndex={0}
                aria-label={`${x.name}的到达时刻`}
                aria-disabled={locked || undefined}
                aria-valuemin={0}
                aria-valuemax={LATEST}
                aria-valuenow={at}
                aria-valuetext={`${at} ms 到达，需要 ${x.need} ms，截止时间为 ${by} ms`}
                className="relative mt-1 h-9 touch-pan-y rounded-[8px] bg-[var(--surface-muted)] select-none"
                style={{ cursor: locked ? 'default' : 'ew-resize' }}
                onKeyDown={e => {
                    const to = { ArrowRight: at + STEP, ArrowUp: at + STEP, ArrowLeft: at - STEP, ArrowDown: at - STEP, Home: 0, End: LATEST }[e.key];
                    if (to === undefined) return;
                    e.preventDefault();
                    onMove(clamp(to));
                }}
                {...press}
            >
                <span className="absolute inset-y-0 rounded-l-[8px]" style={{ ...spanned(at, by), backgroundColor: 'color-mix(in oklab, var(--c) 13%, transparent)' }} />
                {pieces.map(p => (
                    <span
                        key={`${p.late}${p.past ? p.from : ''}`}
                        className="absolute inset-y-1 grid place-items-center text-[0.8125rem] font-semibold tabular-nums"
                        style={{
                            ...spanned(p.from, p.to),
                            ...moves,
                            // Cut by the deadline, it's still one piece of work.
                            borderRadius: p.late && p.from === by ? '0 6px 6px 0' : late && p.to === by ? '6px 0 0 6px' : 6,
                            ...(p.past
                                ? { color: 'var(--bg)', backgroundColor: p.late ? 'var(--danger)' : 'var(--c-ink)' }
                                : { color: p.late ? 'var(--danger)' : 'var(--c-ink)', backgroundColor: `color-mix(in oklab, ${p.late ? 'var(--danger)' : 'var(--c)'} 22%, var(--bg))`, boxShadow: `inset 0 0 0 1px ${p.late ? 'var(--danger)' : 'var(--c)'}` }),
                        }}
                    >
                        {p.to - p.from >= 10 && p.to - p.from}
                    </span>
                ))}
                <i className="absolute -inset-y-0.5 w-[2px] bg-[var(--c-ink)]" style={{ left: `calc(${pct(by)} - 1px)` }} />
                <Now at={now} moves={moves} />
            </div>
        </div>
    );
}

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    // A level is found as the one before it was left: what broke that scheduler is there to be tried on this one.
    const first = useDraft('0', START);
    const second = useDraft('1', first[0]);
    const third = useDraft('2', second[0]);
    const fourth = useDraft('3', third[0]);
    const [text, keep] = [first, second, third, fourth][level];
    const at = useMemo(() => unpack(text), [text]);
    const run = useMemo(() => judge(l, at), [l, at]);
    const pace = (n: number) => (run.spans.some(s => s.from <= n * STEP && n * STEP < s.to) ? 340 : 90);
    const reel = useReel(run.end / STEP, pace, n => {
        const from = (n - 1) * STEP;
        // The CPU is heard at work, and otherwise as it turns to another task.
        const span = run.spans.find(s => s.from <= from && from < s.to);
        if (span) play(span.from === from ? 'flow' : 'tick');
    });
    const shown = reel.at !== undefined;
    const now = (reel.at ?? 0) * STEP;
    const won = reel.over && run.won;
    const moves: CSSProperties = reel.running && now > 0 && !reducedMotion() ? { transition: `left ${pace(now / STEP - 1)}ms linear, width ${pace(now / STEP - 1)}ms linear` } : {};
    const move = (i: number, to: number) => {
        if (reel.running || to === at[i]) return;
        play('notch');
        reel.clear();
        keep(pack(at.map((t, j) => (j === i ? to : t))));
    };
    const spans = shown ? run.spans.filter(s => s.from <= now).map(s => ({ ...s, to: Math.min(s.to, now) })) : [];
    return (
        <>
            <div className="grid gap-4">
                <div>
                    <div className="flex items-baseline gap-2 text-xs whitespace-nowrap">
                        <span className="text-sm font-semibold">CPU</span>
                        <span className="text-[var(--text-muted)]">{l.rule}</span>
                    </div>
                    <div className="relative mt-1 h-7 rounded-[8px] bg-[var(--surface-muted)]" role="img" aria-label={`CPU：${spans.map(s => `${TASKS[s.i].name}从 ${s.from} ms 到 ${s.to} ms`).join('，') || '空闲'}`}>
                        {spans.map(s => (
                            <span key={s.from} className="absolute inset-y-0 grid place-items-center overflow-hidden rounded-[6px] text-[0.8125rem] font-semibold whitespace-nowrap" style={{ ...ink(HUES[s.i]), ...spanned(s.from, s.to), ...moves, color: 'var(--bg)', backgroundColor: 'var(--c-ink)' }}>
                                {s.to - s.from >= 15 ? TASKS[s.i].name : s.to - s.from >= 10 ? TASKS[s.i].name[0] : ''}
                            </span>
                        ))}
                        <Now at={shown ? now : undefined} moves={moves} />
                    </div>
                </div>
                {TASKS.map((x, i) => (
                    <Lane key={x.name} i={i} at={at[i]} pieces={drawn(i, at, shown ? run : undefined, now)} took={shown && now > at[i] ? Math.min(now, run.done[i]) - at[i] : undefined} done={now >= run.done[i]} now={shown ? now : undefined} locked={reel.running} moves={moves} onMove={to => move(i, to)} />
                ))}
            </div>
            <div className="lane-times relative h-4 text-xs whitespace-nowrap text-[var(--text-muted)] tabular-nums" aria-hidden="true">
                {TIMES.map(t => (
                    <span key={t} className="absolute" style={{ left: pct(t), translate: t === 0 ? '0' : t === AXIS ? '-100%' : '-50%' }}>
                        {t === AXIS ? `${t} ms` : t}
                    </span>
                ))}
            </div>
            <Foot won={won} says={reel.over ? run.says : undefined} tone={reel.over && !won ? 'bad' : undefined} hints={l.hints}>
                <RunRow reel={reel}>运行</RunRow>
            </Foot>
        </>
    );
}

export default function Deadline() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
