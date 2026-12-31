import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight } from '../../../components/icons';
import { Foot, play, useDraft, useLevel } from '../../kit';
import { CALLS, follow, INIT, LEVELS, NAME, P, pack, refusal, rows, SIZE, unpack, type Call, type Did } from './zombie.sim';

/* The process table is the tree as well: whoever was created stands under who
   created it, so a new parent is seen as a move and a zombie as a row that
   won't go. The reader picks a process and has it make a call. */

const ROW = 34;
const STEP = 15;
const COLS = 'grid grid-cols-[minmax(0,1fr)_2.5rem_2.75rem_2.5rem] items-center gap-1 px-2.5 text-start';
const MOVES = 'transition-[top,left,height] duration-300 ease-out motion-reduce:transition-none';
const SOUND = { born: 'place', freed: 'flow', held: 'switch', none: 'tick' } as const satisfies Record<Did, string>;
/** A line leaves its parent under the name, or goes on where the sibling's turned off. */
const drop = (from: number, first: boolean) => from * ROW + (first ? ROW - 6 : ROW / 2 - 5);

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    const [text, keep] = useDraft(String(level), '');
    const run = useMemo(() => follow(l, unpack(text)), [l, text]);
    const [back, setBack] = useState(0);
    const [chosen, choose] = useState<number>();
    const [no, refuse] = useState<{ says: string }>();
    const last = run.ops.length;
    const at = Math.max(0, last - back);
    const { table, says, bad } = run.frames[at];
    const over = run.over && at === last;
    const won = run.won && at === last;
    const list = rows(table);
    // Whoever is gone leaves the choice to the first that can go on; there's always one.
    const pick = (table.procs.find(p => p.pid === chosen) ?? table.procs.find(p => p.state === 'run'))!.pid;

    const go = (to: number) => {
        play('tick');
        refuse(undefined);
        // The one whose call is taken back, or made again, is the one at hand.
        choose(run.ops[Math.min(at, to)].pid);
        setBack(last - to);
    };
    const press = (call: Call) => {
        const why = refusal(table, { pid: pick, call });
        refuse(why ? { says: why } : undefined);
        if (why) return play('lift');
        const ops = [...run.ops.slice(0, at), { pid: pick, call }];
        const next = follow(l, ops);
        if (!next.over) play(SOUND[next.frames[at + 1].did]);
        choose(pick);
        setBack(0);
        keep(pack(ops));
    };

    return (
        <>
            <div>
                <div className={`${COLS} h-7 text-xs text-[var(--text-muted)]`}>
                    <span>进程</span>
                    <span>PID</span>
                    <span>PPID</span>
                    <span>状态</span>
                </div>
                <div className="relative" style={{ height: SIZE * ROW }} role="group" aria-label="进程表">
                    {Array.from({ length: SIZE }, (_, i) => (
                        <div key={i} className="absolute inset-x-0 border-t border-[var(--border)] px-2.5 text-xs text-[var(--text-muted)]" style={{ top: i * ROW, height: ROW, lineHeight: `${ROW}px` }}>
                            {i >= list.length && '空闲表项'}
                        </div>
                    ))}
                    {list.map(({ proc, row }) => (
                        <button
                            key={proc.pid}
                            type="button"
                            className={`${COLS} ${MOVES} absolute inset-x-0 rounded-[8px] text-sm tabular-nums aria-pressed:bg-[var(--accent-subtle)] aria-pressed:text-[var(--accent-ink)]`}
                            style={{ top: row * ROW + 1, height: ROW - 1 }}
                            aria-pressed={pick === proc.pid}
                            aria-label={`${P(proc.pid)}，PPID ${proc.ppid}，${NAME[proc.state]}`}
                            onClick={() => {
                                play('lift');
                                refuse(undefined);
                                choose(proc.pid);
                            }}
                        >
                            <span />
                            <span>{proc.pid}</span>
                            <span className={proc.ppid === INIT && proc.pid > 2 ? 'font-semibold' : ''}>{proc.ppid}</span>
                            <span className={proc.state === 'zombie' ? 'font-semibold text-[var(--danger)]' : proc.state === 'wait' ? 'text-[var(--text-muted)]' : ''}>{NAME[proc.state]}</span>
                        </button>
                    ))}
                    {list.map(({ proc, depth, row, from, first }) => (
                        <span key={proc.pid} className="pointer-events-none" aria-hidden="true">
                            {depth > 0 && <i className={`${MOVES} absolute rounded-bl-[5px] border-b border-l border-[var(--text-muted)]`} style={{ left: 15 + (depth - 1) * STEP, top: drop(from, first), width: STEP - 7, height: row * ROW + ROW / 2 - drop(from, first) }} />}
                            <span className={`${MOVES} absolute text-sm font-semibold ${proc.state === 'zombie' ? 'text-[var(--danger)]' : pick === proc.pid ? 'text-[var(--accent-ink)]' : ''}`} style={{ left: 10 + depth * STEP, top: row * ROW, lineHeight: `${ROW + 1}px` }}>
                                {P(proc.pid)}
                            </span>
                        </span>
                    ))}
                </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="系统调用">
                {CALLS.map(c => (
                    <button key={c} type="button" className="btn-secondary h-10" disabled={over} onClick={() => press(c)}>
                        <span className="font-mono text-sm">{c}</span>
                    </button>
                ))}
            </div>
            <dl className="flex gap-8">
                {[{ name: '步数', value: at, of: `至多 ${l.most}`, on: false }, ...l.wants.map(w => ({ name: w.name, value: w.of(table), of: `目标 ${w.goal}`, on: w.of(table) === w.goal }))].map(w => (
                    <div key={w.name}>
                        <dt className="text-xs text-[var(--text-muted)]">{w.name}</dt>
                        <dd className="flex items-baseline gap-1.5 tabular-nums">
                            <span className={`text-lg font-semibold ${w.on ? 'text-[var(--status-positive)]' : ''}`}>{w.value}</span>
                            <span className="text-xs text-[var(--text-muted)]">{w.of}</span>
                        </dd>
                    </div>
                ))}
            </dl>
            <Foot won={won} says={no?.says ?? says} turn={no ?? at} tone={!no && bad ? 'bad' : undefined} hints={l.hints}>
                <button type="button" className="lab-icon" aria-label="上一步" title="上一步" disabled={!at} onClick={() => go(at - 1)}>
                    <ArrowLeft size={18} />
                </button>
                <button type="button" className="lab-icon" aria-label="下一步" title="下一步" disabled={at === last} onClick={() => go(at + 1)}>
                    <ArrowRight size={18} />
                </button>
                <button type="button" className="btn-secondary btn-sm" disabled={!at} onClick={() => go(0)}>
                    重来
                </button>
            </Foot>
        </>
    );
}

export default function Zombie() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
