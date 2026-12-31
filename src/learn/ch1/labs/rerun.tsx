import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as Ptr } from 'react';
import { Foot, Graph, RunRow, ink, play, useDraft, useLevel, useReel, type GraphEdge, type Tone } from '../../kit';
import { DEVICES, END, LEAST, LEVELS, MOST, NAMES, START, holding, lane, moved, orders, result, same, spell, spelt, timed, times, told, tried, unspell, values, waits, type Arrow, type Order, type Statement } from './rerun.sim';

/* The same two rows of statements throughout. In the first level they stand on
   a time axis and are pushed about on it; after that they stand still, and the
   reader draws from one to another who has to wait for whom. Under them is the
   order they were run in, with what x became. */

/** Neither of them near the red of what went wrong. */
const HUES = [2, 5] as const;
const NAME = 40;
const TILE = 36;
/** The middle of each row: the processes stay where they are from level to level. */
const SPOTS = [52, 142] as const;
const HIGH = 194;
const PACE = 620;
const code = (s: Statement) => `x=x${s.op === '+' ? '+' : '*'}${s.by}`;

/** The two processes and what each waits for, at the left of their rows. */
function Rows({ y }: { y: readonly [number, number] }) {
    return NAMES.map((n, i) => (
        <p key={n} className="pointer-events-none absolute left-0 -translate-y-1/2 text-xs leading-[1.125rem]" style={{ top: y[i], ...ink(HUES[i]) }}>
            <span className="block text-sm font-semibold text-[var(--c-ink)]">{n}</span>
            <span className="text-[var(--text-muted)]">{DEVICES[i]}</span>
        </p>
    ));
}

/** What has been run so far, and x after each of it. */
function Tape({ program, order, at, bad, want }: { program: readonly Statement[]; order: Order; at: number; bad?: number; want: number }) {
    const run = spelt(program, order);
    const x = values(program, order);
    return (
        <div className="grid gap-1 text-xs">
            <p className="flex justify-between text-[var(--text-muted)]">
                <span>执行次序与 x 的值</span>
                <span className="tabular-nums">目标 {want}</span>
            </p>
            <div className="grid grid-cols-8 gap-1 tabular-nums">
                {Array.from({ length: 8 }, (_, i) => {
                    const s = i && i <= at ? run[i - 1] : undefined;
                    const wrong = s && bad === i - 1;
                    return (
                        <span key={i} className="grid h-12 content-center justify-items-center rounded-[8px]" style={{ ...ink(s && HUES[s.who]), background: s ? 'color-mix(in oklab, var(--c) 14%, var(--bg))' : 'var(--surface-muted)', boxShadow: wrong ? 'inset 0 0 0 1.5px var(--danger)' : undefined }}>
                            <span className="h-[1.125rem]" style={{ color: s ? 'var(--c-ink)' : 'var(--text-muted)' }}>
                                {i ? s && `${s.op}${s.by}` : '初值'}
                            </span>
                            <span className="h-5 text-sm font-semibold">{i ? s && x[i - 1] : 0}</span>
                        </span>
                    );
                })}
            </div>
        </div>
    );
}

/** Values of x on a line from the least it can be to the most. */
function Results({ level, name, more, found, now }: { level: number; name: string; more?: string; found: readonly number[]; /** Only this one is of the last run; without it all are. */ now?: number }) {
    const { program, want } = LEVELS[level];
    const all = useMemo(() => orders(program).map(o => result(program, o)), [program]);
    const [least, most] = [Math.min(...all), Math.max(...all)];
    const x = (v: number) => `${2 + ((v - least) / (most - least)) * 96}%`;
    const named = [least, want, most].filter((v, i, a) => a.indexOf(v) === i);
    const hue = (v: number) => (v === want ? 'var(--status-positive)' : now === undefined || now === v ? 'var(--danger)' : 'var(--text-muted)');
    return (
        <div className="text-xs tabular-nums">
            <p className="flex justify-between text-[var(--text-muted)]">
                <span>{name}</span>
                <span>{more}</span>
            </p>
            <div className="relative mt-1 h-11" role="img" aria-label={`${name}：${found.join('、') || '无'}`}>
                <span className="absolute inset-x-0 top-6 h-[1.5px] bg-[var(--border-strong)]" />
                {found.map(v => (
                    <span key={v} className="absolute top-1 h-5 w-[4px] -translate-x-1/2 rounded-[2px]" style={{ left: x(v), background: hue(v) }} />
                ))}
                {named.map(v => (
                    <span key={v} className="absolute top-7 -translate-x-1/2" style={{ left: x(v), ...(v === want ? { fontWeight: 600 } : { color: 'var(--text-muted)' }) }}>
                        {v}
                    </span>
                ))}
            </div>
        </div>
    );
}

