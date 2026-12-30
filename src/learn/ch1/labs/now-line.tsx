import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Note, Odometer, Segmented, ink, useGoal } from '../../kit';
import { useRailPress } from '../../../hooks/useRailPress';
import { COSTS, NAMES, SLICES, WORK, caught, plan, running, share, shortest, together, type Plan } from './now-line.sim';

/* One line across four programs: this very moment. It comes apart in two at
   its foot, and what's between is a stretch of time: the same thing drawn
   wider, in which one at a time has become all four. */

const ALONE = [0, 0, 0, 0];
const ROW = 34;
const list = (who: readonly number[]) => who.map(i => NAMES[i]).join('、');

/** What the line, or the frame, has across it. */
function seen(p: Plan, two: boolean, a: number, b: number): string {
    if (a === b) {
        const now = running(p, a);
        if (now.length === 2) return `${NAMES[now[0].i]} 在 CPU 1 上执行，${NAMES[now[1].i]} 在 CPU 2 上执行。两道程序在同一时刻执行，这种情形称为并行。`;
        const swaps = p.swaps.filter(s => s.from <= a && a < s.to);
        if (!two) {
            if (now.length) return `CPU 正在执行 ${NAMES[now[0].i]}，其余三道程序都没有执行。`;
            if (!swaps.length) return '四道程序都已执行完毕，CPU 处于空闲状态。';
            return swaps[0].into === undefined ? `${NAMES[swaps[0].out]} 刚刚执行完毕，CPU 正在完成善后工作，没有执行任何程序。` : `CPU 正在由 ${NAMES[swaps[0].out]} 切换到 ${NAMES[swaps[0].into]}，在这一时刻没有执行任何程序。`;
        }
        if (!now.length && !swaps.length) return '四道程序都已执行完毕，两个 CPU 都处于空闲状态。';
        return `${[0, 1]
            .map(cpu => {
                const mine = now.find(s => s.cpu === cpu);
                return `CPU ${cpu + 1} ${mine ? `正在执行 ${NAMES[mine.i]}` : swaps.some(s => s.cpu === cpu) ? '正在切换程序' : '处于空闲状态'}`;
            })
            .join('，')}。`;
    }
    const who = caught(p, a, b);
    if (two) {
        const ms = together(p, a, b);
        if (ms === b - a) return `在这 ${ms} ms 之内，始终有两道程序同时执行，这种情形称为并行。`;
        if (ms) return `在这段时间之内，两道程序同时执行了 ${ms} ms。`;
        return who.length > 1 ? `${list(who)} 都执行过，但任何时刻都没有两道程序同时执行。` : '在这段时间之内，没有两道程序同时执行。';
    }
    if (who.length < 4) return `${list([0, 1, 2, 3].filter(i => !who.includes(i)))} 在这段时间之内没有执行过。`;
    const over = b - a - shortest(p);
    return over > 1 ? `四道程序都执行过，但这段时间还可以缩短 ${over} ms。` : `${over ? '这段时间最多还能缩短 1 ms' : '时间再缩短，就会遗漏一道程序'}。任一时刻最多有一道程序执行，而四道程序在此期间都执行过，这种情形称为并发。`;
}

/** What another way of cutting the time, or of sharing out the four, has done. */
function dealt(p: Plan, on: readonly number[], two: boolean, slice: number, cost: number): string {
    if (two) {
        const [one, other] = [0, 1].map(cpu => NAMES.map((_, i) => i).filter(i => on[i] === cpu));
        if (!one.length || !other.length) return `系统增加了一个 CPU，但四道程序都分配在 CPU ${one.length ? 1 : 2} 上，因此仍然只能轮流执行。`;
        return `CPU 1 执行 ${list(one)}，CPU 2 执行 ${list(other)}，四道程序在 ${p.end} ms 之内全部执行完毕。`;
    }
    if (cost) return `每个时间片结束之后，CPU 都要切换程序，${p.swaps.length} 次切换共用去 ${p.swaps.length * cost} ms。四道程序因此需要 ${p.end} ms 才能执行完毕。`;
    return slice < WORK ? `时间片缩短为 ${slice} ms，四道程序轮换得更加频繁，看起来更像同时执行，但每道程序仍然只获得 1/4 的 CPU 时间。` : '每道程序都连续执行 15 ms，各获得 1/4 的 CPU 时间。';
}

