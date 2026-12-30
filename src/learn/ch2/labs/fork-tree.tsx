import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Code, Graph, Note, NumberField, Segmented, Stats, read, reducedMotion, useGoal, useTicker, type GraphNode } from '../../kit';
import { FIXES, LEAST, MOST, births, counted, fixText, fixed, isStar, printed, run, siteKey, sites, tree, written, type Fix, type Proc, type Stmt } from './fork-tree.sim';

/* A few lines of C, and what they come to: how many processes, which line in
   the loop would leave one parent with three children, what each prints. The
   answer is given first; then the program runs, and every child comes out of
   the one that made it. */

const WANT = 3;
const H = 222;
/** A fork, and the children that came of it. The first process wears none. */
const HUES = [2, 10, 5];
const LETTERS = 'ABC';
const PARENT = 'P1';
const CHILD = 'P2';
/** The parent of either, where there's one child. */
const ONLY = [0, 0];
const random = () => 1 + Math.floor(Math.random() * 1e6);

/** The same on every page, so nothing under it moves: on a phone, and with room. */
const PAGE = 'grid min-h-[546px] content-start gap-3.5 @min-[30rem]:min-h-[356px] @min-[30rem]:grid-cols-2';
const WIDE = '@min-[30rem]:col-span-2';

/** Whether the page is the one on show. */
const Shown = createContext(true);

/** The program, in a box as tall as the page's longest. `who` is room for the names beside its lines.
    It starts afresh when shown: names measured while hidden would fly in from the corner. */
const Listing = ({ h, wide = H, who = '3.75rem', children }: { h: number; wide?: number; who?: string; children: ReactNode }) => (
    <div key={String(useContext(Shown))} className="min-w-0 [&_.code]:h-(--h) [&_.code-who]:min-w-(--who) @min-[30rem]:[&_.code]:h-(--wide)" style={{ '--h': `${h}px`, '--wide': `${wide}px`, '--who': who } as CSSProperties}>
        {children}
    </div>
);

/** Words of a height that code among them can't push out by a pixel. */
const Told = ({ tone, children }: { tone?: 'good' | 'bad'; children?: string }) => (
    <div className="h-[66px]">
        <Note lines={3} tone={tone}>
            {children}
        </Note>
    </div>
);