/* ── the speeds ── */

/** The tiles are as wide as the shortest wait, so that they never lie on one another. */
const AXIS = END + LEAST / 2;
const across = (t: number) => `calc(${NAME}px + (100% - ${NAME}px) * ${t / AXIS})`;

function Speeds() {
    const l = LEVELS[0];
    const [kept, keep] = useDraft('waits', START);
    const w = useMemo(() => waits(kept), [kept]);
    const run = useMemo(() => timed(w), [w]);
    const at = times(w);
    const [held, setHeld] = useState<number>();
    /** What x came to in each run, the one that's still going last. */
    const [ran, setRan] = useState<number[]>([]);
    const box = useRef<HTMLDivElement>(null);
    const reel = useReel(run.end, 170, t => run.at.includes(t) && play('tick'));
    const now = reel.at;
    const steps = now === undefined ? 0 : run.at.filter(t => t <= now).length;
    const done = (i: number) => spelt(l.program, run.order).slice(0, steps).includes(l.program[i]);
    const past = reel.at === undefined || reel.over ? ran : ran.slice(0, -1);
    const found = [...new Set(past)];
    const start = () => {
        setRan([...past, result(l.program, run.order)]);
        reel.start();
    };
    const wrong = reel.over && run.slip !== undefined && steps > run.slip ? spelt(l.program, run.order)[run.slip] : undefined;

    const move = (i: number, t: number) => {
        const next = moved(w, i, t).join('');
        if (next === kept) return;
        reel.clear();
        // A run that wasn't seen to its end hasn't come to anything.
        setRan(past);
        keep(next);
    };
    const place = (e: Ptr<HTMLElement>) => {
        const r = box.current!.getBoundingClientRect();
        const z = r.width / box.current!.offsetWidth || 1;
        const y = (e.clientY - r.top) / z;
        return { who: y < (SPOTS[0] + SPOTS[1]) / 2 ? 0 : 1, t: (((e.clientX - r.left) / z - NAME) / (r.width / z - NAME)) * AXIS };
    };
    const hands = {
        onPointerDown: (e: Ptr<HTMLElement>) => {
            if (reel.running || e.button || !e.isPrimary) return;
            const on = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')?.dataset.i;
            const { who, t } = place(e);
            if (on === undefined && t < 0) return;
            // Anywhere on the line will do: the nearest one comes.
            const i = on !== undefined ? Number(on) : at.reduce((best, v, j) => ((j < 4 ? 0 : 1) === who && (best < 0 || Math.abs(v - t) < Math.abs(at[best] - t)) ? j : best), -1);
            try {
                e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
                /* let go of already */
            }
            play('lift');
            setHeld(i);
            if (on === undefined) move(i, t);
        },
        onPointerMove: (e: Ptr<HTMLElement>) => held !== undefined && move(held, place(e).t),
        onPointerUp: () => {
            if (held !== undefined) play('place');
            setHeld(undefined);
        },
        onPointerCancel: () => setHeld(undefined),
    };
    const keys = (e: KeyboardEvent, i: number) => {
        const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, End: MOST, Home: -MOST }[e.key];
        if (!by || reel.running) return;
        e.preventDefault();
        play('tick');
        move(i, at[i] + by);
    };
    return (
        <>
            <div ref={box} className="relative touch-none select-none" style={{ height: HIGH }} {...hands}>
                <Rows y={SPOTS} />
                {SPOTS.map((y, who) => (
                    <span key={y} className="absolute right-0 h-[1.5px]" style={{ ...ink(HUES[who]), left: NAME, top: y - 0.75, background: 'var(--c)' }} />
                ))}
                {held !== undefined && (
                    // As far as this wait can be made to go.
                    <span className="absolute h-1 rounded-[2px]" style={{ ...ink(HUES[l.program[held].who]), left: across(at[held] - w[held] + LEAST), width: `calc((100% - ${NAME}px) * ${(MOST - LEAST) / AXIS})`, top: SPOTS[l.program[held].who] - 2, background: 'var(--c)' }} />
                )}
                {now !== undefined && <span className="pointer-events-none absolute w-[1.5px] bg-[var(--text)] transition-[left] duration-150 ease-linear motion-reduce:transition-none" style={{ left: across(now), top: 26, height: 142 }} />}
                {l.program.map((s, i) => {
                    const mine = HUES[s.who];
                    const plain = now !== undefined && !done(i);
                    return (
                        <div
                            key={s.id}
                            data-i={i}
                            role="slider"
                            tabIndex={0}
                            className={`graph-node touch-none px-0! ${held === undefined ? '' : 'transition-none!'} ${reel.running ? '' : 'cursor-grab'}`}
                            data-k={plain ? undefined : ''}
                            data-tone={wrong === s ? 'bad' : undefined}
                            style={{ ...(plain || wrong === s ? null : ink(mine)), left: across(at[i]), top: SPOTS[s.who], width: `calc((100% - ${NAME}px) * ${LEAST / AXIS} - 1px)`, height: TILE, boxShadow: held === i ? 'inset 0 0 0 2px var(--c)' : undefined } as CSSProperties}
                            aria-label={`${NAMES[s.who]}的第 ${(i % 4) + 1} 条语句之前等待${DEVICES[s.who]}的时间`}
                            aria-valuemin={LEAST}
                            aria-valuemax={MOST}
                            aria-valuenow={w[i]}
                            aria-valuetext={`${w[i]} ms`}
                            aria-disabled={reel.running || undefined}
                            onKeyDown={e => keys(e, i)}
                        >
                            {s.op}
                            {s.by}
                        </div>
                    );
                })}
                {[0, 8, 16, 24, 32].map(t => (
                    <span key={t} className="absolute -translate-x-1/2 text-xs whitespace-nowrap text-[var(--text-muted)] tabular-nums" style={{ left: across(t), top: 174 }}>
                        {t}
                    </span>
                ))}
                <span className="absolute left-0 text-xs text-[var(--text-muted)]" style={{ top: 174 }}>
                    ms
                </span>
            </div>
            <Tape program={l.program} order={run.order} at={steps} bad={reel.over ? run.slip : undefined} want={l.want} />
            <Results level={0} name="x 已经得到的值" more={past.length ? `${past.length} 次执行，${found.length} 种结果` : undefined} found={found} now={reel.over ? past.at(-1) : NaN} />
            <Foot won={reel.over && run.won} says={reel.over ? run.says : undefined} tone={reel.over && !run.won ? 'bad' : undefined} hints={l.hints}>
                <RunRow reel={{ ...reel, start }}>执行</RunRow>
            </Foot>
        </>
    );
}

