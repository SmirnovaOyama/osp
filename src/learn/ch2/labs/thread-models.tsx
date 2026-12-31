import { useMemo, type CSSProperties } from 'react';
import { Foot, ink, play, reducedMotion, RunRow, rem, useDraft, useLevel, useReel, Wires, type Part, type Wire } from '../../kit';
import { LEVELS, readPlan, run, START, type Bar, type Doing, type Frame, type Run, type Work } from './thread-models.sim';

/* User threads above, each a column of the ms it still has to compute and to
   wait for the disk; kernel threads below them, and the reader's wires
   between. The columns run down, the time line under the board fills up, and
   it can be seen there which reading left a CPU without anything to do. */

const HUES = [10, 3, 2, 5, 4, 6];
const MS = 6;
const TILE = 26;
const NOW: Record<Doing, string> = { none: '', ready: '就绪', runs: '', reads: '阻塞', done: '完成' };
const PACE = [560, 380, 520, 270];
const EVERY = [2, 6, 4, 10];

/** What a thread has left to do, the next ms at the bottom: bricks for the CPU, a line for the disk. */
function Column({ work: [first, read = 0, rest = 0], past, high, pace }: { work: Work; past: number; high: number; pace: number }) {
    return (
        <span className="relative mx-auto mt-1 block w-7 overflow-hidden" style={{ height: rem(high * MS) }}>
            <span className="absolute inset-0 transition-[translate] ease-linear" style={{ translate: `0 ${rem(past * MS)}`, transitionDuration: reducedMotion() ? '0ms' : `${pace}ms` }}>
                {Array.from({ length: first + read + rest }, (_, i) => {
                    const waits = i >= first && i < first + read;
                    return <i key={i} className="absolute" style={{ bottom: rem(i * MS), left: waits ? 'calc(50% - 1px)' : 0, width: waits ? 2 : '100%', height: rem(waits ? MS : MS - 1.5), backgroundColor: 'var(--c)' }} />;
                })}
            </span>
        </span>
    );
}
const told = ([first, read, rest]: Work) => (read ? `计算 ${first} ms，读取磁盘 ${read} ms，再计算 ${rest} ms` : `计算 ${first} ms`);

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    const [kept, keep] = useDraft(level ? 'six' : 'three', START[level ? 1 : 0]);
    const plan = useMemo(() => readPlan(kept, l), [kept, l]);
    const r = useMemo(() => run(level, plan), [level, plan]);
    const starts = useMemo(() => new Set(r.cpus.flatMap(c => c.map(b => b.from))), [r]);
    const reel = useReel(r.frames.length - 1, PACE[level], at => play(starts.has(at - 1) ? 'place' : 'tick'));
    const now = reel.at ?? 0;
    const f: Frame = r.frames[now];
    const won = reel.over && r.won;

    const high = Math.max(...l.work.map(([a, b = 0, c = 0]) => a + b + c));
    const tall = TILE + high * MS + 8;
    const [top, low] = [24 + tall / 2, 24 + tall + 74 + 22];
    const n = l.work.length;
    const parts: Part[] = [
        ...l.work.map((w, i): Part => ({
            id: `t${i + 1}`,
            name: (
                <>
                    T{i + 1}
                    <Column work={w} past={f.past[i]} high={high} pace={reel.running ? PACE[level] : 160} />
                </>
            ),
            x: ((i + 0.5) / n) * 100,
            y: top,
            w: 42,
            h: tall,
            k: HUES[i],
            pins: [{ id: 'out', side: 'bottom', way: 'out', most: 1, says: `用户级线程 T${i + 1}：${told(w)}` }],
        })),
        ...f.ksts.map(({ doing, who }, k): Part => ({
            id: `k${k + 1}`,
            name: `K${k + 1}`,
            sub: (reel.at && (doing === 'runs' ? `T${who! + 1}` : NOW[doing])) || '\u00a0',
            x: ((k + 0.5) / l.ksts) * 100,
            y: low,
            w: l.ksts > 3 ? 42 : 72,
            h: 44,
            k: doing === 'runs' ? HUES[who!] : undefined,
            tone: doing === 'reads' && f.idle ? 'bad' : undefined,
            pins: [{ id: 'in', side: 'top', way: 'in', most: n, says: `内核支持线程 K${k + 1}` }],
        })),
    ];
    const wires = plan.flatMap((k, i): Wire[] => (k === undefined ? [] : [{ from: `t${i + 1}.out`, to: `k${k + 1}.in` }]));
    const change = (next: Wire[]) => {
        reel.clear();
        keep(plan.map((_, i) => next.find(w => w.from === `t${i + 1}.out`)?.to[1] ?? '0').join(''));
    };

    const passed = (kind: 'idle' | 'toll') => r.cpus[0].reduce((sum, b) => sum + (b.kind === kind ? Math.max(0, Math.min(b.to, now) - b.from) : 0), 0);
    return (
        <>
            <Wires h={low + 46} label="用户级线程与内核支持线程的连接" parts={parts} wires={wires} onWires={reel.running ? undefined : change}>
                <span className="absolute top-0 left-0 text-[0.8125rem] leading-[1.125rem] text-[var(--text-muted)]">用户级线程</span>
                <span className="absolute bottom-0 left-0 text-[0.8125rem] leading-[1.125rem] text-[var(--text-muted)]">内核支持线程</span>
            </Wires>
            <Chart level={level} r={r} now={now} />
            {l.limit && (
                <p className="text-[0.8125rem] leading-5 tabular-nums">
                    内核切换 {passed('toll')} 次，CPU 空闲 {passed('idle')} ms
                </p>
            )}
            <Foot won={won} says={reel.over ? r.says : undefined} tone={reel.over && !r.won ? 'bad' : undefined} hints={l.hints}>
                <RunRow reel={reel} disabled={!wires.length}>
                    执行
                </RunRow>
            </Foot>
        </>
    );
}

