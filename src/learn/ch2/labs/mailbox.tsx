import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Board, Foot, RunRow, ink, play, useDraft, useLevel, useReel } from '../../kit';
import { begin, BOXES, can, judge, KINDS, label, labels, LEVELS, named, pack, trace, unpack, waits, ways, WHO, type Kept, type Op } from './mailbox.sim';

/* A process goes to a box, and stays there as long as it has to wait. What
   each try was answered is written down; under it stand the rights of every
   kind, and beside them which box the reader takes for one. Then the same
   tries are made again with labels on the boxes: the reader's, or others that
   would have been answered in just the same way. */

const HUE = [2, 10, 5, 3] as const;
const PICK = 'transition-colors duration-150 aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent-subtle)] aria-pressed:text-[var(--accent-ink)]';
const KEY = `btn-secondary h-8 min-w-0 px-0 text-[0.8125rem] whitespace-nowrap ${PICK}`;
const SMALL = 'text-[0.8125rem] leading-5';

const Name = ({ who }: { who: number }) => (
    <span className="font-semibold" style={{ ...ink(HUE[who]), color: 'var(--c-ink)' }}>
        {WHO[who]}
    </span>
);
const Names = ({ list }: { list: readonly number[] }) => (
    <span className="flex gap-1">
        {list.map(who => (
            <Name key={who} who={who} />
        ))}
    </span>
);
const Token = ({ who, tight }: { who: number; tight?: boolean }) => (
    <span className="tok" data-flip={WHO[who]} style={{ ...ink(HUE[who]), minWidth: tight ? 18 : 26, paddingInline: tight ? 2 : 4 }}>
        {WHO[who]}
    </span>
);

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    const [text, keep] = useDraft(String(level), '');
    const kept = useMemo(() => unpack(text, l), [text, l]);
    const turns = useMemo(() => trace(level, kept.ops, kept.round), [level, kept]);
    const mine = labels(kept);
    const run = useMemo(() => (mine ? judge(level, turns, mine) : undefined), [level, turns, mine?.owner, mine?.at.join()]);
    const reel = useReel((run?.frames.length ?? 1) - 1, 1100, at => play(turns[at - 1].op.do === 'end' ? 'switch' : run!.frames[at].last?.word === '拒绝' ? 'unplug' : 'place'));
    const [who, choose] = useState(0);

    const live = turns.length ? turns[turns.length - 1].world : begin(l);
    const world = reel.at === undefined || !run ? live : run.frames[reel.at];
    const shown = reel.at === undefined ? undefined : run?.shown;
    const won = reel.over && !!run?.won;
    const spent = turns.length === l.tries;
    const locked = reel.running || spent;
    /** Up to where the record has been gone through again. */
    const seen = reel.at ?? 0;
    const clash = run?.clash !== undefined && seen > run.clash ? run.clash : undefined;

    const change = (next: Kept) => {
        reel.clear();
        keep(pack(next));
    };
    const ask = (op: Op) => {
        const next = { ...kept, ops: [...turns.map(t => t.op), op] };
        const t = trace(level, next.ops, kept.round)[turns.length];
        play(op.do === 'end' ? 'switch' : t.word === '拒绝' ? 'unplug' : 'place');
        change(next);
    };
    /** One that waits can do nothing more, but it can still be ended.
        Whoever can't go on makes way for the next that can. */
    const free = (p: number) => !live.over.includes(p) && (waits(live, p) < 0 || l.ends.includes(p));
    const hand = free(who) ? who : WHO.findIndex((_, p) => free(p));
    /** Where each of them stands: whoever isn't waiting goes home with the next try. */
    const where = (p: number) => (waits(world, p) >= 0 ? waits(world, p) : world.last?.who === p ? world.last.box : undefined);

    const kindOf = (box: number) => (shown ? shown.at.indexOf(box) : kept.at.indexOf(box));
    const tint = !shown ? undefined : run!.other || clash !== undefined ? 'var(--danger)' : won ? 'var(--status-positive)' : 'var(--text)';
    const box = (b: number) => {
        const gone = world.gone === b;
        const kind = kindOf(b);
        const here = WHO.map((_, p) => p).filter(p => where(p) === b);
        return (
            <section key={b} aria-label={`${b + 1} 号信箱`} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5">
                <div className={`rounded-[12px] border border-[var(--border-strong)] px-2 pt-1.5 pb-2 ${gone ? 'border-dashed' : ''}`}>
                    <p className="flex items-baseline justify-between text-sm leading-5 whitespace-nowrap">
                        <span className="font-semibold">{b + 1} 号</span>
                        <span className="text-[0.8125rem]" style={{ color: tint ?? 'var(--text-muted)', fontWeight: shown ? 600 : undefined }}>
                            {KINDS[kind] ?? ''}
                        </span>
                    </p>
                    <p className={`${SMALL} text-[var(--text-muted)] tabular-nums`}>{gone ? '已经消失' : world.mail[b] ? `${world.mail[b]} 条消息` : '没有消息'}</p>
                    <div className="mt-1 flex h-7 items-center gap-1">
                        {here.map(p => (
                            <Token key={p} who={p} tight={here.length > 2} />
                        ))}
                        {here.length === 1 && (
                            <span className="text-[0.8125rem] whitespace-nowrap" style={{ color: clash !== undefined && world.last?.box === b ? 'var(--danger)' : undefined }}>
                                {world.last?.box === b ? world.last.word : '阻塞'}
                            </span>
                        )}
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-1">
                    {(['send', 'take'] as const).map(what => (
                        <button key={what} type="button" className={KEY} aria-label={`${what === 'send' ? '向' : '从'} ${b + 1} 号信箱${what === 'send' ? '发送' : '接收'}`} disabled={locked || !can(l, live, { do: what, who: hand, box: b })} onClick={() => ask({ do: what, who: hand, box: b })}>
                            {what === 'send' ? '发送' : '接收'}
                        </button>
                    ))}
                </div>
            </section>
        );
    };

    const right = (kind: number, take: boolean): ReactNode => {
        if (kind === 1) return <Names list={[0, 1, 2]} />;
        if (!take) return <Names list={[0, 1, 2, 3]} />;
        if (kind === 2) return <Names list={[1, 2]} />;
        return l.owners.length === 1 ? (
            <Names list={l.owners} />
        ) : (
            <span className="flex gap-1">
                <Name who={0} />或<Name who={3} />
            </span>
        );
    };
    const mark = (on: boolean) => (on && tint ? { boxShadow: `inset 0 0 0 1.5px ${tint}`, color: tint } : undefined);
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-4 @min-[36rem]:grid-cols-[minmax(0,1fr)_18.75rem]">
            <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
                <Board className="grid grid-cols-[minmax(0,1fr)] content-start gap-3">
                    <div className="flex gap-1.5">
                        <div className="grid min-w-0 flex-1 grid-cols-4 gap-1.5" role="group" aria-label="进程">
                            {WHO.map((name, p) => {
                                const at = where(p);
                                return (
                                    <button key={name} type="button" className={`grid h-10 place-items-center rounded-[10px] border text-[0.8125rem] whitespace-nowrap text-[var(--text-muted)] transition-colors duration-150 ${hand === p ? 'border-[var(--accent)] bg-[var(--accent-subtle)]' : 'border-[var(--border-strong)]'}`} aria-label={`进程${name}`} aria-pressed={hand === p} disabled={locked || !free(p)} onClick={() => (play('key'), choose(p))}>
                                        {world.over.includes(p) ? '已终止' : at === undefined ? <Token who={p} /> : `${at + 1} 号`}
                                    </button>
                                );
                            })}
                        </div>
                        {l.ends.length > 0 && (
                            <button type="button" className="btn-secondary h-10 w-16 px-0 text-[0.8125rem] whitespace-nowrap" disabled={locked || !can(l, live, { do: 'end', who: hand })} onClick={() => ask({ do: 'end', who: hand })}>
                                终止{WHO[hand]}
                            </button>
                        )}
                    </div>
                    <div className="grid grid-cols-3 gap-2">{BOXES.map(box)}</div>
                </Board>
                <div className="grid gap-1">
                    <p className="lab-label flex justify-between">
                        <span>记录</span>
                        <span className="font-normal tabular-nums">共 {ways(l).length} 种配置</span>
                    </p>
                    <ol className={`${SMALL} tabular-nums`}>
                        {Array.from({ length: l.tries }, (_, i) => {
                            const t = turns[i];
                            return (
                                <li key={i} className="grid h-7 grid-cols-[1rem_6.5rem_minmax(0,1fr)_auto] items-center gap-2 border-t border-[var(--border)] whitespace-nowrap" style={{ color: clash === i ? 'var(--danger)' : undefined }}>
                                    <span className={clash === i ? '' : 'text-[var(--text-muted)]'}>{i + 1}</span>
                                    <span>{t && named(t.op)}</span>
                                    <span className="font-semibold">{t?.word}</span>
                                    <span className="text-[var(--text-muted)]">{t && clash !== i && seen > i && `剩余 ${t.left.length} 种`}</span>
                                </li>
                            );
                        })}
                    </ol>
                </div>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
                <div className={`grid grid-cols-[auto_auto_auto_7rem] items-center justify-between gap-x-2 gap-y-1.5 ${SMALL} whitespace-nowrap`}>
                    {['类型', '发送者', '接收者', '信箱'].map(h => (
                        <span key={h} className="lab-label">
                            {h}
                        </span>
                    ))}
                    {KINDS.map((name, kind) => (
                        <Fragment key={name}>
                            <span className="font-semibold">{name}</span>
                            {right(kind, false)}
                            {right(kind, true)}
                            <div className="grid grid-cols-3 gap-1" role="group" aria-label={`${name}信箱的编号`}>
                                {BOXES.map(b => (
                                    <button key={b} type="button" className={`${KEY} tabular-nums`} style={mark(shown?.at[kind] === b)} aria-pressed={kept.at[kind] === b} disabled={reel.running} onClick={() => (play('place'), change(label(kept, kind, b)))}>
                                        {b + 1}
                                    </button>
                                ))}
                            </div>
                        </Fragment>
                    ))}
                    {l.owners.length > 1 && (
                        <>
                            <span className="col-span-3">私用信箱的拥有者</span>
                            <div className="grid grid-cols-2 gap-1" role="group" aria-label="私用信箱的拥有者">
                                {l.owners.map(p => (
                                    <button key={p} type="button" className={KEY} style={mark(shown?.owner === p)} aria-pressed={kept.owner === p} disabled={reel.running} onClick={() => (play('place'), change({ ...kept, owner: kept.owner === p ? undefined : p }))}>
                                        {WHO[p]}
                                    </button>
                                ))}
                            </div>
                        </>
                    )}
                </div>
                <Foot won={won} says={reel.over ? run?.says : undefined} tone={reel.over && !won ? 'bad' : undefined} hints={l.hints}>
                    <RunRow reel={reel} disabled={!run}>
                        核对
                    </RunRow>
                    <button
                        type="button"
                        className="btn-ghost btn-sm"
                        disabled={reel.running || !text}
                        onClick={() => {
                            play('page');
                            choose(0);
                            change({ round: kept.round + 1, ops: [], at: KINDS.map(() => undefined), owner: l.owners.length > 1 ? undefined : l.owners[0] });
                        }}
                    >
                        重来
                    </button>
                </Foot>
            </div>
        </div>
    );
}

export default function Mailbox() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
