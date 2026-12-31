import { useMemo, useState, type CSSProperties } from 'react';
import { Foot, Graph, RunRow, ink, play, reducedMotion, useDrag, useDraft, useLevel, useReel, type GraphNode } from '../../kit';
import { ALL, LEVELS, NAMES, START, arrowOf, fits, judge, longest, moved, pack, unpack } from './two-cpus.sim';

/* Who waits for whom, the list in which the tasks are taken, and what the
   CPUs make of it, one group of lanes for each number of CPUs. In the first
   two levels the reader orders the list. In the third the lab does, as badly
   as it can, and the reader has one arrow to hold it off with. */

const NAME = '3rem';
const TILE = 34;
const GAP = 4;
/** Between two groups of lanes. */
const APART = 12;
const PACE = 380;
interface Look {
    /** Across in %, down in px. */
    at: readonly (readonly [x: number, y: number])[];
    h: number;
    lane: number;
    hue: (task: number) => number | undefined;
}
const FAN: Look = {
    at: [[38, 90], [11, 158], [29, 158], [47, 158], [65, 158], [62, 24], [89, 24], [11, 24], [36, 24]],
    h: 182,
    lane: 20,
    hue: i => (i < 5 ? 2 : i < 7 ? 5 : undefined),
};
const LOOKS: readonly Look[] = [
    {
        at: [[7, 76], [28.5, 24], [28.5, 76], [28.5, 128], [50, 46], [50, 100], [50, 152], [71.5, 70], [93, 112]],
        h: 176,
        lane: 28,
        hue: () => 2,
    },
    FAN,
    FAN,
];
const COUNT: Record<number, string> = { 2: '两台', 3: '三台', 4: '四台' };

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    const look = LOOKS[level];
    const guards = level === 2;
    const [text, keep] = useDraft(String(level), guards ? '' : START);
    const order = useMemo(() => unpack(text), [text]);
    const arrow = useMemo(() => (guards ? arrowOf(l, text) : undefined), [guards, l, text]);
    const run = useMemo(() => judge(level, order, arrow), [level, order, arrow]);
    const [picked, pick] = useState<number>();
    const last = Math.max(1, ...run.runs.map(r => r.end));
    const reel = useReel(last, PACE, at => play(run.runs.some(r => r.turns.some(t => t.from === at - 1)) ? 'place' : 'tick'));
    const now = reel.at ?? 0;
    const won = reel.over && run.won;

    const change = (next: string) => {
        if (next === text) return;
        reel.clear();
        keep(next);
    };
    const move = (task: number, to: number) => {
        pick(undefined);
        change(pack(moved(order, task, to)));
    };
    const drag = useDrag({ drop: (task, to) => move(Number(task), Number(to)), can: () => !reel.running });
    const tap = (task: number) => {
        if (picked === undefined || picked === task) {
            play('lift');
            pick(picked === task ? undefined : task);
        } else {
            play('place');
            move(picked, order.indexOf(task));
        }
    };
    const draw = (from: string, to: string) => {
        const next = from + to;
        play(next === text ? 'unplug' : 'plug');
        change(next === text ? '' : next);
    };

    const listed = guards ? run.order : drag.held !== null && drag.over !== null ? moved(order, Number(drag.held), Number(drag.over)) : order;
    const place = (n: number): CSSProperties => ({ left: `calc(${NAME} + (100% - ${NAME}) * ${n / 9})`, width: `calc((100% - ${NAME}) / 9)` });
    const colours = (task: number) => ({ '--c': 'var(--text-muted)', '--c-ink': 'var(--text)', ...ink(look.hue(task)) }) as CSSProperties;

    const path = useMemo(() => longest(l.need, l.arrows).way, [l]);
    const node = (i: number): GraphNode => {
        const tone = reel.over && run.late.includes(i) ? 'bad' : won && level === 0 && path.includes(i) ? 'on' : undefined;
        return { id: NAMES[i], x: look.at[i][0], y: look.at[i][1], shape: 'round', w: 42, name: NAMES[i], sub: l.need[i], says: `任务 ${NAMES[i]}，${l.need[i]} ms`, tone, k: tone ? undefined : look.hue(i) };
    };
    const back = (a: number, b: number) => arrow && arrow[0] === b && arrow[1] === a;
    const edges = [
        ...l.arrows.map(([a, b]) => ({ from: NAMES[a], to: NAMES[b], bend: back(a, b) ? 9 : 0, tone: won && level === 0 && path.indexOf(b) > 0 && path[path.indexOf(b) - 1] === a ? ('on' as const) : undefined })),
        ...(arrow ? [{ from: NAMES[arrow[0]], to: NAMES[arrow[1]], tone: 'on' as const, bend: l.arrows.some(([a, b]) => back(a, b)) ? 9 : 0 }] : []),
    ];

    const across = (ms: number) => `(100% - ${NAME}) * ${ms / l.axis}`;
    const step = look.lane + GAP;
    const tops = l.cpus.map((_, i) => l.cpus.slice(0, i).reduce((y, n) => y + n * step - GAP + APART, 0));
    const foot = tops[tops.length - 1] + l.cpus[l.cpus.length - 1] * step - GAP;
    const flows: CSSProperties = reducedMotion() ? { transitionDuration: '0ms' } : reel.running ? { transitionDuration: `${PACE}ms`, transitionTimingFunction: 'linear' } : {};
    const ticks = [0, 4, 8, 12, 16, 20].filter(t => t <= l.axis && Math.abs(t - l.aim) > 2);
    return (
        <>
            <Graph
                h={look.h}
                label={`九项任务的前趋关系：${edges.map(e => `${e.from} 指向 ${e.to}`).join('，')}`}
                nodes={ALL.map(node)}
                edges={edges}
                onJoin={guards && !reel.running ? draw : undefined}
                canJoin={(a, b) => fits(l, NAMES.indexOf(a), NAMES.indexOf(b))}
                onEdge={guards && !reel.running ? e => e.from + e.to === text && draw(e.from, e.to) : undefined}
            />
            <div {...drag.on} className="relative select-none" style={{ height: TILE }}>
                <span className="lane-name absolute left-0" style={{ top: `calc(${TILE / 2}px - 0.5625rem)`, padding: 0 }}>
                    次序
                </span>
                {ALL.map(n => (
                    <span key={n} data-drop={guards ? undefined : n} className="absolute inset-y-0 px-0.5" style={place(n)}>
                        <span className="block h-full rounded-[8px] bg-[var(--surface-muted)]" />
                    </span>
                ))}
                {ALL.map(i => {
                    const held = drag.held === String(i);
                    const at = place((held ? order : listed).indexOf(i));
                    if (guards)
                        return (
                            reel.at !== undefined && (
                                <span key={i} className="absolute grid h-full place-items-center text-sm font-semibold text-[var(--c-ink)]" style={{ ...colours(i), ...at }}>
                                    {NAMES[i]}
                                </span>
                            )
                        );
                    return (
                        <button
                            key={i}
                            type="button"
                            data-drag={i}
                            className="absolute h-full touch-none px-0.5 transition-[left,translate] duration-200 ease-out data-held:z-10 data-held:transition-none"
                            style={{ ...colours(i), ...at }}
                            aria-label={`任务 ${NAMES[i]}，第 ${order.indexOf(i) + 1} 位`}
                            aria-pressed={picked === i}
                            disabled={reel.running}
                            onClick={() => tap(i)}
                        >
                            <span className="grid h-full place-items-center rounded-[8px] text-sm font-semibold text-[var(--c-ink)]" style={{ backgroundColor: 'color-mix(in oklab, var(--c) 18%, var(--bg))', boxShadow: picked === i ? 'inset 0 0 0 2px var(--c-ink)' : undefined }}>
                                {NAMES[i]}
                            </span>
                        </button>
                    );
                })}
            </div>
            <div className="relative" style={{ height: foot + 20 }}>
                {run.runs.map((r, g) => {
                    const all = r.turns.length === ALL.length;
                    return (
                        <div key={r.cpus} role="img" aria-label={`${COUNT[r.cpus]}处理机：${reel.at === undefined ? '尚未运行' : r.turns.filter(t => t.from < now).map(t => `处理机 ${t.cpu + 1} 从 ${t.from} ms 起执行 ${NAMES[t.task]}`).join('，')}`}>
                            <span className="absolute left-0 text-[0.8125rem] leading-[1.125rem] text-[var(--text-muted)]" style={{ top: tops[g] + 1 }}>
                                {COUNT[r.cpus]}
                                {reel.at !== undefined && now >= (all ? r.end : last) && (
                                    <span className="block font-semibold whitespace-nowrap tabular-nums" style={{ color: !all || r.end > l.aim ? 'var(--danger)' : 'var(--accent-ink)' }}>
                                        {all ? `${r.end} ms` : '未完成'}
                                    </span>
                                )}
                            </span>
                            {Array.from({ length: r.cpus }, (_, c) => (
                                <span key={c} className="absolute right-0 rounded-[6px] bg-[var(--surface-muted)]" style={{ left: NAME, top: tops[g] + c * step, height: look.lane }} />
                            ))}
                            {reel.at !== undefined &&
                                r.turns.map(t => {
                                    const wide = Math.max(0, Math.min(t.to, now) - t.from);
                                    const late = reel.over && run.late[g] === t.task;
                                    return (
                                        <span
                                            key={t.task}
                                            className="lane-bar transition-[width] duration-0"
                                            data-tone={late ? 'bad' : undefined}
                                            data-gone={t.from > now || undefined}
                                            style={{ ...(late ? undefined : colours(t.task)), left: `calc(${NAME} + ${across(t.from)})`, width: `calc(${across(wide)} - 1px)`, top: tops[g] + t.cpu * step, bottom: 'auto', height: look.lane, border: 0, borderRadius: 6, backgroundColor: 'color-mix(in oklab, var(--c) 21%, var(--bg))', ...flows }}
                                        >
                                            {wide > 0 && NAMES[t.task]}
                                        </span>
                                    );
                                })}
                        </div>
                    );
                })}
                <span className="pointer-events-none absolute w-[1.5px] bg-[var(--accent)]" style={{ left: `calc(${NAME} + ${across(l.aim)} - 0.75px)`, top: -3, height: foot + 5 }} />
                {[...ticks, l.aim].map(t => (
                    <span key={t} className="absolute -translate-x-1/2 text-xs tabular-nums" style={{ left: `calc(${NAME} + ${across(t)})`, top: foot + 3, ...(t === l.aim ? { fontWeight: 600, color: 'var(--accent-ink)' } : { color: 'var(--text-muted)' }) }}>
                        {t}
                    </span>
                ))}
                <span className="absolute left-0 text-xs text-[var(--text-muted)]" style={{ top: foot + 3 }}>
                    ms
                </span>
                {reel.at !== undefined && <span className="pointer-events-none absolute w-[1.5px] bg-[var(--text)] transition-[left] duration-0" style={{ left: `calc(${NAME} + ${across(now)} - 0.75px)`, top: -3, height: foot + 5, ...flows }} />}
            </div>
            <Foot won={won} says={reel.over ? run.says : undefined} tone={reel.over && !won ? 'bad' : undefined} hints={l.hints}>
                <RunRow reel={reel}>{guards ? '试遍次序' : '运行'}</RunRow>
            </Foot>
        </>
    );
}

export default function TwoCpus() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
