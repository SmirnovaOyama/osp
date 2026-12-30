import { useState } from 'react';
import { Curve, Label, Note, Slider, Table, ink, reducedMotion, useGoal, useTicker } from '../../kit';
import { KINDS, NAME, SPAN, goals, lengthAt, need, right, serve, told, type Kind, type Results } from './web-server.sim';

/* The reader sets how often requests come and picks a server, says whether its
   queue will grow, and only then sees it run. Servers run at one interval stay
   on the chart together; another interval clears it. */

const HUE: Record<Kind, number> = { single: 2, process: 5, thread: 10 };
const EXTRA = 6;
const STEP = 5;

export default function WebServer() {
    const [every, setEvery] = useState(14);
    const [kind, setKind] = useState<Kind>('single');
    const [results, setResults] = useState<Results>({});
    /** What was said of the run going on, and how far it has come. */
    const [live, setLive] = useState<{ said: boolean; now: number } | null>(null);

    const result = live ? undefined : results[kind];
    const run = serve(kind, every);
    const met = goals(every, results);
    useGoal(0, met[0]);
    useGoal(1, met[1]);
    useGoal(2, met[2]);

    const end = (said: boolean) => {
        setLive(null);
        setResults({ ...results, [kind]: { said } });
    };
    useTicker(!!live, 45, () => {
        if (!live) return;
        if (live.now + STEP >= SPAN) end(live.said);
        else setLive({ ...live, now: live.now + STEP });
    });
    const say = (said: boolean) => {
        if (reducedMotion()) end(said);
        else setLive({ said, now: 0 });
    };
    const pick = (k: Kind) => {
        setLive(null);
        setKind(k);
    };

    const till = live ? live.now : SPAN;
    const shown = KINDS.filter(k => (k === kind ? live || result : results[k]));
    // The same for all three, so that they can be compared.
    const top = Math.max(6, ...KINDS.map(k => serve(k, every).most));
    const good = right(kind, every, results);
    const parts = [
        { name: '处理请求', value: run.work, k: HUE[kind] },
        { name: '创建与切换', value: run.extra, k: EXTRA },
        { name: '空闲', value: run.idle },
    ];
    return (
        <>
            <Slider
                name="请求到达的间隔"
                value={every}
                min={2}
                max={16}
                unit="ms"
                onChange={v => {
                    setEvery(v);
                    setLive(null);
                    setResults({});
                }}
            />
            <div className="grid gap-1.5">
                <Label>每个请求所需的时间（ms）</Label>
                <Table
                    dense
                    label="服务器的结构"
                    head={['服务器', '创建', '两次切换', '处理', '数据库']}
                    rows={KINDS.map(k => {
                        const n = need(k);
                        return { k: HUE[k], on: k === kind, cells: [NAME[k], n.create, n.swaps, n.work, n.database] };
                    })}
                    onRow={i => pick(KINDS[i])}
                />
            </div>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="判断">
                {[true, false].map(said => (
                    <button
                        key={String(said)}
                        type="button"
                        className="h-10 rounded-[12px] border border-[var(--border-strong)] text-sm font-medium transition-colors duration-150 aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent-subtle)] aria-pressed:text-[var(--accent-ink)] data-[mark=right]:border-[var(--status-positive)] data-[mark=right]:bg-[color-mix(in_oklab,var(--status-positive)_12%,var(--bg))] data-[mark=right]:text-[var(--status-positive)] data-[mark=wrong]:border-[var(--danger)] data-[mark=wrong]:bg-[color-mix(in_oklab,var(--danger)_10%,var(--bg))] data-[mark=wrong]:text-[var(--danger)]"
                        aria-pressed={(live ?? result)?.said === said}
                        data-mark={result?.said === said ? (good ? 'right' : 'wrong') : undefined}
                        disabled={!!live}
                        onClick={() => say(said)}
                    >
                        {said ? '队列持续增长' : '队列不增长'}
                    </button>
                ))}
            </div>
            <Curve
                h={170}
                x={[0, SPAN]}
                y={[0, top]}
                xName={`${SPAN} ms`}
                yName="等待队列的长度"
                lines={shown.map(k => {
                    const to = k === kind ? till : SPAN;
                    const { queue } = k === kind ? run : serve(k, every);
                    const past = queue.filter(([t]) => t <= to);
                    return { name: NAME[k], k: HUE[k], steps: true, points: [...past, [to, past[past.length - 1][1]] as [number, number]] };
                })}
                at={live || result ? till : undefined}
                says={
                    result &&
                    (() => (
                        <span style={{ ...ink(HUE[kind]), color: 'var(--c-ink)' }}>
                            {NAME[kind]} {lengthAt(run, SPAN)} 个请求
                        </span>
                    ))
                }
            />
            <Note lines={3} tone={result ? (good ? 'good' : 'bad') : undefined}>
                {result && told(kind, every, result.said).replace(/ ms/g, '\u00a0ms')}
            </Note>
            <div className="grid gap-1.5">
                <Label>CPU 时间的分配</Label>
                <div className="flex h-2.5 overflow-hidden rounded-[4px] bg-[var(--surface-muted)]" aria-hidden="true">
                    {result && parts.slice(0, 2).map(p => <span key={p.name} style={{ ...ink(p.k), width: `${p.value}%`, background: 'var(--c)' }} />)}
                </div>
                <dl className="grid grid-cols-3 gap-2 text-xs">
                    {parts.map(p => (
                        <div key={p.name} style={{ ...ink(p.k), color: p.k ? 'var(--c-ink)' : 'var(--text-muted)' }}>
                            <dt>{p.name}</dt>
                            <dd className="text-sm font-semibold tabular-nums">{result ? `${p.value}%` : '–'}</dd>
                        </div>
                    ))}
                </dl>
            </div>
        </>
    );
}
