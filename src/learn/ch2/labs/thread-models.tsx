import { useMemo, useState, type CSSProperties } from 'react';
import { Graph, Label, Lanes, Note, Segmented, ink, reducedMotion, useGoal, useTicker, type GraphEdge, type GraphNode, type Turn } from '../../kit';
import { FIRST, LONG, SHORT, THREADS, begin, byTurns, choose, idle, least, loadOf, now, reading, running, stopped, together, wentOn, type Load, type Verdict, type World } from './thread-models.sim';

/* Threads above, kernel threads below, one CPU. First the reader is what gives
   out the CPU, a ms at a time, and a wrong choice costs that ms. Then the
   threads go by turns, and the reader says how few kernel threads will do. */

const HUE = [2, 4, 6, 10];
const WANT = 3;
const MODELS = [
    { id: 'one', label: '多对一', ksts: 1 },
    { id: 'each', label: '一对一', ksts: 4 },
    { id: 'many', label: '多对多', ksts: 2 },
];
const T = (i: number) => `T${i + 1}`;
const KST = (i: number) => `KST${i + 1}`;
/** Where the middle of one of `n` things in a row is, in %. */
const across = (i: number, n: number) => ((i + 0.5) / n) * 100;
const KEY = 'h-10 rounded-[12px] border border-[var(--border-strong)] text-sm font-semibold transition-colors duration-150 disabled:opacity-50';

/** What came of a choice, and why. */
function told(was: World, is: World, verdict: Verdict, who = 0): string {
    const held = reading(was);
    const names = held.map(r => T(r.who)).join('、');
    const only = was.ksts === 1;
    const back = held.filter(r => r.to <= now(is)).map(r => T(r.who)).join('、');
    const after = back && `${back} 此时读取完毕，重新就绪。`;
    switch (verdict) {
        case 'runs': {
            const read = reading(is).find(r => r.who === who && r.from === now(is));
            if (read) return `${T(who)} 计算 1 ms 之后请求读取磁盘，它所占用的内核线程 ${KST(read.kst)} 随之阻塞。${after}`;
            return held.length ? `在 ${names} 读取磁盘期间，${T(who)} 依靠 ${KST(is.slots[now(is) - 1].kst!)} 执行了 1 ms。${after}` : `${T(who)} 执行了 1 ms，此时没有线程读取磁盘。`;
        }
        case 'idles':
            return `${only ? '唯一的内核线程已经阻塞' : '两个内核线程都已经阻塞'}，因此进程中的线程都不能执行，CPU 空闲了 ${now(is) - now(was)} ms。${after}`;
        case 'reading':
            return `${T(who)} 正在等待磁盘传送数据，它在读取完成之前不能执行。CPU 因此损失了 1 ms。`;
        case 'stuck':
            return `${T(who)} 虽然就绪，但${only ? '唯一的内核线程' : '两个内核线程都'}已经随 ${names} 阻塞，因此 ${T(who)} 不能执行。CPU 损失了 1 ms。`;
        case 'wasted':
            return `${[...was.queue].sort().map(T).join('、')} 已经就绪，并且有内核线程没有阻塞。系统没有调度就绪的线程，CPU 因此损失了 1 ms。`;
    }
}

/** What came of a number of kernel threads. */
function judged(ksts: number, load: Load, lost: number): string {
    if (lost) return `${ksts === 1 ? '唯一的内核线程' : `${ksts} 个内核线程曾经同时`}因读取磁盘而阻塞，就绪的线程此时也不能执行，CPU 因此空闲了 ${lost} ms。`;
    const most = together(load);
    return ksts === most + 1 ? `CPU 始终忙碌。同时读取磁盘的线程最多有 ${most} 个，因此 ${ksts} 个内核线程中总有一个能够继续执行。` : `CPU 始终忙碌，但是同时读取磁盘的线程最多只有 ${most} 个，因此内核线程的数目仍可减少。`;
}

/** The same thing going on is one bar, however many ms it takes. */
function bars(w: World, loud: boolean): Turn[] {
    const all: Turn[] = [];
    w.slots.forEach((s, at) => {
        const who = s.who === undefined ? '空闲' : T(s.who);
        const tone = s.who === undefined ? (loud || s.amiss ? 'bad' : 'quiet') : undefined;
        const last = all[all.length - 1];
        if (last && last.who === who && last.tone === tone) last.to = at + 1;
        else all.push({ from: at, to: at + 1, who, tone, k: s.who === undefined ? undefined : HUE[s.who] });
    });
    // A short one has room for one character only.
    for (const b of all) if (b.k === undefined && b.to - b.from < (loud ? 3 : 2)) b.who = '闲';
    return all;
}

