import { useState, type CSSProperties, type ReactNode } from 'react';
import { Note, Segmented, Stats, ink, rand, useGoal, useWidth, type Tone } from '../../kit';
import { ALL, NAME, SAYS, amiss, best, called, differ, first, get, hunt, judge, lost, mended, missing, next, pcb, set, settled, stateBy, stateIn, type At, type Mode, type State, type Verdict } from './pcb-queues.sim';

/* One table of nine PCBs, seen four ways. Three times the reader looks for the
   process to run, and pays for every PCB that's opened; the fourth time the
   queues are theirs to change, one pointer after another, and a PCB that no
   pointer leads to is gone. */

type Page = Mode | 'write';
/** 0 wears no colour: a PCB nobody uses. */
const HUE: Record<State, number> = { ready: 2, block: 10, run: 5, free: 0 };
const WAY: Record<Mode, string> = { table: '线性方式', chain: '链接方式', index: '索引方式' };
const KEPT: Record<Page, string> = {
    table: '系统把全部 PCB 存放在一张表中，只记录这张表的起始地址。数值越大，优先级越高。',
    chain: '系统把状态相同的 PCB 连接成队列，就绪队列按优先级由高到低排列。数值越大，优先级越高。',
    index: '系统为就绪、阻塞等状态各建立一张索引表，表项不按优先级排列。数值越大，优先级越高。',
    write: '「当前」指针指向正在移动的 PCB。就绪队列按优先级由高到低排列，数值越大，优先级越高。',
};
const WANT = 4;
const TOP = 22;
const H = TOP + 340;

interface Box {
    id: string;
    name: string;
    /** Which row's height it stands at; halves are allowed. */
    at: number;
    /** The PCB it leads to; 0 for none; nothing at all for a mere heading. */
    to?: number;
    k?: number;
    tone?: Tone;
    onClick?: () => void;
    on?: boolean;
}
interface Line {
    id: string;
    d: string;
    head: string;
    k?: number;
    tone?: Tone;
}
/** Where a browser can move a path, it's moved; elsewhere it's simply there. */
const moved = (d: string) => ({ d: `path("${d}")`, transition: 'd 320ms var(--ease-standard), stroke 160ms' }) as CSSProperties;
const wash = (on: boolean, k?: number): CSSProperties => ({ '--c': 'var(--text-muted)', '--c-ink': 'var(--text)', ...ink(k), background: on ? 'color-mix(in oklab, var(--c) 14%, var(--bg))' : 'var(--surface-muted)', color: on ? 'var(--c-ink)' : undefined }) as CSSProperties;
const TONE: Partial<Record<Tone, CSSProperties>> = {
    good: { '--c': 'var(--status-positive)', '--c-ink': 'var(--status-positive)' } as CSSProperties,
    bad: { '--c': 'var(--danger)', '--c-ink': 'var(--danger)' } as CSSProperties,
    on: { '--c': 'var(--accent)', '--c-ink': 'var(--accent-ink)' } as CSSProperties,
};
const dress = (on: boolean, k?: number, tone?: Tone): CSSProperties => ({ ...wash(on || !!tone, k), ...(tone && TONE[tone]) });
/** What can be pressed has an edge, and what's chosen a thicker one. */
const EDGE = 'inset 0 0 0 1px color-mix(in oklch, var(--c) 45%, transparent)';
const RING = 'inset 0 0 0 1.5px var(--c-ink, var(--text))';

