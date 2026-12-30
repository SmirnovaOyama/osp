import { useState } from 'react';
import { Note, Toggle, useGoal } from '../../kit';
import { INIT, NAME, P, SIZE, START, pick, press, questions, rows, say, setAll, type Call, type Way } from './zombie.sim';

/* The process table is the tree as well: whoever was created stands under who
   created it, so a new parent is seen as a move and a zombie as a row that
   won't go. */

const CALLS: Call[] = ['fork', 'wait', 'exit'];
const WAYS: [Way, string][] = [
    ['wait', '父进程回收僵尸进程'],
    ['init', '1 号进程回收僵尸进程'],
];
const ROW = 34;
const STEP = 15;
const COLS = 'grid grid-cols-[minmax(0,1fr)_2.5rem_2.75rem_2.5rem] items-center gap-1 px-2.5 text-start';
const MOVES = 'transition-[top,left,height] duration-300 ease-out motion-reduce:transition-none';
/** A line leaves its parent under the name, or goes on where the sibling's turned off. */
const drop = (from: number, first: boolean) => from * ROW + (first ? ROW - 6 : ROW / 2 - 5);

export default function Zombie() {
    const [g, setG] = useState(START);
    useGoal(0, g.met[0]);
    useGoal(1, g.met[1]);
    useGoal(2, g.met[2]);
    const list = rows(g.table);
    const asked = questions(g);
    return (
        <>
            <Toggle name="系统一并终止子孙进程" on={g.all} onChange={all => setG(setAll(g, all))} />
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
                            aria-pressed={g.pick === proc.pid}
                            aria-label={`${P(proc.pid)}，PPID ${proc.ppid}，${NAME[proc.state]}`}
                            onClick={() => setG(pick(g, proc.pid))}
                        >
                            <span />
                            <span>{proc.pid}</span>
                            <span className={proc.ppid === INIT && proc.pid > 2 ? 'font-semibold' : ''}>{proc.ppid}</span>
                            <span className={proc.state === 'zombie' ? 'font-semibold text-[var(--danger)]' : ''}>{NAME[proc.state]}</span>
                        </button>
                    ))}
                    {list.map(({ proc, depth, row, from, first }) => (
                        <span key={proc.pid} className="pointer-events-none" aria-hidden="true">
                            {depth > 0 && <i className={`${MOVES} absolute rounded-bl-[5px] border-b border-l border-[var(--text-muted)]`} style={{ left: 15 + (depth - 1) * STEP, top: drop(from, first), width: STEP - 7, height: row * ROW + ROW / 2 - drop(from, first) }} />}
                            <span className={`${MOVES} absolute text-sm font-semibold ${proc.state === 'zombie' ? 'text-[var(--danger)]' : g.pick === proc.pid ? 'text-[var(--accent-ink)]' : ''}`} style={{ left: 10 + depth * STEP, top: row * ROW, lineHeight: `${ROW + 1}px` }}>
                                {P(proc.pid)}
                            </span>
                        </span>
                    ))}
                </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="系统调用">
                {CALLS.map(c => (
                    <button key={c} type="button" className="btn-secondary h-9 aria-pressed:bg-[var(--accent-subtle)] aria-pressed:text-[var(--accent-ink)]" aria-pressed={g.call === c} disabled={g.pick === null} onClick={() => setG(press(g, c))}>
                        <span className="font-mono text-sm">{c}</span>
                    </button>
                ))}
            </div>
            <div className="h-[6.5rem]">
                {asked.length ? (
                    <div className="grid gap-1.5">
                        <p className="text-sm leading-5">
                            {P(g.pick!)} 执行 {g.call} 之后，{g.call === 'wait' ? '它将得到哪一种结果？' : '进程表将如何变化？'}
                        </p>
                        {asked.map(q => (
                            <div key={q.id} className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-2" role="group" aria-label={q.name}>
                                <span className="text-xs text-[var(--text-muted)]">{q.name}</span>
                                <div className="flex gap-1.5">
                                    {q.options.map(o => (
                                        <button key={o.id} type="button" className="h-9 flex-auto rounded-[12px] border px-1.5 border-[var(--border-strong)] text-xs font-semibold whitespace-nowrap tabular-nums transition-colors duration-150 aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent-subtle)] aria-pressed:text-[var(--accent-ink)]" aria-pressed={g.said[q.id] === o.id} onClick={() => setG(say(g, q.id, o.id))}>
                                            {o.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <Note lines={4} tone={g.tone}>
                        {g.told}
                    </Note>
                )}
            </div>
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="僵尸进程的回收方式">
                {WAYS.map(([w, name]) => {
                    const on = g.ways.includes(w);
                    return (
                        <p key={w} className={`border-t pt-1.5 text-xs transition-colors duration-150 ${on ? 'border-[var(--status-positive)] font-semibold text-[var(--status-positive)]' : 'border-[var(--border)] text-[var(--text-muted)]'}`}>
                            {name}
                        </p>
                    );
                })}
            </div>
        </>
    );
}
