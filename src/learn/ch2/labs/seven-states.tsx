import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft } from '../../../components/icons';
import { Foot, Graph, ink, play, reducedMotion, rem, useDraft, useLaid, useLevel, useUnit, useWidth, type GraphNode } from '../../kit';
import { can, follow, inside, LEVELS, NAME, P, pieces, ROOM, state, STATES, type Frame, type State } from './seven-states.sim';

/* The map of the seven states, with memory on its left and the disk on its
   right. The reader's hand moves a process across; time moves it up and down.
   Every press is one ms, and a road is there once somebody has gone along it.
   Under the map, each process's job is its own time chart: what hasn't been
   done yet is pushed along by the time that goes by. */

/** One for each process, none of them near the red of an idle CPU. */
const HUES = [2, 3, 5];
const TOK = 28;
const APART = 31;
/** Under the middle of its place, whose name is over it. */
const DOWN = 11;
const H = 60;
/** Middles, across in % and down in px, and how wide. */
const AT: Record<State, [x: number, y: number, w: number]> = {
    end: [20, 30, 104],
    new: [66, 30, 104],
    run: [11.5, 172, 52],
    ready: [41.5, 128, 70],
    block: [41.5, 216, 70],
    readyS: [80.4, 128, 102],
    blockS: [80.4, 216, 102],
};
const ZONES = [
    { name: '内存', from: 0, to: 56 },
    { name: '外存', from: 60.8, to: 100 },
];
const TOP = 90;
const FOOT = 274;
/** Two ways side by side, and one that passes between the places in memory. */
const BEND: Record<string, number> = { 'run>readyS': 18, 'ready>readyS': 7, 'readyS>ready': 7, 'block>blockS': 7, 'blockS>block': 7 };
const node = (s: State): GraphNode => ({ id: s, x: AT[s][0], y: AT[s][1], w: AT[s][2], h: H, name: <span className="block h-12">{NAME[s]}</span>, says: NAME[s] });

type XY = readonly [x: number, y: number];
/** Where the process stands in its state's place, beside whoever else is there; `u` is how large a px of the map is drawn. */
function spot(f: Frame, i: number, w: number, u: number): XY {
    const s = state(f, i);
    const here = s === 'ready' ? f.queue : f.procs.map((_, n) => n).filter(n => state(f, n) === s);
    return [(AT[s][0] / 100) * w + (here.indexOf(i) - (here.length - 1) / 2) * APART * u, (AT[s][1] + DOWN) * u];
}