/** Memory: what the system keeps on the left, the PCBs, and their links swinging round on the right. */
function Memory({ title, boxes, row, links, rows = 9 }: { title: string; boxes: Box[]; row: (i: number, style: CSSProperties) => ReactNode; links?: { to: (i: number) => number; look: (i: number) => { k?: number; tone?: Tone } }; rows?: number }) {
    const [box, w] = useWidth();
    const wide = w >= 480;
    const left = wide ? 116 : 60;
    const from = left + (wide ? 92 : 36);
    const till = w - (links ? (wide ? 104 : 48) : 0);
    const step = (H - TOP) / rows;
    const y = (i: number) => TOP + (i - 0.5) * step;
    const tip = (x: number, at: number, back: 1 | -1) => `M${x + 6 * back} ${at - 4}L${x} ${at}L${x + 6 * back} ${at + 4}`;
    const lines: Line[] = boxes.flatMap(b => {
        if (!b.to) return [];
        const [x0, x1, y0, y1] = [left + 3, from - 4, y(b.at), y(b.to)];
        const mid = (x0 + x1) / 2;
        return [{ id: b.id, d: `M${x0} ${y0}C${mid} ${y0} ${mid} ${y1} ${x1} ${y1}`, head: tip(x1, y1, -1), k: b.k, tone: b.tone }];
    });
    if (links)
        for (const i of ALL) {
            const to = links.to(i);
            if (!to) continue;
            const [x, y0, y1] = [till + 3, y(i) + 6, y(to) - 6];
            const out = x + (14 + ((w - till - 20) * Math.abs(to - i)) / 8) * 1.3;
            lines.push({ id: `l${i}`, d: `M${x} ${y0}C${out} ${y0} ${out} ${y1} ${x + 1} ${y1}`, head: tip(x + 1, y1, 1), ...links.look(i) });
        }
    const cols = links ? 'minmax(0,1fr) 2.75rem' : 'minmax(0,1fr)';
    return (
        <div ref={box} className="relative" style={{ height: H }}>
            {w > 0 && (
                <>
                    <svg width={w} height={H} className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden="true">
                        {lines.map(l => (
                            <g key={l.id} className="graph-edge" data-tone={l.tone} style={l.tone ? undefined : ink(l.k)}>
                                <path d={l.d} style={moved(l.d)} />
                                <path d={l.head} style={moved(l.head)} />
                            </g>
                        ))}
                    </svg>
                    <span className="absolute top-0 left-0 text-xs whitespace-nowrap text-[var(--text-muted)]">{title}</span>
                    <div className="absolute top-0 grid gap-1 text-xs text-[var(--text-muted)]" style={{ left: from, width: till - from, gridTemplateColumns: cols }} aria-hidden="true">
                        <span className="px-1">
                            <Fields no="编号" state="状态" prio="优先级" />
                        </span>
                        {links && <span className="text-center whitespace-nowrap">链接字</span>}
                    </div>
                    {boxes.map(b => {
                        const style: CSSProperties = { left: 0, width: left, top: y(b.at) - 14, height: 28, ...(b.to === undefined ? ink(b.k) : dress(true, b.k, b.tone)), color: 'var(--c-ink)', boxShadow: b.on ? RING : b.onClick && EDGE };
                        const inside = (
                            <>
                                <span>{b.name}</span>
                                {b.to !== undefined && <span className="tabular-nums">{b.to || '空'}</span>}
                            </>
                        );
                        const cls = `absolute flex items-center rounded-[8px] text-xs font-semibold ${b.to === undefined ? '' : b.name ? 'justify-between px-2 @min-[30rem]:px-2.5' : 'justify-center'}`;
                        return b.onClick ? (
                            <button key={b.id} type="button" className={`${cls} transition-shadow duration-150`} style={style} aria-pressed={!!b.on} onClick={b.onClick}>
                                {inside}
                            </button>
                        ) : (
                            <span key={b.id} className={cls} style={style}>
                                {inside}
                            </span>
                        );
                    })}
                    {Array.from({ length: rows }, (_, i) => i + 1).map(i => (
                        <div key={i} className="absolute grid gap-1" style={{ left: from, width: till - from, top: y(i) - step / 2 + 2, height: step - 4, gridTemplateColumns: cols }}>
                            {row(i, { height: step - 4 })}
                        </div>
                    ))}
                </>
            )}
        </div>
    );
}

/** A PCB's own three, in columns under their names. */
const Fields = ({ no, state, prio }: { no: ReactNode; state?: ReactNode; prio?: ReactNode }) => (
    <span className="grid grid-cols-[1.75rem_minmax(0,1fr)_2.5rem] items-center text-center whitespace-nowrap tabular-nums">
        <span>{no}</span>
        <span>{state}</span>
        <span>{prio}</span>
    </span>
);
const CELL = 'rounded-[8px] px-1 text-xs font-semibold transition-[background-color,box-shadow] duration-150';

