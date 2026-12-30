import { useState, type CSSProperties } from 'react';
import { Board, Carried, Graph, Note, Rich, Segmented, ink, reducedMotion, useGoal, useTicker, type GraphNode } from '../../kit';
import { ITEMS, LENGTH, NAME, SUM, T1, T2, TOLD, WHO, WHY, act, after, fits, judge, lost, open, order, run, shared, won, written, type Item, type Pair, type Round, type Step } from './thread-share.sim';

/* One does something, and the reader says whether the other will notice: what
   there's one of lies across both, what each has its own of comes in two. On
   the last page a thread reaches into the other's stack, if it's timed right. */

type Page = Pair | 'address';
/** T1 and T2, parent and child. */
const HUES: Record<Pair, readonly [number, number]> = { threads: [2, 10], fork: [6, 4] };
const wash = (k?: number): CSSProperties => ({ ...ink(k), background: k ? 'color-mix(in oklab, var(--c) 14%, var(--bg))' : 'color-mix(in oklab, var(--text) 9%, var(--bg))', color: k ? 'var(--c-ink)' : undefined });

function Judging({ pair, round, onRound }: { pair: Pair; round: Round; onRound: (r: Round) => void }) {
    const list = order(round);
    const n = round.said.length;
    const wrong = lost(pair, round);
    const right = won(pair, round);
    const item = list[wrong || right ? n - 1 : n];
    const past = list.slice(0, n);
    // What's shared fills from the top and the rest from the foot, so the room left says nothing.
    const row = (i: Item) => {
        const own = past.filter(x => shared(pair, x) === shared(pair, i)).indexOf(i);
        return shared(pair, i) ? own + 1 : ITEMS.length - own;
    };
    const cell = (i: Item, v: number, side?: 0 | 1) => (
        <div
            key={`${i}${side ?? ''}`}
            data-flip={`${round.seed}${i}${side ?? ''}`}
            className="flex items-center justify-between gap-1 rounded-[10px] px-2 text-xs whitespace-nowrap"
            style={{ gridRow: row(i), gridColumn: side === undefined ? '1 / 3' : side + 1, ...wash(side === undefined ? undefined : HUES[pair][side]), ...(wrong && i === item ? { boxShadow: 'inset 0 0 0 1.5px var(--danger)' } : null) }}
        >
            <span>{NAME[i]}</span>
            <span className="font-semibold tabular-nums">{written(i, v)}</span>
        </div>
    );
    const frame = 'absolute inset-y-0 rounded-[14px] border border-[var(--border-strong)]';
    return (
        <>
            {/* The next question's buttons, or the one that starts again, come up under the finger: a double click counts once. */}
            <div className="flex h-[124px] flex-col justify-between" onClickCapture={e => e.detail > 1 && e.stopPropagation()}>
                <div aria-live="polite">
                    <p className="text-lg leading-7 font-semibold">{right ? '六项判断全部正确' : NAME[item]}</p>
                    <p className="text-sm leading-[1.375rem]">
                        <Rich text={right ? SUM[pair] : act(pair, item)} />
                    </p>
                </div>
                {wrong || right ? (
                    <div>
                        <button type="button" className={`${wrong ? 'btn-primary' : 'btn-secondary'} btn-sm h-9`} onClick={() => onRound(open(round.seed + 1))}>
                            {wrong ? '重新开始这一轮' : '再判断一轮'}
                        </button>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-2">
                        {[true, false].map(says => (
                            <button key={String(says)} type="button" className="btn-secondary h-9 text-sm" onClick={() => onRound(judge(pair, round, says))}>
                                {says ? '共享一份' : '各有一份'}
                            </button>
                        ))}
                    </div>
                )}
            </div>
            <div className="relative h-[278px]">
                {pair === 'threads' ? (
                    <div className={`${frame} inset-x-0`} />
                ) : (
                    <>
                        <div className={`${frame} left-0 w-[calc(50%-5px)]`} />
                        <div className={`${frame} right-0 w-[calc(50%-5px)]`} />
                    </>
                )}
                <div className="absolute inset-x-0 top-0 grid h-8 grid-cols-2 place-items-center text-sm font-semibold">
                    {WHO[pair].map((who, i) => (
                        <span key={who} className="text-[var(--c-ink)]" style={ink(HUES[pair][i])}>
                            {who}
                        </span>
                    ))}
                </div>
                {pair === 'threads' && <span className="absolute inset-x-0 top-0 grid h-8 place-items-center text-xs text-[var(--text-muted)]">同一进程</span>}
                <Board className={`absolute inset-x-[7px] top-8 bottom-[7px] grid grid-cols-2 grid-rows-6 gap-y-1.5 ${pair === 'threads' ? 'gap-x-1.5' : 'gap-x-6'}`}>
                    {past.flatMap(i => {
                        const v = after(pair, i);
                        return shared(pair, i) ? [cell(i, v[0])] : [cell(i, v[0], 0), cell(i, v[1], 1)];
                    })}
                </Board>
            </div>
            <div className="h-[4.25rem]">
                <Note lines={3} tone={wrong ? 'bad' : right ? 'good' : undefined}>
                    {n > 0 && `${wrong ? '该判断有误。' : ''}${WHY[pair][list[n - 1]]}`}
                </Note>
            </div>
        </>
    );
}

const [ONE, TWO] = HUES.threads;