/* ── the arrows ── */

const WIDE = 56;
/** 乙's three stand between 甲's four. */
const column = (who: number, i: number) => 25 + (i + who / 2) * 21.6;

/** One that stays in its row goes round the outside of it. */
function bend(p: readonly Statement[], a: Arrow, all: readonly Arrow[]): number {
    const [f, t] = [a.from, a.to].map(id => p.findIndex(s => s.id === id));
    if (p[f].who !== p[t].who) return all.some(b => b.from === a.to && b.to === a.from) ? 9 : 0;
    const out = 18 + Math.abs(f - t) * 6;
    return (p[f].who ? 1 : -1) * Math.sign(t - f) * out;
}

function Arrows({ level }: { level: number }) {
    const { program: p, want, most, hints } = LEVELS[level];
    // The third level begins with what held in the second, and doesn't hold any more.
    const [before] = useDraft('arrows-1', '');
    const [kept, keep] = useDraft(`arrows-${level}`, level === 2 && tried(1, unspell(before)).won ? before : '');
    const arrows = useMemo(() => unspell(kept), [kept]);
    const run = useMemo(() => tried(level, arrows), [level, arrows]);
    const reel = useReel(run.order.length, PACE, () => play('tick'));

    const at = reel.at ?? 0;
    const past = spelt(p, run.order).slice(0, at);
    const done = [0, 1].map(who => past.filter(s => s.who === who).length) as [number, number];
    const waiting = reel.at === undefined ? [] : ([0, 1] as const).flatMap(who => holding(p, arrows, done, who));
    const stuck = run.stuck && at === run.order.length;
    const wrong = reel.over && run.slip !== undefined ? past[run.slip]?.id : undefined;

    const change = (next: readonly Arrow[]) => {
        reel.clear();
        keep(spell(next));
    };
    /** Drawn a second time it's rubbed out. */
    const draw = (a: Arrow) => {
        const there = arrows.some(b => same(a, b));
        play(there ? 'unplug' : 'plug');
        change(there ? arrows.filter(b => !same(a, b)) : [...arrows, a]);
    };

    const spot = (s: Statement) => ({ x: column(s.who, lane(p, s.who).indexOf(s)), y: SPOTS[s.who] });
    const edges = arrows.map((a): GraphEdge => {
        const held = waiting.some(b => same(a, b));
        return { ...a, bend: bend(p, a, arrows), tone: held ? (stuck ? 'bad' : 'on') : undefined };
    });
    const tone = (s: Statement): Tone | undefined => {
        if (wrong === s.id || (stuck && waiting.some(a => a.to === s.id))) return 'bad';
    };
    return (
        <>
            <div className="relative">
                <p className="absolute top-0 right-0 text-xs tabular-nums" style={{ color: arrows.length > most ? 'var(--danger)' : 'var(--text-muted)' }}>
                    {arrows.length} / {most} 支箭头
                </p>
                <Rows y={SPOTS} />
                <Graph
                    h={HIGH}
                    label={arrows.map(a => told(p, a)).join('；') || '图中尚无箭头'}
                    nodes={p.map(s => ({ id: s.id, ...spot(s), w: WIDE, h: TILE, name: <code className="font-mono text-xs">{code(s)}</code>, k: reel.at === undefined || past.includes(s) ? HUES[s.who] : undefined, tone: tone(s), says: `${NAMES[s.who]}的第 ${lane(p, s.who).indexOf(s) + 1} 条语句 ${code(s)}` }))}
                    edges={edges}
                    onJoin={reel.running ? undefined : (a, b) => draw({ from: a, to: b })}
                    onEdge={reel.running ? undefined : e => draw({ from: e.from, to: e.to })}
                />
            </div>
            <Tape program={p} order={run.order} at={at} bad={reel.over ? run.slip : undefined} want={want} />
            <Results level={level} name="x 可能得到的值" more={reel.over ? (run.left ? `${run.left} 种次序，${run.values.length} 种结果` : '没有可行的次序') : undefined} found={reel.over ? run.values : []} />
            <Foot won={reel.over && run.won} says={reel.over ? run.says : undefined} tone={reel.over && !run.won ? 'bad' : undefined} hints={hints}>
                <RunRow reel={reel}>执行</RunRow>
            </Foot>
        </>
    );
}

export default function Rerun() {
    const [level] = useLevel();
    return level === 0 ? <Speeds /> : <Arrows key={level} level={level} />;
}
