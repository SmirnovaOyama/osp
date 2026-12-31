import { useMemo } from 'react';
import { Cards, Floor, Foot, RunRow, ink, pack, play, real, rem, unpack, useDraft, useLevel, useReel, type CardDef, type Spot } from '../../kit';
import { CODE, DATA, GAPS, judge, LEVELS, REGS, show, type Cell, type Frame, type Op, type Who } from './context-switch.sim';

/* The reader is the author of the system's few lines between one process and
   the next, and puts them together out of cards. Then the system goes about
   it, from the registers to the PCB and back, with one thing in its hands at
   a time, and what it has left behind is found by the process that needs it. */

const BOTH: readonly Who[] = ['A', 'B'];
const HUE = { A: 2, B: 10, os: undefined } as const;
const PICK = REGS.map(r => ({ v: r, name: r }));
const DECK: readonly CardDef[] = [
    { op: 'save', name: '保存', arg: PICK, k: 6 },
    { op: 'load', name: '恢复', arg: PICK, k: 5 },
    { op: 'next', name: '换进程' },
    { op: 'back', name: '返回' },
];
const LINE = 28;
const TOP = 24;
const word = (c?: Cell) => (c === undefined ? '' : typeof c.v === 'boolean' ? (c.v ? '＞' : '≤') : show(c.v));
const pace = (f?: Frame) => (!f ? 300 : f.knock !== undefined ? 480 : f.card === undefined ? 300 : f.calls < 2 ? 340 : f.calls < 3 ? 200 : 120);