export default function NowLine() {
    const [two, setTwo] = useState(false);
    const [on, setOn] = useState<readonly number[]>(ALONE);
    const [slice, setSlice] = useState(WORK);
    const [cost, setCost] = useState(0);
    const [[a, b], setAt] = useState([22, 22]);
    const [held, setHeld] = useState(false);
    /** Whether the line was put where it is since the programs were last dealt out. */
    const [placed, setPlaced] = useState(false);
    const p = useMemo(() => plan(two ? on : ALONE, slice, cost), [two, on, slice, cost]);
    const end = Math.max(60, p.end);
    const inside = a === b ? running(p, a).map(s => s.i) : caught(p, a, b);

    const found = !held && (two ? placed && (a === b ? inside.length === 2 : together(p, a, b) === b - a) : inside.length === 4 && b - a <= shortest(p) + 1);

    useGoal(0, !two && found);
    useGoal(1, two && found);
    useGoal(2, !two && slice < WORK && share(p) < 0.25);

    const deal = (next: { two?: boolean; on?: readonly number[]; slice?: number; cost?: number }) => {
        const q = plan((next.two ?? two) ? (next.on ?? on) : ALONE, next.slice ?? slice, next.cost ?? cost);
        const last = Math.max(60, q.end);
        if (next.two !== undefined) setTwo(next.two);
        if (next.on) setOn(next.on);
        if (next.slice) setSlice(next.slice);
        if (next.cost !== undefined) setCost(next.cost);
        setAt([Math.min(a, last), Math.min(b, last)]);
        setPlaced(false);
    };

    const track = useRef<HTMLDivElement>(null);
    /** How far from the edge it moves the finger took hold. */
    const grip = useRef<number | null>(null);
    /** Where the frame was then, for when the browser takes the finger away. */
    const before = useRef<[number, number]>([a, b]);
    const move = (part: 'all' | 'a' | 'b', to: number) => {
        const x = Math.round(to);
        if (part === 'a') return setAt([Math.max(0, Math.min(b, x)), b]);
        if (part === 'b') return setAt([a, Math.min(end, Math.max(a, x))]);
        const from = Math.max(0, Math.min(end - (b - a), x));
        setAt([from, from + b - a]);
    };
    const press = (part: 'all' | 'a' | 'b') => ({
        begin: () => {
            grip.current = null;
            before.current = [a, b];
            setHeld(true);
        },
        to: (_: HTMLElement, x: number) => {
            const r = track.current!.getBoundingClientRect();
            const t = ((x - r.left) / r.width) * end;
            // Taken outside the frame, it comes to the finger; inside, it goes along.
            grip.current ??= part === 'a' ? a - t : part === 'b' ? b - t : a < t && t < b ? a - t : (a - b) / 2;
            move(part, t + grip.current);
        },
        end: () => {
            setHeld(false);
            setPlaced(true);
        },
        undo: () => {
            setHeld(false);
            setAt(before.current);
        },
        tap: part === 'all',
    });
    const all = useRailPress(press('all'));
    const left = useRailPress(press('a'));
    const right = useRailPress(press('b'));
    const keys = (part: 'all' | 'a' | 'b') => (e: KeyboardEvent) => {
        const at = part === 'b' ? b : a;
        const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key];
        if (by) move(part, at + by);
        else if (e.key === 'Home') move(part, 0);
        else if (e.key === 'End') move(part, end);
        else return;
        setPlaced(true);
        e.preventDefault();
    };
    const slider = (part: 'all' | 'a' | 'b', name: string) => {
        const [low, at, high] = part === 'a' ? [0, a, b] : part === 'b' ? [a, b, end] : [0, a, end - (b - a)];
        return { role: 'slider', tabIndex: 0, 'aria-label': name, 'aria-valuemin': low, 'aria-valuenow': at, 'aria-valuemax': high, 'aria-valuetext': `${at} ms`, onKeyDown: keys(part) };
    };

    const pct = (t: number) => `${(t / end) * 100}%`;
    // What the reader moves is under the finger at once; the rest goes to its place.
    const goes = 'left 460ms var(--ease-page), width 460ms var(--ease-page), background-color 150ms';
    const edge = held ? undefined : 'left 460ms var(--ease-page), width 460ms var(--ease-page)';
    const lit = (s: { i: number; from: number; to: number }, from: number) => (a === b ? s.from <= a && a < s.to : from < b && from + 1 > a);
    const wait = [0, 1].map(cpu => p.swaps.filter(s => s.cpu === cpu));
    return (
        <>
            <Segmented
                aria-label="CPU 的数目"
                options={[
                    { id: 'one', label: '一个 CPU' },
                    { id: 'two', label: '两个 CPU' },
                ]}
                value={two ? 'two' : 'one'}
                onChange={id => deal({ two: id === 'two' })}
            />
            <div className="flex items-baseline justify-between gap-3" aria-live="polite">
                <p className="text-sm text-[var(--text-muted)] tabular-nums">{a === b ? `第 ${a} ms 这一时刻` : `第 ${a} 至 ${b} ms，共 ${b - a} ms`}</p>
                <p className="flex items-baseline gap-2">
                    <span className="font-display text-[2.5rem] leading-none font-light tabular-nums">{inside.length}</span>
                    <span className="text-sm">{a === b ? '道在执行' : '道执行过'}</span>
                </p>
            </div>
            <div className="relative" style={{ height: 16 + 5 * ROW + 30 }}>
                {NAMES.map((name, i) => (
                    <div key={name} className="absolute inset-x-0 flex h-7 items-center justify-between" style={{ top: 16 + i * ROW, ...ink(i + 1) }}>
                        <span className="text-[0.9375rem] font-semibold text-[var(--c-ink)]">{name}</span>
                        {two ? (
                            <button
                                type="button"
                                className="relative z-[2] h-7 w-14 rounded-[8px] border border-[color-mix(in_oklch,var(--c)_55%,transparent)] text-xs font-medium text-[var(--c-ink)] tabular-nums"
                                aria-label={`${name} 在 CPU ${on[i] + 1} 上执行`}
                                onClick={() => deal({ on: on.map((c, n) => (n === i ? 1 - c : c)) })}
                            >
                                CPU {on[i] + 1}
                            </button>
                        ) : (
                            <span className="text-xs text-[var(--c-ink)] tabular-nums">
                                <Odometer value={share(p) * 100} decimals={1} places={3} />%
                            </span>
                        )}
                    </div>
                ))}
                <div className="absolute inset-x-0 flex h-7 items-center justify-between text-xs text-[var(--text-muted)]" style={{ top: 16 + 4 * ROW }}>
                    <span>切换</span>
                    {!two && (
                        <span className="tabular-nums" style={{ color: cost ? 'var(--danger)' : undefined }}>
                            <Odometer value={(1 - 4 * share(p)) * 100} decimals={1} places={3} />%
                        </span>
                    )}
                </div>
                <div ref={track} className="absolute inset-y-0 right-[4.25rem] left-9">
                    <div className="lane-times" aria-hidden="true">
                        <div className="lane-track" style={{ margin: 0 }}>
                            {/* A number not yet on the axis waits at its end, so it never comes flying in from outside the card. */}
                            {[0, 30, 60, 90, 120, 150, 180].map(t => (
                                <span key={t} style={{ left: pct(Math.min(t, end)), visibility: t > end ? 'hidden' : undefined, transition: goes }}>
                                    {t}
                                </span>
                            ))}
                        </div>
                    </div>
                    <div className="absolute inset-x-0 cursor-ew-resize touch-pan-y select-none" style={{ top: 16, height: 5 * ROW }} {...slider('all', a === b ? '当前时刻' : '选定的时间段')} {...all}>
                        <span className="absolute inset-y-[-3px] bg-[var(--surface-muted)]" style={{ left: pct(a), width: pct(b - a), transition: edge }} />
                        {/* Each ms of work is a piece of its own, so a finer cut takes a run apart. */}
                        {NAMES.map((_, i) =>
                            p.slices
                                .filter(s => s.i === i)
                                .flatMap(s => Array.from({ length: s.to - s.from }, (_, n) => ({ s, at: s.from + n })))
                                .map(({ s, at }, n) => (
                                    <span
                                        key={`${i}.${n}`}
                                        className="absolute h-7"
                                        style={
                                            {
                                                ...ink(i + 1),
                                                top: i * ROW,
                                                left: pct(at),
                                                width: `calc(${pct(1)} + ${at + 1 < s.to ? 1 : 0}px)`,
                                                background: lit(s, at) ? 'var(--c)' : 'color-mix(in oklab, var(--c) 24%, var(--bg))',
                                                transition: goes,
                                            } as CSSProperties
                                        }
                                    />
                                )),
                        )}
                        {wait.map((swaps, cpu) =>
                            swaps.map((s, n) => <span key={`${cpu}.${n}`} className="absolute h-7 bg-[var(--danger)]" style={{ top: 4 * ROW, left: pct(s.from), width: pct(s.to - s.from), transition: goes }} />),
                        )}
                        {[a, b].map((t, n) => (
                            <i key={n} className="absolute inset-y-[-3px] -ml-px w-[2px] bg-[var(--text)]" style={{ left: pct(t), transition: edge }} />
                        ))}
                    </div>
                    {[
                        { part: 'a' as const, at: a, name: '时间段的起点', rail: left, side: '-translate-x-full rounded-l-[8px]', d: 'M10 4 6 8l4 4' },
                        { part: 'b' as const, at: b, name: '时间段的终点', rail: right, side: 'rounded-r-[8px]', d: 'm6 4 4 4-4 4' },
                    ].map(h => (
                        <div
                            key={h.part}
                            className={`absolute bottom-0 grid h-[30px] w-[30px] cursor-ew-resize touch-pan-y place-items-center border border-[var(--text)] bg-[var(--bg)] select-none ${h.side}`}
                            style={{ left: pct(h.at), transition: edge }}
                            {...slider(h.part, h.name)}
                            {...h.rail}
                        >
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d={h.d} />
                            </svg>
                        </div>
                    ))}
                </div>
            </div>
            <Note lines={3} tone={found && placed ? 'good' : undefined}>
                {held || placed ? seen(p, two, a, b) : dealt(p, on, two, slice, cost)}
            </Note>
            <div className="grid gap-1">
                <div className="stepper">
                    <span>时间片/ms</span>
                    <Segmented aria-label="时间片，毫秒" options={SLICES.map(ms => ({ id: String(ms), label: String(ms) }))} value={String(slice)} onChange={id => deal({ slice: Number(id) })} />
                </div>
                <div className="stepper">
                    <span>切换开销/ms</span>
                    <Segmented aria-label="切换开销，毫秒" options={COSTS.map(ms => ({ id: String(ms), label: String(ms) }))} value={String(cost)} onChange={id => deal({ cost: Number(id) })} />
                </div>
            </div>
        </>
    );
}
