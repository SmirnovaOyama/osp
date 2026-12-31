import { useMemo, useState, type ReactNode } from 'react';
import { Board, Cards, Foot, RunRow, Segmented, Tok, ink, pack, play, real, unpack, useDraft, useLevel, useReel, type CardDef } from '../../kit';
import { CALLED, DAYS, judge, LEVELS, NAME, PIDS, PRIMS, PRIORITY, queueOf, said, START, type Frame, type Op, type Pid, type Place, type Prim, type Tracks } from './primitives.sim';

/* Two flags in a PCB and four queues, laid out as the flags are: down for the
   one, across for the other. The reader builds the primitives that carry a
   PCB from one to another, sees them called by one event after the next, and
   on the last level by interrupts that come while one is still at it. */

const HUE: Record<Pid, number> = { 1: 2, 2: 3, 3: 5, 4: 10 };
const QUEUES = ['ready', 'block', 'readyS', 'blockS'] as const;
const FIXED = QUEUES.map(q => ({ v: q, name: NAME[q].replace('队列', '') }));
const FLAGS = { v: 'flags', name: '按标志' };
const DECK: readonly CardDef[] = [
    { op: 'take', name: '取下' },
    {
        op: 'write',
        name: '改写',
        k: 6,
        arg: [
            { v: 'block1', name: '阻塞 1' },
            { v: 'block0', name: '阻塞 0' },
            { v: 'hold1', name: '挂起 1' },
            { v: 'hold0', name: '挂起 0' },
        ],
    },
    { op: 'put', name: '放入', k: 9, arg: [...FIXED, FLAGS] },
    { op: 'pick', name: '调度' },
    { op: 'mask', name: '屏蔽中断' },
    { op: 'open', name: '开放中断' },
];
const pace = (f: Frame | undefined, at: number) => {
    const slow = f?.card === undefined ? 620 : f.irq ? 420 : 340;
    return at < 14 ? slow : at < 28 ? slow * 0.6 : slow * 0.38;
};
const SOUND = { take: 'lift', write: 'key', put: 'place', pick: 'switch', mask: 'tick', open: 'tick' } as const;