function Play({ level }: { level: number }) {
    const [kept, keep] = useDraft('cards', '');
    const steps = useMemo(() => unpack(kept, DECK), [kept]);
    // After which lines both give up the CPU, counted from 0.
    const [given, give] = useDraft('yields', '');
    const yields = useMemo(() => [...new Set(given)].filter(c => c >= '0' && +c < GAPS).map(Number).sort(), [given]);
    const { run, won, says, marks } = useMemo(() => judge(level, real(steps).map((s): Op => ({ op: s.op as Op['op'], ...(s.arg ? { reg: s.arg as Op['reg'] } : null) })), yields), [level, steps, yields]);
    const { frames } = run;
    const reel = useReel(frames.length - 1, at => pace(frames[at]), at => {
        const f = frames[at];
        play(f.knock !== undefined ? 'switch' : f.card === undefined ? 'tick' : f.holds ? 'lift' : 'place');
    });
    const f = frames[reel.at ?? 0];
    const system = f.card !== undefined || f.knock !== undefined;
    const done = reel.over && won;

    /** Where each of the two goes on from, as far as the system knows. */
    const next = (w: Who) => {
        if (f.out[w] !== undefined) return undefined;
        const pc = f.on === w && !(system && f.cpu.PC.by !== w) ? f.cpu.PC : f.pcb[w].PC;
        return pc.v as number;
    };
    const change = (what: () => void) => {
        reel.clear();
        what();
    };
    const spots = [
        ...BOTH.map((w, i): Spot => ({ id: w, x: 17 + i * 66, y: 10, w: 48, h: 20, children: <b className="whitespace-nowrap">PCB {w}</b>, k: HUE[w], tone: 'quiet' })),
        { id: 'cpu', x: 50, y: 10, w: 50, h: 20, children: <b>CPU</b>, tone: 'quiet' } as Spot,
        ...REGS.flatMap((r, i): Spot[] => {
            const y = TOP + 16 + i * 36;
            const cell = (id: string, x: number, c: Cell, name?: string): Spot => ({ id, x, y, w: name ? 56 : 48, h: 30, k: HUE[c.by], children: name ? <><small>{name}</small>{word(c)}</> : word(c) });
            return [cell(`A-${r}`, 17, f.pcb.A[r]), cell(`cpu-${r}`, 50, f.cpu[r], r), cell(`B-${r}`, 83, f.pcb.B[r])];
        }),
    ];
    return (
        <>
            <div className="grid gap-3.5 @min-[30rem]:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
                <div className="grid grid-cols-[9.375rem_minmax(0,1fr)] items-start gap-2">
                    <div className="relative grid" style={{ paddingTop: rem(4) }} role="group" aria-label="进程 A 和 B 执行的程序">
                        {CODE.map((text, i) => {
                            const running = reel.at !== undefined && !system && f.ran === i;
                            return (
                                <div key={text} className="grid grid-cols-[1.75rem_minmax(0,1fr)] items-center rounded-[8px] text-[0.8125rem] whitespace-nowrap tabular-nums transition-colors duration-150" style={{ height: rem(LINE), ...(running ? { ...ink(HUE[f.on]), backgroundColor: 'color-mix(in oklab, var(--c) 18%, var(--bg))' } : null) }}>
                                    <span className="flex justify-center gap-0.5 font-semibold">
                                        {BOTH.map(w => (
                                            <span key={w} style={{ ...ink(HUE[w]), color: 'var(--c-ink)', display: next(w) === i ? undefined : 'none' }}>
                                                {w}
                                            </span>
                                        ))}
                                    </span>
                                    <span>{text}</span>
                                </div>
                            );
                        })}
                        {Array.from({ length: GAPS }, (_, i) => {
                            const top = rem(4 + (i + 1) * LINE);
                            const mark = reel.over ? marks?.[i] : undefined;
                            const here = f.knock === i;
                            if (level === 2)
                                return (
                                    <button key={i} type="button" className="between" style={{ top }} aria-pressed={yields.includes(i)} aria-label={`第 ${i + 1} 行之后让出 CPU`} disabled={reel.running} data-on={here || undefined} onClick={() => change(() => (play('key'), give((yields.includes(i) ? yields.filter(y => y !== i) : [...yields, i].sort()).join(''))))}>
                                        让出
                                    </button>
                                );
                            return level === 1 || i === 2 ? (
                                <span key={i} className="between" style={{ top }} data-on={here || undefined} data-tone={mark === undefined ? undefined : mark ? 'good' : 'bad'}>
                                    时钟
                                </span>
                            ) : null;
                        })}
                        <span className="absolute right-0 flex gap-1 text-[0.8125rem] font-semibold tabular-nums" style={{ top: rem(4 + GAPS * LINE + 16), lineHeight: '1.25rem' }}>
                            {BOTH.map(w => {
                                const got = f.out[w];
                                return (
                                    <span key={w} className="min-w-6 rounded-[6px] px-1 text-center" style={{ ...ink(HUE[w]), ...(got === undefined ? { color: 'var(--c-ink)', boxShadow: 'inset 0 0 0 1px var(--c)' } : { color: 'var(--bg)', backgroundColor: got === DATA[w].want ? 'var(--c)' : 'var(--danger)' }) }} aria-label={got === undefined ? `进程 ${w} 应当输出 ${DATA[w].want}` : `进程 ${w} 输出 ${show(got)}`}>
                                        {got === undefined ? DATA[w].want : show(got)}
                                    </span>
                                );
                            })}
                        </span>
                    </div>
                    <Floor h={TOP + 4 * 36 + 8} label="CPU 的寄存器与两个 PCB" spots={spots} pace={pace(f)} walkers={f.at ? [{ id: 'os', name: '系统', at: f.at, holds: f.holds && word(f.holds), k: f.holds && HUE[f.holds.by] }] : []} />
                </div>
                <Cards name="切换程序" label="切换程序的卡片" deck={DECK} steps={steps} onChange={s => change(() => keep(pack(s)))} rows={6} most={LEVELS[level].most} at={reel.at !== undefined && f.card !== undefined ? real(steps)[f.card].id : undefined} locked={reel.running} />
            </div>
            <Foot won={done} says={reel.over ? says : undefined} tone={reel.over && !won ? 'bad' : undefined} hints={LEVELS[level].hints}>
                <RunRow reel={reel} disabled={!steps.length}>
                    执行
                </RunRow>
            </Foot>
        </>
    );
}

export default function ContextSwitch() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