/** A family tree in which a new child sets out from where its parent stands. */
function Family({ h = H, label, nodes, parents, named }: { h?: number; label: string; nodes: GraphNode[]; /** Where in `nodes` each one's parent is. */ parents: number[]; /** Write what made each on its line. */ named?: boolean }) {
    const box = useRef<HTMLDivElement>(null);
    const had = useRef(nodes.length);
    useLayoutEffect(() => {
        const from = had.current;
        had.current = nodes.length;
        const drawn = box.current?.querySelectorAll<HTMLElement>('.graph-node');
        const wide = box.current?.clientWidth;
        if (!drawn || !wide || reducedMotion()) return;
        for (let i = from; i < nodes.length; i++) {
            const [me, up] = [nodes[i], nodes[parents[i]]];
            drawn[i]?.animate([{ transform: `translate(-50%, -50%) translate(${((up.x - me.x) / 100) * wide}px, ${up.y - me.y}px)` }, { transform: 'translate(-50%, -50%)' }], { duration: 380, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' });
        }
    }, [nodes, parents]);
    return (
        <div ref={box} className="self-center">
            <Graph h={h} label={label} nodes={nodes} edges={nodes.slice(1).map((n, i) => ({ from: nodes[parents[i + 1]].id, to: n.id, k: n.k, name: named ? 'fork()' : undefined }))} />
        </div>
    );
}

/** Everything a program needs to be drawn as it grows. */
function useGrowth(code: Stmt[], at: number) {
    const whole = useMemo(() => {
        const beats = births(run(code));
        const all = beats[beats.length - 1];
        const { lines, at: line } = written(code);
        const made = sites(all).map(siteKey);
        const spot = tree(all);
        return { beats, all, lines, spot, depth: Math.max(...[...spot.values()].map(s => s.deep)), forks: [...line].filter(([s]) => s.do === 'fork').map(([, n]) => n), made, sites: sites(all) };
    }, [code]);
    const now = whole.beats[Math.min(at, whole.beats.length - 1)];
    const hue = (key: string) => HUES[whole.made.indexOf(key)];
    // A fork in a loop goes by its round, any other by a letter.
    const single = whole.forks.filter(n => whole.sites.some(s => s.line === n && s.i === undefined));
    const called = (p: Proc) => (p.by!.i === undefined ? LETTERS[single.indexOf(p.by!.line)] : `i = ${p.by!.i}`);
    const nodes = now.map((p): GraphNode => {
        const { x, deep } = whole.spot.get(p.id)!;
        return { id: `P${p.id}`, x: at ? x * 100 : 50, y: 21 + deep * Math.min(78, (H - 42) / whole.depth), shape: 'round', w: 40, name: `P${p.id}`, sub: p.by && called(p), k: p.by && hue(siteKey(p.by)) };
    });
    const marks = whole.forks.map(line => {
        const newest = now.filter(p => p.by?.line === line).slice(-1)[0];
        const i = single.includes(line) ? undefined : (newest?.by?.i ?? 0);
        return { line, name: i === undefined ? LETTERS[single.indexOf(line)] : `i = ${i}`, k: hue(siteKey({ line, i })) };
    });
    return { ...whole, now, nodes, marks, parents: now.map(p => p.parent - 1), last: whole.beats.length - 1 };
}

const label = (nodes: GraphNode[], parents: number[]) => nodes.map((n, i) => (i ? `${nodes[parents[i]].id} 创建 ${n.id}` : '进程树')).join('，');

const MARK =
    'rounded-[12px] border border-[var(--border-strong)] text-sm font-semibold tabular-nums transition-colors duration-150 aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent-subtle)] aria-pressed:text-[var(--accent-ink)] data-[mark=right]:border-[var(--status-positive)] data-[mark=right]:bg-[color-mix(in_oklab,var(--status-positive)_12%,var(--bg))] data-[mark=right]:text-[var(--status-positive)] data-[mark=wrong]:border-[var(--danger)] data-[mark=wrong]:bg-[color-mix(in_oklab,var(--danger)_10%,var(--bg))] data-[mark=wrong]:text-[var(--danger)]';

/** Why it comes to so many, and first what a wrong answer left out. */
function told(said: number, all: Proc[], rounds: number[]): string {
    const total = all.length;
    const slip = said === total ? '' : said === rounds.length + 1 ? '子进程也执行 `fork()` 之后的语句。' : said === total - 1 ? '该答案没有计入最初的进程。' : said === 2 ** rounds.length ? '条件语句使部分进程不执行 `fork()`。' : '该答案与进程树不符。';
    return `${slip}各次 \`fork()\` 依次由 ${rounds.join('、')} 个进程执行，共产生 ${total - 1} 个子进程；连同最初的进程，总数为 ${total}。`;
}

function Count() {
    const [seed] = useState(random);
    const [n, setN] = useState(0);
    const [row, setRow] = useState(0);
    const [said, setSaid] = useState<number>();
    const [at, setAt] = useState(0);
    const code = useMemo(() => counted(seed, n).code, [seed, n]);
    const g = useGrowth(code, at);
    const over = said !== undefined && at === g.last;
    const total = g.all.length;
    const right = said === total;
    const streak = over ? (right ? row + 1 : 0) : row;
    useTicker(said !== undefined && !over, 640, () => setAt(at + 1));
    useGoal(0, streak >= WANT);

    const answer = (v: number) => {
        setSaid(v);
        setAt(reducedMotion() ? g.last : 0);
    };
    const next = () => {
        setRow(streak);
        setN(n + 1);
        setSaid(undefined);
        setAt(0);
    };
    return (
        <>
            <div className={PAGE}>
                <Listing h={176}>
                    <Code lines={g.lines} at={g.marks} />
                </Listing>
                <Family key={n} label={label(g.nodes, g.parents)} nodes={g.nodes} parents={g.parents} />
                <div className={`grid gap-2 ${WIDE}`}>
                    <p className="text-sm leading-[22px]">程序执行之后，连同 P1 共有几个进程？</p>
                    <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="进程总数">
                        {Array.from({ length: MOST - LEAST + 1 }, (_, i) => i + LEAST).map(v => (
                            <button key={v} type="button" className={`h-10 ${MARK}`} aria-pressed={v === said} data-mark={over ? (v === total ? 'right' : v === said ? 'wrong' : undefined) : undefined} disabled={said !== undefined} onClick={() => answer(v)}>
                                {v}
                            </button>
                        ))}
                    </div>
                </div>
                <div className={WIDE}>
                    <button type="button" className="btn-primary btn-sm" disabled={!over} onClick={next}>
                        下一段程序
                    </button>
                </div>
            </div>
            <Told tone={over ? (right ? 'good' : 'bad') : undefined}>{over ? told(said, g.all, g.sites.map(s => g.all.filter(p => p.by && siteKey(p.by) === siteKey(s)).length)) : undefined}</Told>
            <Stats
                cols={2}
                items={[
                    { name: '连续正确', value: Math.min(streak, WANT), unit: `/ ${WANT} 段` },
                    { name: '进程总数', value: said === undefined ? NaN : g.now.length, unit: '个' },
                ]}
            />
        </>
    );
}

const WHY: Record<Fix | 'none', string> = {
    none: '子进程复制了父进程的循环变量，并从 `fork()` 之后继续执行循环，因此它也创建子进程，进程总数为 8。',
    wait: '`wait(NULL)` 只使父进程等待子进程终止，子进程仍然继续执行循环，因此进程总数仍为 8。',
    parent: '父进程得到的返回值大于 0，它随即退出循环；只有新的子进程继续执行循环，因此四个进程依次相连。',
    failed: '返回值小于 0 表示创建失败。各次创建都已成功，没有进程退出循环，因此进程总数仍为 8。',
    child: '子进程得到返回值 0，随即退出循环，不再创建进程。P1 执行了三次 `fork()`，因此拥有三个子进程。',
};

function Mend() {
    const [fix, setFix] = useState<Fix>();
    const [at, setAt] = useState(Infinity);
    const code = useMemo(() => fixed(fix), [fix]);
    const g = useGrowth(code, at);
    const over = at >= g.last;
    const star = over && isStar(g.now);
    useTicker(!over, 520, () => setAt(at + 1));
    useGoal(1, star);

    const children = g.now.filter(p => p.parent === 1).length;
    return (
        <>
            <div className={PAGE}>
                <Listing h={120}>
                    <Code lines={g.lines} at={g.marks} />
                </Listing>
                <Family key={fix ?? ''} label={label(g.nodes, g.parents)} nodes={g.nodes} parents={g.parents} />
                <div className={`grid gap-2 ${WIDE}`}>
                    <p className="text-sm leading-[22px]">哪条语句使子进程全部由 P1 创建？</p>
                    <div className="grid gap-1.5 @min-[30rem]:grid-cols-2" role="group" aria-label="补入循环的语句">
                        {FIXES.map(f => (
                            <button
                                key={f}
                                type="button"
                                className={`h-8 ${MARK}`}
                                aria-pressed={f === fix}
                                data-mark={f === fix && over ? (star ? 'right' : 'wrong') : undefined}
                                onClick={() => {
                                    setFix(f);
                                    setAt(reducedMotion() ? Infinity : 0);
                                }}
                            >
                                <code className="text-[0.8125rem]! font-medium">{fixText(f)}</code>
                            </button>
                        ))}
                    </div>
                </div>
            </div>
            <Told tone={over && fix ? (star ? 'good' : 'bad') : undefined}>{over ? WHY[fix ?? 'none'] : undefined}</Told>
            <Stats
                cols={2}
                items={[
                    { name: 'P1 的子进程', value: children, unit: '个' },
                    { name: '子进程的后代', value: g.now.length - 1 - children, unit: '个' },
                ]}
            />
        </>
    );
}

function Print() {
    const [seed, setSeed] = useState(random);
    const [typed, setTyped] = useState<[string, string]>(['', '']);
    const [at, setAt] = useState<number>();
    const p = useMemo(() => {
        const made = printed(seed);
        // The first beat only declares x.
        return { ...made, beats: run(made.code, made.x).slice(1), lines: written(made.code, made.x).lines };
    }, [seed]);
    const said = typed.map(read);
    const last = p.beats.length - 1;
    const now = p.beats[at ?? 0];
    const over = at === last;
    const ok = said.map((v, i) => v === p.out[i]);
    const right = ok[0] && ok[1];
    useTicker(at !== undefined && !over, 760, () => setAt(at! + 1));
    useGoal(2, over && right);

    const nodes = now.map((q, i): GraphNode => ({ id: `P${q.id}`, x: 50, y: i ? 144 : 30, w: 116, h: 52, name: i ? `${CHILD}（子进程）` : `${PARENT}（父进程）`, sub: `x = ${q.x}`, k: i ? HUES[0] : undefined }));
    const why = right
        ? '`fork()` 复制了父进程的数据，此后父子进程各有一个 x，双方的修改互不影响。'
        : said[0] === p.out[1] && said[1] === p.out[0]
          ? '两个答案互相颠倒。`fork()` 向子进程返回 0，向父进程返回子进程的标识符，该标识符大于 0。'
          : said[0] === p.leak[0] || said[1] === p.leak[1]
            ? '`fork()` 之后父子进程各有一个 x，一方的修改不影响另一方，双方都从 fork 时的值开始计算。'
            : `子进程复制了 x 的值 ${p.x}，修改之后输出 ${p.out[1]}；父进程修改自己的 x，输出 ${p.out[0]}。`;
    const can = at === undefined && !said.some(Number.isNaN);
    const go = () => setAt(reducedMotion() ? last : 0);
    const field = (i: 0 | 1) => (
        <NumberField name={i ? '子进程输出' : '父进程输出'} value={typed[i]} state={over ? (ok[i] ? 'right' : 'wrong') : undefined} readOnly={at !== undefined} onChange={v => setTyped(i ? [typed[0], v] : [v, typed[1]])} onEnter={() => can && go()} />
    );
    return (
        <>
            <div className={PAGE}>
                <Listing h={198} wide={198} who="4.75rem">
                    <Code lines={p.lines} at={now.map((q, i) => ({ line: q.line, name: `P${q.id}`, k: i ? HUES[0] : undefined }))} />
                </Listing>
                <Family key={seed} h={174} label="父进程与子进程" nodes={nodes} parents={ONLY} named />
                {field(0)}
                {field(1)}
                <div className={WIDE}>
                    <button
                        type="button"
                        className="btn-primary btn-sm"
                        disabled={!over && !can}
                        onClick={() => {
                            if (!over) return go();
                            setSeed(seed + 1);
                            setTyped(['', '']);
                            setAt(undefined);
                        }}
                    >
                        {over ? '下一段程序' : '执行'}
                    </button>
                </div>
            </div>
            <Told tone={over ? (right ? 'good' : 'bad') : undefined}>{over ? why : undefined}</Told>
            <Stats
                cols={2}
                items={[
                    { name: '父进程的输出', value: now[0].out ?? NaN },
                    { name: '子进程的输出', value: now[1]?.out ?? NaN },
                ]}
            />
        </>
    );
}

type Page = 'count' | 'mend' | 'print';
export default function ForkTree() {
    const [page, setPage] = useState<Page>('count');
    return (
        <>
            <Segmented
                aria-label="练习内容"
                options={[
                    { id: 'count', label: '进程数目' },
                    { id: 'mend', label: '修改程序' },
                    { id: 'print', label: '输出内容' },
                ]}
                value={page}
                onChange={setPage}
            />
            {(
                [
                    ['count', <Count key="c" />],
                    ['mend', <Mend key="m" />],
                    ['print', <Print key="p" />],
                ] as const
            ).map(([id, view]) => (
                <div key={id} className="grid grid-cols-[minmax(0,1fr)] gap-3.5" hidden={page !== id}>
                    <Shown.Provider value={page === id}>{view}</Shown.Provider>
                </div>
            ))}
        </>
    );
}
