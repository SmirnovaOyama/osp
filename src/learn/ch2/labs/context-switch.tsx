import { useState, type CSSProperties } from 'react';
import { Board, Code, Note, Tok, ink, useGoal } from '../../kit';
import { CODE, DATA, END, REGS, canSwap, done, line, open, over, right, save, saved, show, step, swap, type Cell, type Who } from './context-switch.sim';

/* The reader is the system: when to take a process off the CPU, and which of
   the registers to put by first. Whatever is left out stays in the CPU, in the
   other one's colour, and the process goes on with that. */

const BOTH: Who[] = ['A', 'B'];
const HUE: Record<Who, number> = { A: 2, B: 10 };
const LINES = [...CODE, '程序末尾'].map((text, i) => `${i}  ${text}`);
const GRID = 'grid grid-cols-[4.25rem_repeat(4,minmax(0,1fr))] items-center gap-1.5';

const look = (c: Cell | undefined, full: boolean): CSSProperties =>
    c ? { ...ink(HUE[c.by]), color: 'var(--c-ink)', background: full ? 'color-mix(in oklab, var(--c) 16%, var(--bg))' : undefined, borderColor: full ? 'transparent' : 'color-mix(in oklch, var(--c) 60%, transparent)' } : { color: 'var(--text-muted)', background: 'var(--surface-muted)', borderColor: 'transparent' };
const BOX = 'grid h-10 min-w-0 place-items-center rounded-[12px] border text-sm font-semibold whitespace-nowrap tabular-nums';
const value = (c?: Cell) => (c ? <span key={c.id} data-flip={String(c.id)} className={typeof c.v === 'number' ? '' : 'text-xs'}>{show(c.v)}</span> : '–');

export default function ContextSwitch() {
    const [s, setS] = useState(open);
    const end = over(s);
    const [first, second, third] = done(s);
    useGoal(0, first);
    useGoal(1, second);
    useGoal(2, third);

    const at = BOTH.flatMap(w => {
        const l = line(s, w);
        return l === undefined ? [] : [{ line: l, name: w, k: HUE[w] }];
    });
    return (
        <>
            <div className="grid grid-cols-2 gap-1.5">
                {BOTH.map(w => {
                    const { x, y, want } = DATA[w];
                    const out = s.out[w];
                    return (
                        <div key={w} className="grid gap-0.5 rounded-[12px] bg-[var(--surface-muted)] px-3 py-2 text-sm tabular-nums" style={ink(HUE[w])}>
                            <p className="flex justify-between gap-2">
                                <span className="font-semibold text-[var(--c-ink)]">进程 {w}</span>
                                <span className="font-mono text-xs leading-5">
                                    x={x} y={y}
                                </span>
                            </p>
                            <p className="flex justify-between gap-2 whitespace-nowrap">
                                <span className="text-xs leading-5 text-[var(--text-muted)]">应输出 {want}</span>
                                <span className="font-semibold" style={{ color: out === undefined ? 'var(--text-muted)' : right(s, w) ? 'var(--status-positive)' : 'var(--danger)' }}>
                                    {out === undefined ? '–' : out === null ? '无输出' : `输出 ${show(out)}`}
                                </span>
                            </p>
                        </div>
                    );
                })}
            </div>
            <div className="grid gap-3.5 @min-[30rem]:grid-cols-2 @min-[30rem]:items-center">
                {/* Room for both names, so that the code stays in line when they meet. */}
                <div className="min-w-0 [&_.code-line]:grid-cols-[4.25rem_minmax(max-content,1fr)]!">
                    <Code lines={LINES} at={at} dim={i => i === END} />
                </div>
                <Board className="grid gap-1.5">
                    <div className={`${GRID} text-center text-xs text-[var(--text-muted)]`} aria-hidden="true">
                        <span />
                        {REGS.map(r => (
                            <span key={r}>{r}</span>
                        ))}
                    </div>
                    <div className={GRID} role="group" aria-label={`CPU，进程 ${s.on} 正在执行`}>
                        <span className="flex items-center gap-1.5 text-xs font-semibold">
                            CPU
                            {!end && <Tok k={HUE[s.on]}>{s.on}</Tok>}
                        </span>
                        {REGS.map(r => {
                            const c = s.cpu[r];
                            return (
                                <button key={r} type="button" className={`${BOX} transition-[background-color,border-color] duration-150 active:not-disabled:scale-[0.98]`} style={look(c, saved(s, r))} aria-pressed={saved(s, r)} aria-label={`${r}，${c ? show(c.v) : '尚无内容'}`} disabled={!c || end} onClick={() => setS(save(s, r))}>
                                    {value(c)}
                                </button>
                            );
                        })}
                    </div>
                    {BOTH.map(w => (
                        <div key={w} className={GRID} role="group" aria-label={`进程 ${w} 的 PCB`}>
                            <span className="text-xs font-semibold text-[var(--c-ink)]" style={ink(HUE[w])}>
                                {w} 的 PCB
                            </span>
                            {REGS.map(r => (
                                <span key={r} className={BOX} style={look(s.pcb[w][r], true)}>
                                    {value(s.pcb[w][r])}
                                </span>
                            ))}
                        </div>
                    ))}
                </Board>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
                <button type="button" className="btn-primary btn-sm" disabled={end} onClick={() => setS(step(s))}>
                    执行一步
                </button>
                <button type="button" className="btn-secondary btn-sm" disabled={!canSwap(s)} onClick={() => setS(swap(s))}>
                    切换进程
                </button>
                <button type="button" className="btn-secondary btn-sm" disabled={!s.says} onClick={() => setS(open())}>
                    重新执行
                </button>
            </div>
            <Note lines={3} tone={s.bad ? 'bad' : end ? 'good' : undefined}>
                {s.says}
            </Note>
        </>
    );
}