function Play({ level }: { level: number }) {
    const [block, keepBlock] = useDraft('block', '');
    const [wake, keepWake] = useDraft('wake', '');
    const [hold, keepHold] = useDraft('hold', '');
    const [free, keepFree] = useDraft('free', '');
    const keep: Record<Prim, (text: string) => void> = { block: keepBlock, wake: keepWake, hold: keepHold, free: keepFree };
    // The queue that the flags name is for the second level on: on the first it's offered only to someone who has come back with it.
    const early = level === 0 && !`${block} ${wake}`.includes(FLAGS.v);
    const deck = useMemo(() => (level < 2 ? DECK.slice(0, 4) : DECK).map(d => (early && d.op === 'put' ? { ...d, arg: FIXED } : d)), [level, early]);
    const steps = useMemo(() => ({ block: unpack(block, deck), wake: unpack(wake, deck), hold: unpack(hold, deck), free: unpack(free, deck) }), [block, wake, hold, free, deck]);
    const run = useMemo(() => {
        const track = (p: Prim) => real(steps[p]).map((s): Op => ({ op: s.op as Op['op'], ...(s.arg ? { arg: s.arg } : null) }));
        return judge(level, { block: track('block'), wake: track('wake'), hold: track('hold'), free: track('free') } satisfies Tracks);
    }, [level, steps]);
    const { frames } = run;
    const reel = useReel(frames.length - 1, at => pace(frames[at], at), at => {
        const f = frames[at];
        play(f.op ? SOUND[f.op] : 'tick');
    });
    const day = DAYS[Math.min(level, 1)];
    // Before it's run, the day is about to begin, whichever moment of it will be shown.
    const still: Frame = { ...START, event: day[0], n: 0, prim: day[0].prim, masked: false };
    const f = reel.at === undefined ? still : frames[reel.at];
    const won = reel.over && run.won;

    /** The primitive that's laid open: the one being carried out, unless another has been asked for since. */
    const [tab, setTab] = useState<Prim>('block');
    const [asked, setAsked] = useState<number>();
    const open = reel.at === undefined || (asked === reel.at && !reel.running) ? tab : f.prim;
    const id = (card?: number) => (card === undefined ? undefined : real(steps[open])[card]?.id);
    const atEnd = reel.over && reel.at === reel.last;

    const place = (at: Place, name: string) => (
        <div className="h-[3.25rem] min-w-0 rounded-[10px] bg-[var(--surface-muted)] px-1.5 pt-1" style={at === 'cpu' && f.bad === 'cpu' ? { boxShadow: 'inset 0 0 0 1.5px var(--danger)' } : undefined}>
            <span className="block truncate text-xs leading-[1.125rem] text-[var(--text-muted)]">{name}</span>
            <span className="flex gap-0.5">
                {PIDS.filter(p => f.at[p] === at).map(p => (
                    <Tok key={p} flip={`P${p}`} k={f.bad === p ? undefined : HUE[p]} tone={f.bad === p ? 'bad' : undefined}>
                        <span className="-mx-1">P{p}</span>
                    </Tok>
                ))}
            </span>
        </div>
    );
    const row = (name: string, cell: (p: Pid) => ReactNode) => (
        <div className="grid grid-cols-[3.5rem_repeat(4,minmax(0,1fr))] items-center text-center text-[0.8125rem] leading-5 tabular-nums">
            <span className="text-start text-xs text-[var(--text-muted)]">{name}</span>
            {PIDS.map(p => (
                <span key={p}>{cell(p)}</span>
            ))}
        </div>
    );
    const flag = (which: 'block' | 'hold') => (p: Pid) => {
        const on = f.pcb[p][which];
        const at = f.at[p] === 'cpu' ? 'ready' : f.at[p];
        const off = at !== 'hand' && at !== queueOf(f.pcb[p]) && (which === 'block' ? on !== (at === 'block' || at === 'blockS') : on !== (at === 'readyS' || at === 'blockS'));
        return (
            <span className="inline-block min-w-6 rounded-[6px]" style={off ? { color: 'var(--danger)', fontWeight: 600, boxShadow: 'inset 0 0 0 1px var(--danger)' } : on ? { ...ink(HUE[p]), color: 'var(--c-ink)', fontWeight: 600, backgroundColor: 'color-mix(in oklab, var(--c) 16%, var(--bg))' } : undefined}>
                {Number(on)}
            </span>
        );
    };
    return (
        <>
            <div className="grid gap-3 @min-[30rem]:grid-cols-2 @min-[30rem]:gap-4">
                <div className="grid content-start gap-2.5">
                    <div className="text-sm leading-6">
                        <p className="flex justify-between gap-2">
                            <span className="font-semibold">{said(f.event)}</span>
                            <span className="text-xs leading-6 whitespace-nowrap text-[var(--text-muted)] tabular-nums">
                                {f.n + 1} / {day.length}
                            </span>
                        </p>
                        {level === 2 && (
                            <p className="flex justify-between gap-2">
                                <span className="text-[var(--accent-ink)]">{f.irq && (f.irq.served ? said(f.irq) : f.irq.waited ? `${f.irq.prim === 'wake' ? '磁盘' : '键盘'}已经等候 ${f.irq.waited} 步` : `${f.irq.prim === 'wake' ? '磁盘' : '键盘'}请求中断`)}</span>
                                <span className={`text-xs leading-6 whitespace-nowrap ${f.masked ? 'font-semibold' : 'text-[var(--text-muted)]'}`}>{f.masked ? '中断已屏蔽' : '中断已开放'}</span>
                            </p>
                        )}
                    </div>
                    <Board className="grid grid-cols-[4.25rem_minmax(0,1fr)_minmax(0,1fr)] gap-1.5">
                        {place('cpu', 'CPU')}
                        {place('ready', NAME.ready)}
                        {place('block', NAME.block)}
                        {place('hand', NAME.hand)}
                        {place('readyS', NAME.readyS)}
                        {place('blockS', NAME.blockS)}
                    </Board>
                    <div role="group" aria-label="四个进程的 PCB">
                        {row('PCB', p => (
                            <b className="font-semibold" style={{ ...ink(HUE[p]), color: 'var(--c-ink)' }}>
                                P{p}
                            </b>
                        ))}
                        {row('优先级', p => PRIORITY[p])}
                        {row('阻塞', flag('block'))}
                        {row('挂起', flag('hold'))}
                    </div>
                </div>
                <div className="grid content-start gap-2.5">
                    <Segmented
                        aria-label="原语"
                        options={(level ? PRIMS : PRIMS.slice(0, 2)).map(p => ({ id: p, label: CALLED[p] }))}
                        value={open}
                        onChange={p => {
                            if (reel.running) return;
                            play('page');
                            setTab(p);
                            setAsked(reel.at);
                        }}
                    />
                    <Cards
                        key={open}
                        name={`${CALLED[open]}原语`}
                        label={`${CALLED[open]}原语的卡片`}
                        deck={deck}
                        steps={steps[open]}
                        onChange={s => {
                            reel.clear();
                            setTab(open);
                            keep[open](pack(s));
                        }}
                        rows={level < 2 ? 5 : 6}
                        at={open === f.prim && reel.at !== undefined && !atEnd ? id(f.card) : undefined}
                        fault={atEnd && run.fault?.prim === open ? id(run.fault.card) : undefined}
                        locked={reel.running}
                    />
                </div>
            </div>
            <Foot won={won} says={reel.over ? run.says : undefined} tone={reel.over && !run.won ? 'bad' : undefined} hints={LEVELS[level].hints}>
                <RunRow reel={reel} disabled={PRIMS.every(p => !steps[p].length)}>
                    执行
                </RunRow>
            </Foot>
        </>
    );
}

export default function Primitives() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
