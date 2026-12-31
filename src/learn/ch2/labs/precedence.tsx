import { useMemo, type CSSProperties } from 'react';
import { Foot, Graph, RunRow, ink, play, useDraft, useLevel, useReel, type GraphEdge, type Tone } from '../../kit';
import { LEVELS, choices, judge, path, rename, renamed, same, spell, unspell, variables, type Arrow, type Frame, type Run, type Statement } from './precedence.sim';

/* The program on one side, the arrows on the other. Under them what's in the
   variables, and the steps: those that share a step stand in one column, and
   an order that spoils the result has a column for each statement. */

const HIGH = 204;
const PACE = 520;
/** On a ring, so that no line between two of them runs through a third. */
const SPOTS: Record<number, readonly (readonly [x: number, y: number])[]> = {
    4: [[22, 40], [78, 40], [78, 164], [22, 164]],
    6: [[50, 24], [84, 66], [84, 138], [50, 180], [16, 138], [16, 66]],
};
/** Only the names that can be exchanged have a colour. */
const HUE: Record<string, number> = { t: 2, u: 5, x: 6, y: 10 };

function Program({ level, names, frame, slip, onName }: { level: number; names: string; frame?: Frame; slip?: Run['slip']; onName?: (id: string, n: 0 | 1 | 2) => void }) {
    const p = renamed(level, names);
    const { program } = LEVELS[level];
    const spot = (s: Statement, n: 0 | 1 | 2) => {
        const name = n === 0 ? s.to : n === 1 ? s.l : s.r;
        const given = choices(level, program.find(x => x.id === s.id)!, n);
        // At work, it has the values in place of the names.
        const text = n && typeof name === 'string' && frame?.busy.includes(s.id) ? frame.memory[name] ?? '?' : name;
        const bad = !!n && slip?.id === s.id && slip.name === name;
        if (!given)
            return (
                <span className="min-w-[1ch] text-center" style={bad ? { color: 'var(--danger)', fontWeight: 600 } : undefined}>
                    {text}
                </span>
            );
        const k = HUE[name];
        return (
            <button
                type="button"
                className="grid h-7 w-7 place-items-center rounded-[6px] font-semibold"
                style={{ '--c': 'var(--text-muted)', '--c-ink': 'var(--text)', ...ink(k), color: bad ? 'var(--danger)' : 'var(--c-ink)', background: 'color-mix(in oklab, var(--c) 14%, var(--bg))', boxShadow: `inset 0 0 0 1.5px ${bad ? 'var(--danger)' : 'color-mix(in oklab, var(--c) 55%, var(--bg))'}` } as CSSProperties}
                aria-label={`${s.id} ${n ? '读取' : '写入'}变量 ${name}`}
                disabled={!onName}
                onClick={() => onName?.(s.id, n)}
            >
                {text}
            </button>
        );
    };
    return (
        <ol className="grid text-sm" style={{ height: HIGH, gridTemplateRows: `repeat(${p.length}, 1fr)` }} aria-label="程序">
            {p.map(s => (
                <li key={s.id} className="flex items-center gap-1.5">
                    <span className="w-6 shrink-0 text-xs text-[var(--text-muted)]">{s.id}</span>
                    <span className="flex items-center gap-1.5 font-mono whitespace-nowrap">
                        {spot(s, 0)}
                        <span>=</span>
                        {spot(s, 1)}
                        <span>{s.op}</span>
                        {spot(s, 2)}
                    </span>
                </li>
            ))}
        </ol>
    );
}

/** What's in each variable now. One that the program doesn't use has no place in memory. */
function Memory({ level, used, frame, slip }: { level: number; used: readonly string[]; frame?: Frame; slip?: Run['slip'] }) {
    const l = LEVELS[level];
    const memory = frame?.memory ?? l.first;
    return (
        <div className="grid content-start gap-1 text-xs">
            <p className="flex justify-between text-[var(--text-muted)]">
                <span>变量的值</span>
                {l.variables !== undefined && (
                    <span className="tabular-nums" style={{ color: used.length > l.variables ? 'var(--danger)' : undefined }}>
                        {used.length} / {l.variables} 个变量
                    </span>
                )}
            </p>
            <div className="grid gap-1 tabular-nums" style={{ gridTemplateColumns: `repeat(${l.cells.length}, 1fr)` }}>
                {l.cells.map(v => {
                    const there = used.includes(v);
                    return (
                        <span key={v} className="grid h-12 content-center justify-items-center rounded-[8px]" style={{ background: there ? 'var(--surface-muted)' : undefined, boxShadow: slip?.name === v ? 'inset 0 0 0 1.5px var(--danger)' : there ? undefined : 'inset 0 0 0 1.5px var(--border)' }}>
                            <span className="h-[1.125rem] font-mono text-[var(--text-muted)]">{v}</span>
                            <span className="h-5 text-sm font-semibold">{there ? memory[v] ?? '' : ''}</span>
                        </span>
                    );
                })}
            </div>
        </div>
    );
}