/** Someone on the map, who goes there by way of every state gone through. */
function Walker({ i, at, by, step, name, off, onClick }: { i: number; at: XY; by: readonly XY[]; step: number; name: string; off: boolean; onClick: () => void }) {
    const el = useRef<HTMLButtonElement>(null);
    const was = useRef({ at, step });
    useLayoutEffect(() => {
        const from = was.current;
        was.current = { at, step };
        if (from.step === step || !from.at[0] || (from.at[0] === at[0] && from.at[1] === at[1]) || reducedMotion()) return;
        const way = [from.at, ...(step === from.step + 1 ? by : []), at];
        const a = el.current!.animate(
            way.map(([x, y]) => ({ translate: `${x - at[0]}px ${y - at[1]}px` })),
            { duration: 240 + 160 * (way.length - 2), easing: 'cubic-bezier(0.45, 0, 0.3, 1)' },
        );
        return () => a.cancel();
        // Only when time has gone by: another width isn't a way to go.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [step]);
    return (
        <button
            ref={el}
            type="button"
            className="tok"
            data-on=""
            disabled={off}
            aria-label={name}
            style={{ ...ink(HUES[i]), position: 'absolute', left: `calc(${at[0]}px - ${rem(TOK / 2)})`, top: `calc(${at[1]}px - ${rem(TOK / 2)})`, width: rem(TOK), minWidth: rem(TOK), padding: 0, opacity: 1, boxShadow: off ? 'none' : undefined }}
            onClick={onClick}
        >
            {P(i)}
        </button>
    );
}

const LANE = rem(34);
const BAR = 24;
const GAP = 6;

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    const [orders, keep] = useDraft(String(level), '');
    const answer = useLaid(String(level));
    const run = useMemo(() => follow(level, orders), [level, orders]);
    const [full, setFull] = useState<number>();
    const [box, w] = useWidth();
    const u = useUnit();
    const now = run.frames.length - 1;
    const f = run.frames[now];

    const go = (i?: number) => {
        if (i !== undefined && !can(f, i)) {
            play('lift');
            return setFull(i);
        }
        play(i === undefined ? 'tick' : 'place');
        setFull(undefined);
        // What a draft from before had left over is dropped here. An answer goes on as it was given.
        const next = answer?.startsWith(orders.slice(0, now)) ? answer[now] : undefined;
        keep(orders.slice(0, now) + (i === undefined ? (next ?? '.') : i + 1));
    };
    const back = (to: number) => {
        play(to ? 'tick' : 'page');
        setFull(undefined);
        keep(orders.slice(0, to));
    };

    const fresh = new Set(now ? f.ways.flatMap(way => way.slice(1).map((s, n) => `${way[n]}>${s}`)) : []);
    const roads = [...new Set(run.walked)].map(road => {
        const [from, to] = road.split('>');
        return { from, to, bend: BEND[road], tone: fresh.has(road) ? ('on' as const) : undefined };
    });

    const across = (ms: number) => `(100% - ${LANE}) * ${ms / l.axis}`;
    const span = (from: number, to: number): CSSProperties => ({ left: `calc(${LANE} + ${across(from)})`, width: `calc(${across(Math.min(to, l.axis) - from)})` });
    const row = (n: number) => n * (BAR + GAP);
    const foot = row(l.jobs.length + 1);
    const line = (ms: number, colour: string) => <span className="pointer-events-none absolute w-[1.5px]" style={{ left: `calc(${LANE} + ${across(ms)} - 0.75px)`, top: -4, height: rem(foot + 2), backgroundColor: colour }} />;
    const ticks = Array.from({ length: Math.ceil(l.axis / 5) }, (_, i) => i * 5).filter(t => t === l.limit || Math.abs(t - l.limit) > 1);
    if (!ticks.includes(l.limit)) ticks.push(l.limit);
    /** Who had the CPU, stretch by stretch; -1 stands for nobody. */
    const cpu: { from: number; to: number; who: number }[] = [];
    run.frames.slice(1).forEach((x, t) => {
        const who = x.did.indexOf('run');
        const on = cpu[cpu.length - 1];
        if (on?.who === who && t > 1) on.to = t + 1;
        else cpu.push({ from: t, to: t + 1, who });
    });

    return (
        <>
            <div ref={box} className="relative select-none">
                {ZONES.map(z => (
                    <div key={z.name} className="absolute rounded-[12px] bg-[var(--surface-muted)]" style={{ left: `${z.from}%`, width: `${z.to - z.from}%`, top: rem(TOP), height: rem(FOOT - TOP) }}>
                        <span className="absolute bottom-1.5 left-2.5 text-[0.8125rem] leading-[1.125rem] text-[var(--text-muted)] tabular-nums">
                            {z.name}
                            {!z.from && ` ${inside(f)} / ${ROOM}`}
                        </span>
                    </div>
                ))}
                <Graph h={FOOT} label={f.procs.map((_, i) => `${P(i)} 处于${NAME[state(f, i)]}状态`).join('，')} nodes={STATES.map(node)} edges={roads}>
                    {w > 0 &&
                        f.procs.map((_, i) => (
                            <Walker
                                key={i}
                                i={i}
                                at={spot(f, i, w, u)}
                                by={f.ways[i].slice(1, -1).map(s => [(AT[s][0] / 100) * w, (AT[s][1] + DOWN) * u] as const)}
                                step={now}
                                name={`${P(i)}，${NAME[state(f, i)]}`}
                                off={run.over || state(f, i) === 'end'}
                                onClick={() => go(i)}
                            />
                        ))}
                </Graph>
            </div>

            <div className="relative" style={{ height: rem(foot + 18) }}>
                {['CPU', ...l.jobs.map((_, i) => P(i))].map((name, n) => (
                    <span key={name} className="lane-name absolute left-0" data-k={n ? '' : undefined} style={{ ...ink(n ? HUES[n - 1] : undefined), top: rem(row(n) + 3), padding: 0 }}>
                        {name}
                    </span>
                ))}
                <span className="absolute right-0 rounded-[6px] bg-[var(--surface-muted)]" style={{ left: LANE, top: 0, height: rem(BAR) }} />
                {/* Behind the bars: it mustn't cross out what's written on them. */}
                {line(l.limit, 'var(--accent)')}
                {now > 0 && line(now, 'var(--text)')}
                {cpu.map(({ from, to, who }) => {
                    // Alone, a process leaves the CPU idle whatever is done; that's no fault to be shown.
                    if (who < 0 && (!from || !level)) return null;
                    return (
                        <span key={from} className="lane-bar" data-tone={who < 0 ? 'bad' : undefined} style={{ ...(who < 0 ? { backgroundColor: 'var(--c)' } : ink(HUES[who])), ...span(from, to), top: 0, bottom: 'auto', height: rem(BAR), border: 0, borderRadius: 6 }}>
                            {who >= 0 && to - from > 1 && P(who)}
                        </span>
                    );
                })}
                {l.jobs.map((_, i) =>
                    pieces(l, run.frames, i)
                        .filter(p => p.from < l.axis)
                        .map((p, n) => (
                            <span key={`${i}.${n}`} className="absolute px-px" style={{ ...ink(HUES[i]), ...span(p.from, p.to), top: rem(row(i + 1)), height: rem(BAR) }}>
                                <span
                                    className="grid h-full place-items-center overflow-hidden rounded-[6px] text-[0.8125rem] font-semibold whitespace-nowrap tabular-nums"
                                    style={{ color: 'var(--c-ink)', backgroundColor: p.io ? 'var(--bg)' : 'color-mix(in oklab, var(--c) 18%, var(--bg))', boxShadow: p.io ? 'inset 0 0 0 1px var(--c)' : undefined }}
                                >
                                    {Math.min(p.to, l.axis) - p.from > 1 && `${p.io && Math.min(p.to, l.axis) - p.from > 3 ? 'I/O ' : ''}${p.to - p.from}`}
                                </span>
                            </span>
                        )),
                )}
                {ticks.map(t => (
                    <span key={t} className="absolute -translate-x-1/2 text-xs tabular-nums" style={{ left: `calc(${LANE} + ${across(t)})`, top: rem(foot), ...(t === l.limit ? { fontWeight: 600, color: 'var(--accent-ink)' } : { color: 'var(--text-muted)' }) }}>
                        {t}
                    </span>
                ))}
                <span className="lane-name absolute left-0" style={{ top: rem(foot - 1), padding: 0 }}>
                    ms
                </span>
            </div>

            <Foot
                won={run.won}
                says={run.says ?? (full === undefined ? undefined : `${f.procs.flatMap((p, i) => (p.inside ? [P(i)] : [])).join(' 和 ')} 占用了内存中的全部位置，${P(full)} 不能调入内存。`)}
                tone={run.over && !run.won ? 'bad' : undefined}
                hints={l.hints}
            >
                <button type="button" className="btn-primary btn-sm" disabled={run.over} onClick={() => go()}>
                    前进 1 ms
                </button>
                <button type="button" className="lab-icon" aria-label="后退 1 ms" title="后退 1 ms" disabled={!now} onClick={() => back(now - 1)}>
                    <ArrowLeft size={18} />
                </button>
                <button type="button" className="btn-secondary btn-sm" disabled={!now} onClick={() => back(0)}>
                    重来
                </button>
            </Foot>
        </>
    );
}

export default function SevenStates() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