const red = { '--c': 'var(--danger)', '--c-ink': 'var(--danger)' } as CSSProperties;
const looks = (b: Bar): CSSProperties => (b.kind === 'idle' ? red : b.kind === 'toll' ? ({ '--c': 'var(--text-muted)' } as CSSProperties) : ink(HUES[b.who!]));
const called = (b: Bar) => (b.kind === 'idle' ? '空闲' : b.kind === 'toll' ? '切换' : `T${b.who! + 1}`);

/** The bricks again, in the order in which the CPUs took them, and when the disk was read. */
function Chart({ level, r, now }: { level: number; r: Run; now: number }) {
    const { axis, cpus, limit, work } = LEVELS[level];
    const pct = (t: number) => `${(t / axis) * 100}%`;
    const gone = (bars: readonly Bar[]) => bars.filter(b => b.from < now).map(b => ({ ...b, to: Math.min(b.to, now) }));
    const spoken = r.cpus.map((bars, i) => `CPU ${i + 1}：${gone(bars).map(b => `${called(b)} 从 ${b.from} 到 ${b.to}`).join('，')}`).join('；');
    return (
        <div className="lanes" style={{ '--lane-name': '3.5rem' } as CSSProperties} role="img" aria-label={spoken}>
            <div className="lane-rows">
                {r.cpus.map((bars, i) => (
                    <div key={i} className="lane" style={{ alignItems: 'end' }}>
                        <span className="lane-name" style={{ lineHeight: '0.875rem' }}>
                            {cpus > 1 ? `CPU ${i + 1}` : 'CPU'}
                        </span>
                        <div className="lane-track" style={{ height: '2rem' }}>
                            {gone(bars).map(b => (
                                <span key={b.from} className="absolute inset-y-0" style={{ left: pct(b.from), width: pct(b.to - b.from), ...looks(b) }}>
                                    {(b.to - b.from) / axis > (b.kind === 'idle' ? 0.11 : 0.07) && b.kind !== 'toll' && <span className="absolute top-0 left-0 text-xs leading-4 whitespace-nowrap text-[var(--c-ink)]">{called(b)}</span>}
                                    {Array.from({ length: b.to - b.from }, (_, n) => (
                                        <i key={n} className="absolute bottom-0 h-3.5 bg-[var(--c)]" style={{ left: `${(n / (b.to - b.from)) * 100}%`, width: `calc(${100 / (b.to - b.from)}% - 1.5px)` }} />
                                    ))}
                                </span>
                            ))}
                            {i === 0 && limit && <span className="lane-mark" data-tone="on" style={{ left: pct(limit), top: 0 }} />}
                        </div>
                    </div>
                ))}
                {work.map(
                    (w, i) =>
                        w[1] && (
                            <div key={i} className="lane" style={ink(HUES[i])}>
                                <span className="lane-name" data-k="">
                                    T{i + 1} 读取
                                </span>
                                <div className="lane-track" style={{ height: '1.25rem' }}>
                                    {gone(r.reads[i]).map(b => (
                                        <i key={b.from} className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-[var(--c)]" style={{ left: pct(b.from), width: pct(b.to - b.from) }} />
                                    ))}
                                </div>
                            </div>
                        ),
                )}
                <div className="lane-now" aria-hidden="true">
                    <i style={{ left: pct(now) }} />
                </div>
            </div>
            <div className="lane-times" aria-hidden="true">
                <div className="lane">
                    <span className="lane-name">ms</span>
                    <div className="lane-track">
                        {Array.from({ length: Math.floor(axis / EVERY[level]) + 1 }, (_, i) => (
                            <span key={i} style={{ left: pct(i * EVERY[level]) }}>
                                {i * EVERY[level]}
                            </span>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function ThreadModels() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
