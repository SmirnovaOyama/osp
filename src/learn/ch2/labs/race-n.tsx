import { useState, type CSSProperties } from 'react';
import { Note, Odometer, Segmented, ink, reducedMotion, useGoal, useTicker } from '../../kit';
import { CODE, WAYS, ends, problem, run, way, type Cut, type Way, type Who } from './race-n.sim';

/* The reader is what decides who runs next: a line pressed is a line run. Then
   the other way about: the order is given, and what comes of it has to be said
   before anything runs. */

type Page = Cut | 'say';
const HUE: Record<Who, number> = { A: 2, B: 10 };
const N = 5;

/** What made it come out so. */
function told(w: Way, n: number): string {
    return {
        before: `A 在 B 打印之前已经把 N 加 1，因此 B 打印出 ${n + 1}，随后把 N 清零。`,
        between: `B 打印出 ${n}，A 随后把 N 改为 ${n + 1}。B 没有再次打印就把 N 清零，加 1 的结果因此丢失。`,
        after: `B 打印出 ${n}，并把 N 清零。A 随后才把 N 加 1，因此 N 的值最终为 1。`,
        around: `A 在清零之前读出 N 的值 ${n}，在清零之后才写回 ${n + 1}，B 的清零操作因此失去作用。`,
    }[w];
}

const wash = (k: number, on: boolean): CSSProperties => ({ ...ink(k), background: on ? 'color-mix(in oklab, var(--c) 16%, var(--bg))' : undefined, borderColor: on ? 'transparent' : 'color-mix(in oklch, var(--c) 60%, transparent)' });