export default function PcbQueues() {
    const [page, setPage] = useState<Page>('table');
    const [seed, setSeed] = useState(() => 1 + Math.floor(Math.random() * 1e6));
    const [seen, setSeen] = useState<number[]>([]);
    const [at, setAt] = useState<number | null>(null);
    const [verdict, setVerdict] = useState<Verdict | null>(null);
    const [least, setLeast] = useState<Partial<Record<Mode, number>>>({});

    const [event, setEvent] = useState(() => first(rand(seed)));
    const [ptr, setPtr] = useState(event.start.ptr);
    const [held, setHeld] = useState<At | null>(null);
    const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
    const [row, setRow] = useState(0);

    const gone = lost(ptr, event.who);
    const left = differ(ptr, event.goal).length;
    const done = !left;
    useGoal(0, (['table', 'chain', 'index'] as const).every(m => least[m] !== undefined));
    useGoal(1, done && event.kind === 'io');
    useGoal(2, row >= WANT);

    const deal = (to: Page) => {
        setPage(to);
        setSeed(seed + 1);
        setSeen([]);
        setAt(null);
        setVerdict(null);
        setHeld(null);
    };

    const looking = () => {
        const mode = page as Mode;
        const h = hunt(mode, rand(seed));
        const over = verdict !== null && verdict.is !== 'open';
        const open = (i: number) => {
            if (!seen.includes(i)) setSeen([...seen, i]);
            setAt(i);
            setVerdict(null);
        };
        const choose = () => {
            const v = judge(h, seen, at!);
            setVerdict(v);
            if (v.is === 'right') setLeast({ ...least, [mode]: Math.min(least[mode] ?? 9, seen.length) });
        };
        const listed = (s: State, from: number): Box[] => [{ id: s, name: NAME[s], at: from, k: HUE[s] }, ...h.lists[s].map((to, i) => ({ id: `${s}${i}`, name: '', at: from + 1 + i, to, k: HUE[s] }))];
        const boxes: Box[] =
            mode === 'table' ? [{ id: 'base', name: '', at: 1, to: 1 }] : mode === 'chain' ? (['ready', 'block', 'run', 'free'] as const).map((s, i) => ({ id: s, name: NAME[s], at: 1.5 + 2 * i, to: h.lists[s][0], k: HUE[s] })) : [...listed('ready', 1), ...listed('block', 6)];
        const after = (i: number) => {
            const list = h.lists[stateIn(h, i)];
            return list[list.indexOf(i) + 1] ?? 0;
        };
        return {
            title: '执行中的进程即将让出 CPU，哪一个进程应当接替它？',
            note: verdict?.says,
            tone: verdict?.is === 'right' ? ('good' as const) : verdict?.is === 'wrong' ? ('bad' as const) : undefined,
            memory: (
                <Memory
                    title={{ table: '起始地址', chain: '队首指针', index: '索引表' }[mode]}
                    boxes={boxes}
                    links={mode === 'chain' ? { to: after, look: i => ({ k: HUE[stateIn(h, i)] }) } : undefined}
                    row={(i, style) => {
                        const known = seen.includes(i) || over;
                        const state = stateIn(h, i);
                        const tone = !over ? undefined : i === best(h) ? 'good' : i === at ? 'bad' : undefined;
                        const look = { ...style, ...dress(known, known ? HUE[state] : undefined, tone), boxShadow: i === at || tone ? RING : over ? undefined : EDGE };
                        return (
                            <>
                                <button type="button" className={CELL} style={look} disabled={over} aria-pressed={i === at} aria-label={known ? `${pcb(i)}，${NAME[state]}${h.prio[i] ? `，优先级 ${h.prio[i]}` : ''}` : pcb(i)} onClick={() => open(i)}>
                                    <Fields no={i} state={known && NAME[state]} prio={known && (h.prio[i] || '–')} />
                                </button>
                                {mode === 'chain' && (
                                    <span className={`grid place-items-center tabular-nums ${CELL}`} style={{ ...style, ...dress(known, known ? HUE[state] : undefined) }}>
                                        {known && (after(i) || '空')}
                                    </span>
                                )}
                            </>
                        );
                    }}
                />
            ),
            act: (
                <button type="button" className="btn-primary btn-sm" disabled={at === null} onClick={() => (over ? deal(page) : choose())}>
                    {over ? '换一组数据' : at === null ? '调度' : `调度 ${pcb(at)}`}
                </button>
            ),
            stats: [{ name: '本次查看', value: seen.length, unit: '次' }, ...(Object.keys(WAY) as Mode[]).map(m => ({ name: `${WAY[m].slice(0, 2)}最少`, value: least[m] ?? NaN, unit: least[m] ? '次' : undefined, tone: m === mode && verdict?.is === 'right' ? ('good' as const) : undefined }))],
        };
    };

    const writing = () => {
        const over = done || gone.length > 0;
        const world = done ? event.goal : event.start.ptr;
        const { prio } = event.start;
        const point = (to: number) => {
            if (held === null) return;
            const was = get(ptr, held);
            setHeld(null);
            if (was === to) return;
            const now = set(ptr, held, to);
            setPtr(now);
            const fallen = lost(now, event.who);
            const still = differ(now, event.goal).length;
            if (fallen.length) {
                setRow(0);
                setSaid({ text: missing(event, fallen, held, was), bad: true });
            } else if (!still) {
                setRow(row + 1);
                setSaid({ text: settled(event) });
            } else setSaid(to === get(event.goal, held) ? { text: mended(held, to, still) } : { text: amiss(event, held, to), bad: true });
        };
        const go = () => {
            const to = done ? next(event, rand(seed + row * 7919)) : event;
            if (done) setSeed(seed + 1);
            setEvent(to);
            setPtr(to.start.ptr);
            setHeld(null);
            setSaid(null);
        };
        const pick = (p: At) => (over ? undefined : () => setHeld(held === p ? null : p));
        const look = (i: number) => {
            const state = stateBy(world, i)!;
            return { k: HUE[state], tone: gone.includes(i) ? ('bad' as const) : i === event.who && !done ? ('on' as const) : undefined };
        };
        return {
            title: SAYS[event.kind],
            note: said?.text,
            tone: said?.bad ? ('bad' as const) : done ? ('good' as const) : undefined,
            memory: (
                <Memory
                    title="指针"
                    rows={10}
                    boxes={[{ id: 'who', name: '当前', at: 1, to: event.who, tone: done ? undefined : 'on', k: HUE[stateBy(world, event.who)!] }, ...(['ready', 'block', 'run', 'free'] as const).map((s, i): Box => ({ id: s, name: NAME[s], at: 3 + 2 * i, to: ptr.head[s], k: HUE[s], onClick: pick(s), on: held === s }))]}
                    links={{ to: i => ptr.link[i], look }}
                    row={(i, style) => {
                        const target = held !== null;
                        const ring = target ? 'inset 0 0 0 1px var(--accent)' : gone.includes(i) ? RING : undefined;
                        if (i === 10)
                            return (
                                <button type="button" className={CELL} style={{ ...style, background: 'var(--surface-muted)', boxShadow: ring }} disabled={!target} onClick={() => point(0)}>
                                    空
                                </button>
                            );
                        const { k, tone } = look(i);
                        const state = NAME[stateBy(world, i)!];
                        return (
                            <>
                                <button type="button" className={CELL} style={{ ...style, ...dress(true, k, tone), boxShadow: ring }} disabled={!target} aria-label={`${pcb(i)}，${state}${prio[i] ? `，优先级 ${prio[i]}` : ''}`} onClick={() => point(i)}>
                                    <Fields no={i} state={state} prio={prio[i] || '–'} />
                                </button>
                                <button type="button" className={`tabular-nums ${CELL}`} style={{ ...style, ...dress(true, k, tone), boxShadow: held === i ? RING : over ? undefined : EDGE }} disabled={over} aria-pressed={held === i} aria-label={`${called(i)}，${ptr.link[i] ? `指向 ${pcb(ptr.link[i])}` : '为空'}`} onClick={pick(i)}>
                                    {ptr.link[i] || '空'}
                                </button>
                            </>
                        );
                    }}
                />
            ),
            act: (
                <button type="button" className={`${over ? 'btn-primary' : 'btn-secondary'} btn-sm`} disabled={!over && !differ(ptr, event.start.ptr).length} onClick={go}>
                    {done ? '下一个事件' : '恢复指针'}
                </button>
            ),
            stats: [
                { name: '连续完成', value: row, unit: '个事件' },
                { name: '丢失', value: gone.length, unit: '个 PCB', tone: gone.length ? ('bad' as const) : undefined },
            ],
        };
    };

    const now = page === 'write' ? writing() : looking();
    return (
        <>
            <Segmented aria-label="组织方式" className="gap-1.5!" options={[...(Object.keys(WAY) as Mode[]).map(id => ({ id: id as Page, label: WAY[id] })), { id: 'write', label: '修改指针' }]} value={page} onChange={deal} />
            <div className="min-h-[6rem] @min-[30rem]:min-h-[4.25rem]">
                <p className="text-lg leading-7 font-semibold text-balance" aria-live="polite">
                    {now.title}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">{KEPT[page]}</p>
            </div>
            {now.memory}
            <Note lines={3} tone={now.tone}>
                {now.note}
            </Note>
            <div>{now.act}</div>
            <Stats cols={now.stats.length} items={now.stats} />
        </>
    );
}