/** The steps so far, and what each statement has written. */
function Steps({ level, program, run, at, over, slip }: { level: number; program: readonly Statement[]; run: Run; at: number; over: boolean; slip?: Run['slip'] }) {
    const l = LEVELS[level];
    const fine = run.orders > 0 && run.right === run.orders;
    return (
        <div className="grid gap-1 text-xs">
            <p className="flex justify-between text-[var(--text-muted)]">
                <span>执行的步骤</span>
                <span className="tabular-nums" style={{ color: over && !(fine && run.steps.length <= l.steps) ? 'var(--danger)' : undefined }}>
                    {!over ? `至多 ${l.steps} 步` : fine ? `${run.steps.length} / ${l.steps} 步` : run.orders ? `${run.orders} 种次序，${run.right} 种正确` : '没有可行的次序'}
                </span>
            </p>
            <div className="grid gap-1 tabular-nums" style={{ gridTemplateColumns: `repeat(${program.length}, 1fr)` }}>
                {program.map((_, i) => {
                    const ids = at > i * 2 ? run.steps[i] ?? [] : [];
                    const wrote = at > i * 2 + 1;
                    return (
                        <span key={i} className="grid h-20 gap-1 rounded-[8px]" style={{ background: ids.length ? undefined : 'var(--surface-muted)' }}>
                            {ids.map(id => {
                                const s = program.find(x => x.id === id)!;
                                const bad = slip?.id === id;
                                return (
                                    <span key={id} className="grid content-center justify-items-center rounded-[8px] leading-4" style={{ background: `color-mix(in oklab, var(${wrote ? '--text-muted' : '--accent'}) 16%, var(--bg))`, boxShadow: bad ? 'inset 0 0 0 1.5px var(--danger)' : undefined }}>
                                        <span className="font-semibold">{id}</span>
                                        <span className="h-4">{wrote && `${s.to}=${run.frames[i * 2 + 2].memory[s.to] ?? '?'}`}</span>
                                    </span>
                                );
                            })}
                        </span>
                    );
                })}
            </div>
        </div>
    );
}

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    // What held in the level before is where this one begins, and it doesn't hold any more.
    const [before] = useDraft(`arrows-${level - 1}`, '');
    const [names2] = useDraft('names-2', '');
    const carried = level > 1 && judge(level - 1, unspell(level - 1, before), level === 3 ? names2 : '').won;
    const [kept, keep] = useDraft(`arrows-${level}`, carried ? before : '');
    const [names, setNames] = useDraft(`names-${level}`, '');
    const arrows = useMemo(() => unspell(level, kept), [level, kept]);
    const program = useMemo(() => renamed(level, names), [level, names]);
    const run = useMemo(() => judge(level, arrows, names), [level, arrows, names]);
    const reel = useReel(run.frames.length - 1, PACE, at => at % 2 === 0 && play('place'));
    const { over } = reel;
    const at = reel.at ?? 0;
    const frame = reel.at === undefined ? undefined : run.frames[at];
    const slipped = over && run.slip ? run.steps.findIndex(ids => ids.includes(run.slip!.id)) : Infinity;
    // Gone back to before it happened, nothing is wrong yet.
    const slip = at > slipped * 2 ? run.slip : undefined;

    /** Drawn a second time it's rubbed out. */
    const draw = (a: Arrow) => {
        const there = arrows.some(b => same(a, b));
        play(there ? 'unplug' : 'plug');
        reel.clear();
        keep(spell(there ? arrows.filter(b => !same(a, b)) : [...arrows, a]));
    };
    const name = (id: string, n: 0 | 1 | 2) => {
        play('key');
        reel.clear();
        setNames(rename(level, names, id, n));
    };
    const tone = (id: string): Tone | undefined => {
        if (slip?.id === id || (over && !run.orders && path(run.blame, id, id))) return 'bad';
        if (frame?.busy.includes(id)) return 'on';
        if (run.orders && frame?.done.includes(id) && run.steps.findIndex(ids => ids.includes(id)) < slipped) return 'good';
    };
    const edges = arrows.map((a): GraphEdge => ({ ...a, bend: arrows.some(b => b.from === a.to && b.to === a.from) ? 8 : 0, tone: over && run.blame.some(b => same(a, b)) ? 'bad' : undefined }));
    return (
        <>
            <div className="grid grid-cols-[9.5rem_1fr] items-center @min-[38rem]:grid-cols-2">
                <Program level={level} names={names} frame={frame} slip={slip} onName={reel.running ? undefined : name} />
                <div className="relative">
                    {l.arrows !== undefined && (
                        <p className="absolute right-0 -bottom-1 text-xs tabular-nums" style={{ color: arrows.length > l.arrows ? 'var(--danger)' : 'var(--text-muted)' }}>
                            {arrows.length} / {l.arrows} 支箭头
                        </p>
                    )}
                    <Graph
                        h={HIGH}
                        label={arrows.map(a => `${a.from} 指向 ${a.to}`).join('；') || '图中尚无箭头'}
                        nodes={program.map((s, i) => ({ id: s.id, name: s.id, x: SPOTS[program.length][i][0], y: SPOTS[program.length][i][1], shape: 'round', w: 40, tone: tone(s.id), says: `语句 ${s.id}` }))}
                        edges={edges}
                        onJoin={reel.running ? undefined : (from, to) => draw({ from, to })}
                        onEdge={reel.running ? undefined : e => draw({ from: e.from, to: e.to })}
                    />
                </div>
            </div>
            <div className="grid gap-4 @min-[38rem]:grid-cols-2">
                <Memory level={level} used={variables(program)} frame={frame} slip={slip} />
                <Steps level={level} program={program} run={run} at={at} over={over} slip={slip} />
            </div>
            <Foot won={over && run.won} says={over ? run.says : undefined} tone={over && !run.won ? 'bad' : undefined} hints={l.hints}>
                <RunRow reel={reel}>执行</RunRow>
            </Foot>
        </>
    );
}

export default function Precedence() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