/** One of a few answers. */
function Answer({ name, options, value, right, onPick }: { name: string; options: number[]; value?: number; right?: number; onPick?: (v: number) => void }) {
    return (
        <div className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-center gap-2" role="group" aria-label={name}>
            <span className="text-xs text-[var(--text-muted)]">{name}</span>
            <div className="grid grid-cols-3 gap-1.5">
                {options.map(v => {
                    const mark = right === undefined ? undefined : v === right ? 'right' : v === value ? 'wrong' : undefined;
                    return (
                        <button
                            key={v}
                            type="button"
                            className="h-10 rounded-[12px] border border-[var(--border-strong)] text-sm font-semibold tabular-nums transition-colors duration-150 aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent-subtle)] aria-pressed:text-[var(--accent-ink)] data-[mark=right]:border-[var(--status-positive)] data-[mark=right]:bg-[color-mix(in_oklab,var(--status-positive)_12%,var(--bg))] data-[mark=right]:text-[var(--status-positive)] data-[mark=wrong]:border-[var(--danger)] data-[mark=wrong]:bg-[color-mix(in_oklab,var(--danger)_10%,var(--bg))] data-[mark=wrong]:text-[var(--danger)]"
                            aria-pressed={v === value}
                            data-mark={mark}
                            disabled={!onPick}
                            onClick={() => onPick?.(v)}
                        >
                            {v}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export default function RaceN() {
    const [page, setPage] = useState<Page>('whole');
    const [order, setOrder] = useState<Who[]>([]);
    const [met, setMet] = useState<Record<Cut, Way[]>>({ whole: [], split: [] });
    const [seed, setSeed] = useState(() => 1 + Math.floor(Math.random() * 1e6));
    const [said, setSaid] = useState<{ out?: number; n?: number }>({});
    /** Steps run of the one to be told; none before its answer is given. */
    const [at, setAt] = useState<number | null>(null);
    const [row, setRow] = useState(0);

    const p = problem(seed);
    const telling = page === 'say';
    const cut = telling ? p.cut : page;
    const n = telling ? p.n : N;
    const whole = telling ? p.order : order;
    const ran = telling ? (at ?? 0) : order.length;
    const total = CODE[cut].A.length + CODE[cut].B.length;
    const over = ran === total;
    const states = run(cut, whole, n);
    const m = states[ran];
    const end = states[states.length - 1];
    const right = said.out === end.out && said.n === end.n;

    const finish = () => setRow(right ? row + 1 : 0);
    useTicker(telling && at !== null && !over, 520, () => {
        setAt(ran + 1);
        if (ran + 1 === total) finish();
    });
    useGoal(0, met.whole.length === 3);
    useGoal(1, met.split.includes('around'));
    useGoal(2, row >= 3);

    const press = (w: Who) => {
        const next = [...order, w];
        setOrder(next);
        if (next.length < total) return;
        const found = way(cut, next);
        if (!met[cut].includes(found)) setMet({ ...met, [cut]: [...met[cut], found] });
    };
    const turn = (to: Page) => {
        setPage(to);
        setOrder([]);
        if (at !== null) next();
    };
    const next = () => {
        setSeed(seed + 1);
        setSaid({});
        setAt(null);
    };

    const column = (w: Who) => {
        const k = HUE[w];
        const lines = CODE[cut][w];
        const steps = whole.flatMap((x, i) => (x === w ? [i] : []));
        const gone = whole.slice(0, ran).filter(x => x === w).length;
        return (
            <div className="grid content-start gap-1.5" style={ink(k)}>
                <span className="text-sm font-semibold text-[var(--c-ink)]">{w}</span>
                {lines.map(([text], i) => {
                    const done = i < gone;
                    const live = !telling && i === gone;
                    const number = telling || done ? steps[i] + 1 : undefined;
                    return (
                        <button key={text} type="button" className="flex h-10 items-center justify-between gap-1 rounded-[12px] border px-2.5 transition-colors duration-150 active:not-disabled:scale-[0.98]" style={live || done ? wash(k, done) : { borderColor: 'transparent' }} disabled={!live} onClick={() => press(w)}>
                            <code className={`text-[0.8125rem]! whitespace-nowrap ${live || done ? 'text-[var(--c-ink)]' : ''}`}>{text}</code>
                            {number !== undefined && <span className="text-xs font-semibold text-[var(--c-ink)] tabular-nums">{number}</span>}
                        </button>
                    );
                })}
            </div>
        );
    };
    const small = (name: string, value: number | undefined, k: number) => (
        <p className="flex h-6 items-baseline gap-2 px-2.5" style={ink(k)}>
            <span className="text-xs text-[var(--text-muted)]">{name}</span>
            <span className="text-sm font-semibold text-[var(--c-ink)] tabular-nums">{value ?? '–'}</span>
        </p>
    );
    const found = page === 'say' ? [] : met[page];
    return (
        <>
            <Segmented
                aria-label="执行方式"
                options={[
                    { id: 'whole', label: '逐句执行' },
                    { id: 'split', label: '指令交错' },
                    { id: 'say', label: '预测结果' },
                ]}
                value={page}
                onChange={turn}
            />
            <div>
                <div className="grid h-[164px] grid-cols-[minmax(0,1fr)_4rem_minmax(0,1fr)] gap-2">
                    {column('A')}
                    <div className="grid content-start justify-items-center" style={ink(m.by && HUE[m.by])}>
                        <span className="font-mono text-sm">N</span>
                        <span className="mt-4 font-display text-[2.75rem] leading-none font-light tabular-nums" style={{ color: m.by ? 'var(--c-ink)' : undefined }}>
                            <Odometer value={m.n} decimals={0} places={1} />
                        </span>
                    </div>
                    {column('B')}
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_4rem_minmax(0,1fr)] gap-2">
                    {cut === 'split' ? small('R', m.r, HUE.A) : <span />}
                    <span />
                    {small('打印', m.out, HUE.B)}
                </div>
            </div>
            <Note lines={3} tone={telling && over ? (right ? 'good' : 'bad') : undefined}>
                {over && `${telling && right && row > 1 ? `读者已连续 ${row} 次预测正确。` : ''}${told(way(cut, whole), n)}`}
            </Note>
            {telling ? (
                <div className="grid gap-1.5">
                    <Answer name="打印" options={[n, n + 1]} value={said.out} right={over ? end.out : undefined} onPick={at === null ? out => setSaid({ ...said, out }) : undefined} />
                    <Answer name="N 的值" options={[0, 1, n + 1]} value={said.n} right={over ? end.n : undefined} onPick={at === null ? left => setSaid({ ...said, n: left }) : undefined} />
                </div>
            ) : (
                <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="已经出现的结果">
                    {WAYS.filter(w => page === 'split' || w !== 'around').map((w, i) => {
                        const [out, left] = found[i] ? ends(found[i], N) : [];
                        return (
                            <p key={w} className="grid h-10 place-content-center rounded-[12px] bg-[var(--surface-muted)] text-sm tabular-nums">
                                {out ? `打印 ${out}，N 为 ${left}` : '–'}
                            </p>
                        );
                    })}
                </div>
            )}
            <div>
                {telling ? (
                    <button
                        type="button"
                        className="btn-primary btn-sm"
                        disabled={over ? false : at !== null || said.out === undefined || said.n === undefined}
                        onClick={() => {
                            if (over) return next();
                            setAt(reducedMotion() ? total : 0);
                            if (reducedMotion()) finish();
                        }}
                    >
                        {over ? '下一题' : '执行'}
                    </button>
                ) : (
                    <button type="button" className="btn-secondary btn-sm" disabled={!order.length} onClick={() => setOrder([])}>
                        重新执行
                    </button>
                )}
            </div>
        </>
    );
}
