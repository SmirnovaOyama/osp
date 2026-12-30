import { useMemo, useRef, useState, type PointerEvent as Ptr } from 'react';
import { Graph, Note, Row, Segmented, reducedMotion, useGoal, useTicker, type Tone } from '../../kit';
import { PIPELINE, STATEMENTS, path, run, same, stands, works, type Edge, type Run } from './precedence.sim';

/* The reader says who waits for whom, with a stroke from one to the next (or
   through several), and then lets them all go. Whoever wasn't told to wait
   doesn't. */

type Page = 'code' | 'line';
const PLAN = { code: STATEMENTS, line: PIPELINE };
const H = 212;
const SLOP = 8;
/** Across in %, down in px. The four stand in a square, which says nothing of who comes first. */
const AT: Record<string, [x: number, y: number]> = {
    S1: [22, 42],
    S2: [78, 42],
    S3: [22, 170],
    S4: [78, 170],
    ...Object.fromEntries(PIPELINE.tasks.map((t, i) => [t, [16 + (i % 3) * 34, 32 + Math.floor(i / 3) * 74]])),
};
const SIZE = { code: { w: 104, h: 48 }, line: { w: 72, h: 40 } };
const TEXT: Record<string, string> = { S1: 'a = x + 2', S2: 'b = y + 4', S3: 'c = a + b', S4: 'd = c + b' };
const MAKES: Record<string, string> = { S1: 'a', S2: 'b', S3: 'c' };

/** How it came out, in a sentence or two. */
function told(page: Page, r: Run): string {
    // S1 wants a space before it, 输入 1 doesn't.
    const gap = page === 'code' ? ' ' : '';
    if (r.ring) {
        const round = r.ring;
        if (round.length > 4) return `这些箭头从${gap}${round[0]} 出发，经过若干事件又回到${gap}${round[0]}，构成了环路。环路上的事件互相等待，因此永远不能开始。`;
        const waits = round.slice(1).map((t, i) => `${t} ${i && i === round.length - 2 ? '又等待' : '等待'}${gap}${round[i]}`);
        return `${waits.join('，')}。${round.length > 3 ? '三' : '两'}个事件构成环路，因此永远不能开始。`;
    }
    if (r.early) {
        const [a, b] = r.early;
        const began = `${a} 尚未完成，${b} 就已经开始。`;
        if (page === 'code') return `${began}变量 ${MAKES[a]} 还没有得到值，${b} 因此无法算出正确的结果。`;
        const [stage, job] = a.split(' ');
        if (b.endsWith(` ${job}`)) return began + (stage === '输入' ? `作业 ${job} 的数据没有全部到达，CPU 因此无法完成计算。` : `作业 ${job} 的结果没有全部算出，打印机因此无法完成打印。`);
        return `${began}${{ 输入: '输入机依次输入各道作业的数据', 计算: 'CPU 依次计算各道作业', 打印: '打印机依次打印各道作业的结果' }[stage]!}，因此${b} 必须等待${a} 完成。`;
    }
    if (r.idle.length) {
        const [a, b] = r.idle[0];
        const more = r.stop - run(PLAN[page], PLAN[page].need).stop;
        return `${b} 的执行不依赖${gap}${a}，因此不必等待${gap}${a} 完成。${more > 0 ? `多余的等待使执行时间增加了 ${more} 步。` : ''}`;
    }
    if (r.spare.length) {
        const [a, b] = r.spare[0];
        return `箭头${gap}${a}→${b} 是多余的，${path(PLAN[page].need, a, b)!.join('→')} 已经规定了二者的先后次序。`;
    }
    return page === 'code' ? 'S1 和 S2 之间没有前趋关系，因此可以同时执行；S3 和 S4 随后依次执行。四条语句在 3 步内全部完成。' : '九个事件在 5 步内全部完成。在第 3 步，输入 3、计算 2 和打印 1 同时进行。';
}

/** Where a line from the middle of a box toward (x, y) comes out of it. */
function out(from: string, page: Page, wide: number, x: number, y: number) {
    const c = { x: (AT[from][0] / 100) * wide, y: AT[from][1] };
    const { w, h } = SIZE[page];
    const [dx, dy] = [x - c.x, y - c.y];
    const t = Math.min(1, w / 2 / Math.max(1, Math.abs(dx)), h / 2 / Math.max(1, Math.abs(dy)));
    return { x: c.x + dx * t, y: c.y + dy * t };
}

