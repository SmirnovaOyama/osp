import { useState } from 'react';
import { Graph, Lanes, Note, reducedMotion, useGoal, useTicker, type GraphNode } from '../../kit';
import { ALL, BEFORE, LEAST, LONGEST, MOST, NEED, WORK, done, free, late, open, over, ready, send, waits, type Shop } from './two-cpus.sim';

/* Nine things and up to four processors. Whoever can go is lit; pressed, it
   goes to a processor that's free. What the reader decides is who first. */

const P = (i: number) => `P${i + 1}`;
/** A number that keeps its unit on the same line. */
const ms = (n: number) => `${n}\u00a0ms`;
/** The first colour is too near the one that says who can go. */
const hue = (cpu: number) => cpu + 2;
/** Left to right, as time goes below it. */
const AT: [x: number, y: number][] = [
    [7, 76],
    [28.5, 24],
    [28.5, 76],
    [28.5, 128],
    [50, 46],
    [50, 100],
    [50, 152],
    [71.5, 70],
    [93, 112],
];
const EDGES = ALL.flatMap(i => BEFORE[i].map(b => ({ from: b, to: i })));

/** Every tick until there's something to decide, or nothing left. */
const settle = (s: Shop): Shop => {
    let t = s;
    while (waits(t)) t = { ...t, now: t.now + 1 };
    return t;
};

function told(s: Shop): string {
    if (s.cpus === 1) return `一台处理机只能依次执行九项任务，总时间等于各项任务的用时之和，即 ${ms(WORK)}。执行次序不影响总时间。`;
    if (s.now === LEAST) return `${LONGEST.map(P).join('、')} 必须依次执行，因此总时间不会短于 ${ms(LEAST)}。${s.cpus > 3 ? '第 4 台处理机始终空闲。' : '系统即使增加处理机，也不能缩短总时间。'}`;
    if (s.now === 14) return `P1 和 P9 只能单独执行，其余时间两台处理机都没有空闲，因此 ${ms(14)} 已是最短的总时间。`;
    const { task, by } = late(s)!;
    const behind: number[] = [];
    for (let i = task; ; ) {
        const next = s.turns.find(t => BEFORE[t.task].includes(i) && t.from === s.turns.find(x => x.task === i)!.to && !behind.includes(t.task));
        if (!next) break;
        behind.push((i = next.task));
    }
    return `总时间为 ${ms(s.now)}。${P(task)} 在前趋全部完成之后又等待了 ${ms(by)}，其后的 ${behind.map(P).join('、')} 也随之推迟。`;
}

export default function TwoCpus() {
    const [shop, setShop] = useState(() => open(1));
    const [best, setBest] = useState<Record<number, number>>({});
    const [asked, setAsked] = useState<number | null>(null);
    const end = over(shop);
    useTicker(waits(shop), 120, () => go({ ...shop, now: shop.now + 1 }));
    useGoal(0, best[1] !== undefined);
    useGoal(1, best[2] === 14);
    useGoal(2, [2, 3, 4].every(n => best[n] !== undefined));

    const go = (next: Shop) => {
        setShop(next);
        if (over(next)) setBest(b => ({ ...b, [next.cpus]: Math.min(b[next.cpus] ?? Infinity, next.now) }));
    };
    const start = (cpus: number) => {
        setShop(open(cpus));
        setAsked(null);
    };
    const can = free(shop).length ? ready(shop) : [];
    const press = (i: number) => {
        if (can.includes(i)) {
            setAsked(null);
            const next = send(shop, i);
            go(reducedMotion() ? settle(next) : next);
        } else if (!shop.turns.some(t => t.task === i)) setAsked(i);
    };
    const onLongest = (i: number) => end && shop.now === LEAST && LONGEST.includes(i);
    const node = (i: number): GraphNode => {
        const turn = shop.turns.find(t => t.task === i);
        return { id: P(i), x: AT[i][0], y: AT[i][1], shape: 'round', w: 44, name: P(i), sub: NEED[i], says: `${P(i)} 需要 ${NEED[i]} ms`, tone: can.includes(i) || onLongest(i) ? 'on' : undefined, k: turn && !onLongest(i) ? hue(turn.cpu) : undefined };
    };
    const waiting = asked === null ? [] : BEFORE[asked].filter(b => !done(shop, b));
    return (
        <>
            <div className="flex gap-1.5">
                <div className="grid flex-1 grid-cols-4 gap-1.5" role="group" aria-label="处理机的数目">
                    {Array.from({ length: MOST }, (_, c) => c + 1).map(n => (
                        <button
                            key={n}
                            type="button"
                            className="grid h-12 place-content-center rounded-[12px] border border-[var(--border-strong)] text-sm leading-tight font-medium transition-colors duration-150 aria-pressed:border-transparent aria-pressed:bg-[var(--accent-subtle)] aria-pressed:text-[var(--accent-ink)]"
                            aria-pressed={shop.cpus === n}
                            onClick={() => start(n)}
                        >
                            {n} 台<span className="text-xs font-normal text-[var(--text-muted)] tabular-nums">{best[n] ? `${best[n]} ms` : '–'}</span>
                        </button>
                    ))}
                </div>
                <button type="button" className="btn-secondary h-12 px-3.5 text-sm" disabled={!shop.turns.length} onClick={() => start(shop.cpus)}>
                    重置
                </button>
            </div>
            <Graph
                h={176}
                label={`九项任务的前趋关系：${EDGES.map(e => `${P(e.from)} 到 ${P(e.to)}`).join('，')}`}
                nodes={ALL.map(node)}
                edges={EDGES.map(e => ({ from: P(e.from), to: P(e.to), tone: onLongest(e.from) && onLongest(e.to) ? 'on' : undefined }))}
                onNode={id => press(Number(id.slice(1)) - 1)}
            />
            <Note lines={3} tone={end && (shop.now === LEAST || (shop.cpus === 2 && shop.now === 14)) ? 'good' : undefined}>
                {end ? told(shop) : waiting.length ? `${P(asked!)} 必须等待 ${waiting.map(P).join(' 和 ')} 完成，才能开始执行。` : undefined}
            </Note>
            <div className="min-h-[10.5rem]">
                <Lanes
                    nameWidth="3.25rem"
                    end={WORK}
                    now={shop.now}
                    unit="ms"
                    lanes={Array.from({ length: shop.cpus }, (_, c) => ({
                        name: `CPU ${c + 1}`,
                        k: hue(c),
                        bars: shop.turns.filter(t => t.cpu === c).map(t => ({ from: t.from, to: t.to, k: hue(c), who: NEED[t.task] > 1 ? P(t.task) : undefined })),
                    }))}
                />
            </div>
        </>
    );
}
