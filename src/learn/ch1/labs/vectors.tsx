import { useState, type ReactNode } from 'react';
import Tick from '../../../components/Tick';
import { Board, Note, Tok, ink, useGoal, useTicker } from '../../kit';
import { HANDLERS, PROGRAMS, TABLE, alter, altered, back, faulty, knock, lineAt, look, mend, save, start, tick, type Phase, type Program, type State } from './vectors.sim';

/* The reader is the hardware. Whatever has its frame lit is what the next
   thing is done with: the program's lines, then the table, then the lines
   again. Whoever knocked keeps its frame till the CPU is done with it. */

const COLOURS = [1, 2, 3, 5];
const CPU = (
    <Tok flip="cpu" tone="on">
        CPU
    </Tok>
);
const code = (op: Program['ops'][number], zero: boolean) => (op[0] === 'print' ? 'print R' : `R ${op[0]} ${zero && op[0] === '/=' ? 0 : op[1]}`);
const got = ({ got: g }: State): ReactNode[] => [
    g.keys ? <code key="keys">{g.keys.slice(-6)}</code> : '未收到字符',
    g.bad ? `收 ${g.packets} 弃 ${g.bad}` : `收到 ${g.packets} 个包`,
    `计时 ${g.ticks} 次`,
    `终止 ${g.stops} 个`,
];

const Box = ({ lit, children, className = '' }: { lit: boolean; children: ReactNode; className?: string }) => (
    <div className={`rounded-[12px] border p-1.5 transition-colors ${className}`} style={{ borderColor: lit ? 'var(--accent)' : 'var(--border)' }}>
        {children}
    </div>
);
const LINE = 'flex h-7 w-full items-center gap-2 rounded-[6px] px-1.5 text-start font-mono text-xs enabled:hover:bg-[var(--surface-hover)]';

export default function Vectors() {
    const [s, setS] = useState(start);
    const on = (...phases: Phase[]) => phases.includes(s.phase);
    useTicker(on('run'), 340, () => setS(tick));
    useTicker(on('end', 'dead'), 1500, () => setS(tick));
    useGoal(0, s.ok.every(Boolean));
    useGoal(1, s.stopped);
    useGoal(2, s.misled);

    const p = PROGRAMS[s.prog];
    const has = got(s);
    const change = altered(s);
    return (
        <>
            <div className="grid grid-cols-4 gap-2">
                {HANDLERS.map((h, i) => (
                    <button key={h.name} type="button" className="job" style={{ ...ink(COLOURS[i]), display: 'block', padding: '0.375rem 0.5rem', ...(s.dev === i && !on('idle', 'end') ? { borderColor: 'var(--c)' } : null) }} disabled={!on('idle')} onClick={() => setS(knock(s, i))}>
                        <span className="block text-sm font-medium whitespace-nowrap text-[var(--c-ink)]">{h.name}</span>
                        <span className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                            {i} 号
                            <Tick on={i < 3 ? s.ok[i] : s.stopped} size={14} />
                        </span>
                    </button>
                ))}
            </div>
            <Board className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-3 @min-[30rem]:grid-cols-3">
                <Box lit={on('save', 'back')}>
                    <p className="flex h-6 items-center justify-between px-1.5 text-xs text-[var(--text-muted)]">
                        <span>程序{p.name}</span>
                        <span className="tabular-nums">R = {s.r}</span>
                    </p>
                    {p.ops.map((op, i) => (
                        <button key={i} type="button" className={LINE} disabled={!on('save', 'back')} onClick={() => setS(on('save') ? save(s, i) : back(s, i))}>
                            <span className="text-[var(--text-muted)]" data-flip={s.saved === i ? undefined : `line${i}`}>
                                {lineAt(s, i)}
                            </span>
                            <span className="flex-1 whitespace-pre" style={faulty(s) && op[0] === '/=' ? { color: 'var(--danger)' } : undefined}>
                                {code(op, faulty(s))}
                            </span>
                            {s.to === undefined && s.pc === i && CPU}
                        </button>
                    ))}
                </Box>
                <div className="flex flex-col gap-3">
                    <Box lit={on('look')}>
                        <p className="flex h-6 items-center justify-between px-1.5 text-xs whitespace-nowrap text-[var(--text-muted)]">
                            向量表
                            {change && (
                                <button type="button" className="tap-target font-medium text-[var(--accent-ink)]" onClick={() => setS(mend(s))}>
                                    复原
                                </button>
                            )}
                        </p>
                        {s.vec.map((to, row) => (
                            <button
                                key={row}
                                type="button"
                                className={LINE}
                                disabled={!on('idle', 'look')}
                                aria-label={`单元 ${TABLE + row} 存放着地址 ${HANDLERS[to].at}${on('idle') ? '，可以修改' : ''}`}
                                onClick={() => setS(on('look') ? look(s, row) : alter(s, row))}
                            >
                                <span className="flex-1 text-[var(--text-muted)]">{TABLE + row}</span>
                                <span className={`rounded-[6px] px-1.5 leading-6 ${on('idle') ? 'bg-[var(--surface-muted)]' : ''}`} style={to === row ? undefined : { color: 'var(--danger)' }}>
                                    {HANDLERS[to].at}
                                </span>
                            </button>
                        ))}
                    </Box>
                    <Box lit={on('back')} className="flex flex-1 items-center justify-between gap-2">
                        <span className="px-1.5 text-xs text-[var(--text-muted)]">断点</span>
                        {s.saved !== undefined && (
                            <Tok flip={`line${s.saved}`} onClick={on('back') ? () => setS(back(s, s.saved ?? 0)) : undefined} label={`断点 ${lineAt(s, s.saved)}`}>
                                <span className="font-mono">{lineAt(s, s.saved)}</span>
                            </Tok>
                        )}
                    </Box>
                </div>
                <div className="col-span-2 grid grid-cols-2 gap-2 @min-[30rem]:col-span-1 @min-[30rem]:grid-cols-1">
                    {HANDLERS.map((h, i) => (
                        <div key={h.name} className="flex flex-col justify-center rounded-[12px] bg-[var(--surface-muted)] px-2.5 py-1" style={ink(COLOURS[i])}>
                            <span className="flex items-baseline gap-2 text-xs">
                                <span className="font-mono">{h.at}</span>
                                <span className="font-medium text-[var(--c-ink)]">{h.name}处理</span>
                            </span>
                            <span className="flex h-7 items-center justify-between text-xs whitespace-nowrap text-[var(--text-muted)]">
                                {has[i]}
                                {s.to === i && CPU}
                            </span>
                        </div>
                    ))}
                </div>
            </Board>
            <Note lines={4} tone={s.tone}>
                {s.said}
            </Note>
        </>
    );
}