function Address({ plan, at, onPlan, onAt }: { plan: readonly Step[]; /** Steps run so far; null while they're being put in order. */ at: number | null; onPlan: (p: Step[]) => void; onAt: (n: number | null) => void }) {
    const { states, end } = run(plan);
    const last = states.length - 1;
    const ran = at ?? 0;
    const over = at === last && plan.length === LENGTH;
    const m = states[ran];
    const step = ran ? plan[ran - 1] : undefined;
    const changed = over && (end === 'seen' || end === 'late');
    useTicker(at !== null && !over, 700, () => onAt(ran + 1));

    const line = (text: string, k: number, does: Step, spot: number, next: boolean) => {
        const live = at === null && next;
        const done = spot >= 0 && spot < ran;
        const failed = over && !changed && spot >= 0 && does !== 'T1';
        return (
            <button
                key={text}
                type="button"
                className="flex h-9 items-center justify-between gap-1 rounded-[12px] border px-2.5 transition-colors duration-150 active:not-disabled:scale-[0.98]"
                style={{ ...(done ? wash(k) : ink(k)), borderColor: failed ? 'var(--danger)' : live || (spot >= 0 && !done) ? 'color-mix(in oklch, var(--c) 60%, transparent)' : 'transparent' }}
                disabled={!live}
                onClick={() => onPlan([...plan, does])}
            >
                <code className={`text-[0.8125rem]! whitespace-nowrap ${live || spot >= 0 ? 'text-[var(--c-ink)]' : ''}`}>{text}</code>
                {spot >= 0 && <span className="text-xs font-semibold text-[var(--c-ink)] tabular-nums">{spot + 1}</span>}
            </button>
        );
    };
    const spots = plan.flatMap((s, i) => (s === 'T1' ? [i] : []));
    const head = (name: string, k: number) => (
        <span className="text-sm font-semibold text-[var(--c-ink)]" style={ink(k)}>
            {name}
        </span>
    );
    const x: GraphNode = { id: 'x', x: 18, y: 92, h: 52, name: 'x', sub: m.x ?? '–', k: ONE, says: `T1 的局部变量 x：${m.x ?? '尚未声明'}` };
    const p: GraphNode = { id: 'p', x: 50, y: 92, h: 52, name: 'p', sub: m.p ? '&x' : 'NULL', tone: over && end === 'null' ? 'bad' : undefined, says: `全局变量 p：${m.p ? 'x 的地址' : '空指针'}` };
    const two: GraphNode = { id: 'two', x: 82, y: 92, h: 52, name: '无 x', ...(over && end === 'compile' ? { tone: 'bad' as const } : { k: TWO }), says: 'T2 的栈中没有 x' };
    const words = (id: string, x: number, y: number, name: string, k?: number): GraphNode => ({ id, x, y, w: 92, h: 20, shape: 'plain', name, k });
    const reached = step === 'address' || changed;
    return (
        <>
            <div className="grid h-[148px] grid-cols-2 gap-3">
                <div className="grid content-start gap-1.5">
                    {head('T1', ONE)}
                    {T1.map((text, i) => line(text, ONE, 'T1', spots[i] ?? -1, i === spots.length))}
                </div>
                <div className="grid content-start gap-1.5">
                    {head('T2', TWO)}
                    {(['name', 'address'] as const).map(s => line(T2[s], TWO, s, plan.indexOf(s), fits(plan, s)))}
                </div>
            </div>
            <div className="flex h-9 gap-2">
                <button type="button" className="btn-primary btn-sm h-9" disabled={plan.length < LENGTH || at !== null} onClick={() => onAt(reducedMotion() ? last : 0)}>
                    执行
                </button>
                <button type="button" className="btn-secondary btn-sm h-9" disabled={!plan.length} onClick={() => onPlan([])}>
                    重新安排
                </button>
            </div>
            <div className="rounded-[14px] border border-[var(--border-strong)]">
                <Graph
                    h={202}
                    label="进程的地址空间"
                    nodes={[words('a', 18, 42, 'T1 的栈', ONE), words('b', 50, 42, '全局变量'), words('c', 82, 42, 'T2 的栈', TWO), x, p, two, words('out', 18, 164, `输出 ${m.out ?? '–'}`, ONE)]}
                    edges={[...(m.p ? [{ from: 'p', to: 'x', tone: reached ? ('on' as const) : undefined }] : []), ...(reached ? [{ from: 'two', to: 'p', tone: 'on' as const }] : []), ...(m.out === undefined ? [] : [{ from: 'x', to: 'out', plain: true }])]}
                >
                    {step === 'address' && (
                        <Carried from={two} to={x} step={ran}>
                            9
                        </Carried>
                    )}
                </Graph>
            </div>
            <div className="h-[4.25rem]">
                <Note lines={3} tone={over ? (changed ? 'good' : 'bad') : undefined}>
                    {over && TOLD[end]}
                </Note>
            </div>
        </>
    );
}

export default function ThreadShare() {
    const [page, setPage] = useState<Page>('threads');
    const [rounds, setRounds] = useState<Record<Pair, Round>>(() => {
        const seed = 1 + Math.floor(Math.random() * 1e6);
        return { threads: open(seed), fork: open(seed + 5000) };
    });
    const [plan, setPlan] = useState<Step[]>([]);
    const [at, setAt] = useState<number | null>(null);
    useGoal(0, won('threads', rounds.threads));
    useGoal(1, won('fork', rounds.fork));
    const { states } = run(plan);
    useGoal(2, at !== null && states[at].x === 9);
    return (
        <>
            <Segmented
                aria-label="双方的关系"
                options={[
                    { id: 'threads', label: '两个线程' },
                    { id: 'fork', label: '父子进程' },
                    { id: 'address', label: '传递地址' },
                ]}
                value={page}
                onChange={setPage}
            />
            {page === 'address' ? (
                <Address
                    plan={plan}
                    at={at}
                    onPlan={p => {
                        setPlan(p);
                        setAt(null);
                    }}
                    onAt={setAt}
                />
            ) : (
                <Judging key={page} pair={page} round={rounds[page]} onRound={r => setRounds({ ...rounds, [page]: r })} />
            )}
        </>
    );
}