export default function ThreadModels() {
    const [page, setPage] = useState<'choose' | 'count'>('choose');
    const [model, setModel] = useState('one');
    const [world, setWorld] = useState(() => begin(1));
    const [said, setSaid] = useState<{ text: string; tone?: 'good' | 'bad' } | null>(null);

    const [seed] = useState(() => 1 + Math.floor(Math.random() * 1e6));
    const [round, setRound] = useState(0);
    const [ksts, setKsts] = useState<number | null>(null);
    /** Ms gone by; none before it's run. */
    const [at, setAt] = useState<number | null>(null);
    const [tried, setTried] = useState(false);
    const [row, setRow] = useState(0);

    const choosing = page === 'choose';
    const load = useMemo(() => (choosing ? FIRST : loadOf(round, seed)), [choosing, round, seed]);
    const run = useMemo(() => byTurns(ksts ?? 1, load), [ksts, load]);
    const w = choosing ? world : run[at ?? 0];
    const over = at === LONG;
    const lost = idle(run[LONG]);
    const right = ksts === least(load);

    const finish = () => {
        setAt(LONG);
        if (!tried) setRow(right ? row + 1 : 0);
        setTried(true);
    };
    useTicker(!choosing && at !== null && !over, 110, () => (at! + 1 < LONG ? setAt(at! + 1) : finish()));
    useGoal(0, stopped(world));
    useGoal(1, wentOn(world));
    useGoal(2, row >= WANT);

    const start = (id: string) => {
        setModel(id);
        setWorld(begin(MODELS.find(m => m.id === id)!.ksts));
        setSaid(null);
    };
    const give = (who?: number) => {
        const { next, verdict } = choose(world, who);
        setWorld(next);
        setSaid({ text: told(world, next, verdict, who), tone: verdict === 'runs' ? undefined : verdict === 'idles' ? 'good' : 'bad' });
    };
    const next = () => {
        setRound(round + 1);
        setKsts(null);
        setAt(null);
        setTried(false);
    };

    /* The figure follows the choices one by one; while the turns go by it only shows who may lean on what. */
    const count = choosing ? world.ksts : ksts;
    const held = choosing ? reading(world) : [];
    const on = choosing ? running(world) : undefined;
    const holder = (k: number) => held.find(r => r.kst === k)?.who ?? (on?.kst === k ? on.who : undefined);
    /** Another number of them is another figure: none slides across the rest. */
    const spot = (k: number) => `${count}.${KST(k)}`;
    const nodes: GraphNode[] = [
        ...THREADS.map((i): GraphNode => ({ id: T(i), x: across(i, 4), y: 54, w: 62, h: 44, k: HUE[i], name: T(i), sub: choosing ? (held.some(r => r.who === i) ? '阻塞' : on?.who === i ? '执行' : '就绪') : undefined })),
        ...THREADS.slice(0, count ?? 0).map((i): GraphNode => {
            const who = holder(i);
            return { id: spot(i), x: across(i, count!), y: 126, w: 62, h: 44, k: who === undefined ? undefined : HUE[who], name: KST(i), sub: choosing ? (held.some(r => r.kst === i) ? '阻塞' : who === undefined ? '空闲' : '执行') : undefined };
        }),
        { id: 'CPU', x: 50, y: 212, w: 108, h: 30, k: on && HUE[on.who!], name: !choosing ? 'CPU' : on ? `CPU 执行 ${T(on.who!)}` : 'CPU 空闲' },
    ];
    const edges: GraphEdge[] = THREADS.flatMap(i =>
        THREADS.slice(0, count ?? 0)
            .filter(k => count !== 4 || k === i)
            .map(k => ({ from: T(i), to: spot(k), plain: true, k: holder(k) === i ? HUE[i] : undefined, tone: holder(k) === i ? undefined : ('quiet' as const) })),
    );
    if (on) edges.push({ from: spot(on.kst!), to: 'CPU', plain: true, k: HUE[on.who!] });
    const end = choosing ? SHORT : LONG;
    const asks = choosing ? 'CPU 下一毫秒执行的线程' : '使 CPU 始终忙碌的内核线程（KST）的最少数目';
    const closed = choosing && now(world) >= SHORT;

    return (
        <>
            <Segmented
                aria-label="练习方式"
                options={[
                    { id: 'choose', label: '逐次调度' },
                    { id: 'count', label: '确定数目' },
                ]}
                value={page}
                onChange={setPage}
            />
            <div className="grid h-11 items-center">
                {choosing ? (
                    <div className="flex items-center gap-1.5">
                        <div className="min-w-0 flex-1">
                            <Segmented aria-label="线程模型" options={MODELS} value={model} onChange={start} />
                        </div>
                        <button type="button" className="btn-secondary btn-sm" disabled={!now(world)} onClick={() => start(model)}>
                            重来
                        </button>
                    </div>
                ) : (
                    <div className="text-sm leading-[1.375rem]">
                        <p>四个线程轮流执行，每次执行 1 ms</p>
                        <p className="text-[var(--text-muted)] tabular-nums">
                            首次判断连续正确 {Math.min(row, WANT)} / {WANT} 组
                        </p>
                    </div>
                )}
            </div>
            <div className="grid gap-1.5">
                <div className="grid h-9 grid-cols-4 items-end text-center text-xs leading-[1.125rem] text-[var(--text-muted)] tabular-nums">
                    {load.map((job, i) => (
                        <p key={i}>
                            {job ? (
                                <>
                                    计算 {job.run} ms
                                    <br />
                                    读取 {job.read} ms
                                </>
                            ) : (
                                '只计算'
                            )}
                        </p>
                    ))}
                </div>
                <Graph
                    h={228}
                    label={`四个用户线程，${count ?? 0} 个内核线程，一个 CPU`}
                    bands={[
                        { name: '用户态', from: 0, to: 84 },
                        { name: '', from: 96, to: 180 },
                    ]}
                    nodes={nodes}
                    edges={edges}
                >
                    {/* At the foot of its band: at the top, the line down to KST1 would run through it. */}
                    <span className="absolute left-2.5 text-xs leading-[1.125rem] text-[var(--text-muted)]" style={{ top: 157 }}>
                        内核态
                    </span>
                </Graph>
            </div>
            <div className="grid gap-1.5">
                <Label>{asks}</Label>
                <div className="grid grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.5fr)] gap-1.5" role="group" aria-label={asks}>
                    {THREADS.map(i =>
                        choosing ? (
                            <button key={T(i)} type="button" className={KEY} style={{ ...ink(HUE[i]), color: 'var(--c-ink)', borderColor: 'color-mix(in oklch, var(--c) 60%, transparent)' } as CSSProperties} disabled={closed} onClick={() => give(i)}>
                                {T(i)}
                            </button>
                        ) : (
                            <button
                                key={i}
                                type="button"
                                className={`${KEY} tabular-nums aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent-subtle)] aria-pressed:text-[var(--accent-ink)] aria-pressed:disabled:opacity-100`}
                                aria-label={`${i + 1} 个内核线程`}
                                aria-pressed={ksts === i + 1}
                                disabled={(at !== null && !over) || (over && right)}
                                onClick={() => {
                                    setKsts(i + 1);
                                    setAt(null);
                                }}
                            >
                                {i + 1} 个
                            </button>
                        ),
                    )}
                    {choosing ? (
                        <button type="button" className={KEY} disabled={closed} onClick={() => give()}>
                            空闲
                        </button>
                    ) : (
                        <button type="button" className="btn-primary h-10 px-0 text-sm" disabled={ksts === null || (at !== null && !(over && right))} onClick={() => (over ? next() : reducedMotion() ? finish() : setAt(0))}>
                            {over && right ? '下一组' : '运行'}
                        </button>
                    )}
                </div>
            </div>
            <Note lines={3} tone={choosing ? said?.tone : over ? (right ? 'good' : 'bad') : undefined}>
                {(choosing ? said?.text : over ? judged(ksts!, load, lost) : undefined)?.replace(/ ms/g, '\u00a0ms')}
            </Note>
            <Lanes
                nameWidth="2.75rem"
                end={end}
                now={now(w)}
                unit="ms"
                ticks={Array.from({ length: 7 }, (_, i) => (i * end) / 6)}
                lanes={[
                    ...THREADS.map(i => ({
                        name: T(i),
                        k: HUE[i],
                        bars: [...w.slots.flatMap((s, t): Turn[] => (s.who === i ? [{ from: t, to: t + 1, k: HUE[i] }] : [])), ...w.reads.filter(r => r.who === i && r.from < now(w)).map((r): Turn => ({ from: r.from, to: r.to, k: HUE[i], wait: true }))],
                    })),
                    { name: 'CPU', bars: bars(w, !choosing) },
                ]}
            />
        </>
    );
}