export default function Precedence() {
    const [page, setPage] = useState<Page>('code');
    const [drawn, setDrawn] = useState<Record<Page, Edge[]>>({ code: [], line: [] });
    const [going, setGoing] = useState(false);
    const [now, setNow] = useState(0);
    const [from, setFrom] = useState<string | null>(null);
    const [pen, setPen] = useState<{ path: string[]; x: number; y: number; wide: number } | null>(null);
    const press = useRef<{ id: number; x: number; y: number; path: string[]; moved: boolean } | null>(null);
    const box = useRef<HTMLDivElement>(null);

    const plan = PLAN[page];
    const edges = drawn[page];
    const r = useMemo(() => run(plan, edges), [plan, edges]);
    useTicker(going && now < r.stop, 620, () => setNow(t => t + 1));
    const over = going && now >= r.stop;
    useGoal(0, over && page === 'code' && r.exact);
    useGoal(1, over && page === 'line' && r.exact);
    useGoal(2, over && !!r.ring);

    const change = (next: Edge[]) => {
        setDrawn({ ...drawn, [page]: next });
        setGoing(false);
        setFrom(null);
    };
    /** One arrow drawn a second time is rubbed out; a longer stroke only adds. */
    const stroke = (way: readonly string[]) => {
        const made = way.slice(1).map((to, i): Edge => [way[i], to]);
        const fresh = made.filter((e, i) => !edges.some(x => same(x, e)) && made.findIndex(x => same(x, e)) === i);
        if (made.length) change(made.length === 1 && !fresh.length ? edges.filter(e => !same(e, made[0])) : [...edges, ...fresh]);
    };
    const tap = (t: string) => {
        if (from === null) {
            setGoing(false);
            setFrom(t);
        } else if (from === t) setFrom(null);
        else stroke([from, t]);
    };
    const under = (x: number, y: number) => {
        const el = document.elementFromPoint(x, y)?.closest('.graph-node');
        const i = el && box.current?.contains(el) ? [...box.current.querySelectorAll('.graph-node')].indexOf(el) : -1;
        return i < 0 ? undefined : plan.tasks[i];
    };
    const on = {
        onPointerDown: (e: Ptr<HTMLDivElement>) => {
            const t = under(e.clientX, e.clientY);
            if (t && e.isPrimary && !e.button) press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, path: [t], moved: false };
        },
        onPointerMove: (e: Ptr<HTMLDivElement>) => {
            const p = press.current;
            if (p?.id !== e.pointerId) return;
            if (!p.moved) {
                if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < SLOP) return;
                p.moved = true;
                setFrom(null);
                setGoing(false);
                try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                    /* let go of already */
                }
            }
            const t = under(e.clientX, e.clientY);
            if (t && t !== p.path[p.path.length - 1]) p.path = [...p.path, t];
            const at = e.currentTarget.getBoundingClientRect();
            setPen({ path: p.path, x: e.clientX - at.left, y: e.clientY - at.top, wide: at.width });
        },
        onPointerUp: (e: Ptr<HTMLDivElement>) => {
            const p = press.current;
            if (p?.id !== e.pointerId) return;
            press.current = null;
            setPen(null);
            if (p.moved) stroke(p.path);
        },
        onPointerCancel: () => {
            press.current = null;
            setPen(null);
        },
    };

    const shown = [...edges, ...(pen?.path.slice(1).map((to, i): Edge => [pen.path[i], to]) ?? [])].filter((e, i, all) => all.findIndex(x => same(x, e)) === i);
    const onRing = (e: Edge) => over && !!r.ring?.some((t, i) => i > 0 && same([r.ring![i - 1], t], e));
    const done = (t: string) => going && stands(r, t, now) === 'done';
    const tone = (t: string): Tone | undefined => {
        if (!going) return t === from || t === pen?.path[pen.path.length - 1] ? 'on' : undefined;
        if (over && (r.ring?.includes(t) || r.early?.[1] === t)) return 'bad';
        const how = stands(r, t, now);
        return how === 'done' ? 'good' : how === 'at it' ? 'on' : undefined;
    };
    const line = (t: string) => {
        const how = going ? stands(r, t, now) : 'wait';
        const w = works(t, done);
        return how === 'done' ? w.gives : how === 'at it' ? w.asks : TEXT[t];
    };
    const tip = pen && out(pen.path[pen.path.length - 1], page, pen.wide, pen.x, pen.y);
    return (
        <>
            <Segmented
                aria-label="前趋图的内容"
                options={[
                    { id: 'code', label: '四条语句' },
                    { id: 'line', label: '流水线' },
                ]}
                value={page}
                onChange={id => {
                    setPage(id);
                    setGoing(false);
                    setFrom(null);
                }}
            />
            <div ref={box} className="select-none [&_.graph-node]:touch-none" {...on}>
                <Graph
                    h={H}
                    label={edges.map(e => `${e[0]} 到 ${e[1]}`).join('；') || '图中尚无箭头'}
                    nodes={plan.tasks.map(t => ({ id: t, x: AT[t][0], y: AT[t][1], name: t, sub: page === 'code' ? <code className="text-[1em]!">{line(t)}</code> : undefined, ...SIZE[page], tone: tone(t) }))}
                    edges={shown.map(e => ({ from: e[0], to: e[1], bend: shown.some(x => same(x, [e[1], e[0]])) ? 9 : 0, tone: onRing(e) ? 'bad' : edges.some(x => same(x, e)) ? undefined : 'on' }))}
                    onNode={tap}
                    onEdge={e => change(edges.filter(x => !same(x, [e.from, e.to])))}
                >
                    {pen && tip && (
                        <svg className="graph-edge pointer-events-none absolute inset-0 overflow-visible" data-tone="on" aria-hidden="true">
                            <path d={`M${tip.x} ${tip.y}L${pen.x} ${pen.y}`} />
                        </svg>
                    )}
                </Graph>
            </div>
            <Note lines={3} tone={over ? (r.exact ? 'good' : r.ring || r.early ? 'bad' : undefined) : undefined}>
                {over && told(page, r)}
            </Note>
            <Row>
                <button
                    type="button"
                    className="btn-primary btn-sm"
                    disabled={going && !over}
                    onClick={() => {
                        setFrom(null);
                        setGoing(true);
                        setNow(reducedMotion() ? r.stop : 0);
                    }}
                >
                    执行
                </button>
                <button type="button" className="btn-secondary btn-sm" disabled={!edges.length} onClick={() => change([])}>
                    清空
                </button>
            </Row>
        </>
    );
}
