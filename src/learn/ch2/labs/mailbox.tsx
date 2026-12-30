import { useState, type CSSProperties } from 'react';
import { Board, Label, Note, ink, useGoal } from '../../kit';
import { FOR, KINDS, NAME, OWNER, SLOTS, START, WHO, able, again, blocked, choose, finish, judge, over, request, room, sendable, type Ask, type Fate, type Kind, type Post, type Result, type Who } from './mailbox.sim';

/* Whose turn it is, three boxes, and what the reader says will come of it. A
   message is one tile from the hand of a blocked sender to its slot. */

const HUE: Record<Who, number> = { 甲: 2, 乙: 10, 丙: 5, 丁: 3 };
const HEAD: Record<Kind, string> = { own: '甲创建', open: '操作系统创建，核准甲、乙、丙', share: '乙创建，与丙共享' };
const RESULTS: [Result, string][] = [
    ['done', '操作完成'],
    ['block', '进程阻塞'],
    ['refuse', '系统拒绝'],
];
const FATES: [Fate, string][] = [
    ['stay', '全部保留'],
    ['own', '私用信箱消失'],
    ['gone', '全部消失'],
];
const PICK = 'transition-colors duration-150 aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--accent-subtle)] aria-pressed:text-[var(--accent-ink)]';
const wash = (w: Who, much = 16): CSSProperties => ({ ...ink(HUE[w]), background: `color-mix(in oklab, var(--c) ${much}%, var(--bg))`, color: 'var(--c-ink)' });

function asking(g: Post): string {
    const { ask, who } = g;
    if (ask?.op === 'end') return '进程甲即将终止，三个信箱随后有何变化？';
    if (ask?.op === 'send') return `${who}请求向${NAME[ask.box]}发送一条致${ask.to}的消息，结果如何？`;
    return ask ? `${who}请求从${NAME[ask.box]}接收一条消息，结果如何？` : '';
}

/** A message by whom and for whom, or a process that waits for one. */
function Tile({ from, to, flip }: { from: Who; to?: Who; flip: string }) {
    return (
        <span data-flip={flip} className="grid h-9 w-full place-content-center rounded-[8px] text-center text-xs leading-[1.05rem] font-semibold whitespace-nowrap" style={wash(from)} role="img" aria-label={to ? `${from}发给${to}的消息` : `${from}等待接收`}>
            <span>{from}</span>
            <span className="font-normal">{to ? `致${to}` : '待收'}</span>
        </span>
    );
}

export default function Mailbox() {
    const [g, setG] = useState(START);
    useGoal(0, g.met[0]);
    useGoal(1, g.met[1]);
    useGoal(2, g.met[2]);

    const same = (a: Ask) => !!g.ask && JSON.stringify(g.ask) === JSON.stringify(a);
    const key = (name: string, says: string, ask: Ask, can: boolean) => (
        <button key={name} type="button" className={`btn-secondary h-8 px-1 text-xs whitespace-nowrap ${PICK}`} aria-label={says} aria-pressed={same(ask)} disabled={!can} onClick={() => setG(request(g, ask))}>
            {name}
        </button>
    );
    const card = (k: Kind) => {
        const b = g.boxes[k];
        return (
            <section key={k} aria-label={NAME[k]} className="border-t border-[var(--border)] pt-2.5">
                <p className="flex h-5 items-baseline gap-2 text-xs whitespace-nowrap text-[var(--text-muted)]">
                    <span className={`text-sm font-semibold ${b ? 'text-[var(--text)]' : ''}`}>{NAME[k]}</span>
                    <span>{b ? HEAD[k] : '该信箱已随甲终止而消失'}</span>
                    {b && <span className="ms-auto tabular-nums">空 {room(b)} 格</span>}
                </p>
                <div className={`mt-1.5 grid gap-1.5 @min-[36rem]:grid-cols-[19rem_minmax(0,1fr)] @min-[36rem]:items-center @min-[36rem]:gap-4 ${b ? '' : 'invisible'}`}>
                    <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] gap-2">
                        <div className="grid grid-cols-3 gap-1">
                            {Array.from({ length: SLOTS }, (_, i) => {
                                const m = b?.cells[i];
                                return (
                                    <span key={i} className="h-9 rounded-[8px] bg-[var(--surface-muted)]">
                                        {m && <Tile key={m.id} from={m.from} to={m.to} flip={`m${m.id}`} />}
                                    </span>
                                );
                            })}
                        </div>
                        <div className="flex h-9 items-center gap-1 border-s border-[var(--border-strong)] ps-2">
                            {b?.wait.length ? (
                                b.wait.map(w => (
                                    <span key={w.who} className="w-8">
                                        <Tile from={w.who} to={w.msg?.to} flip={w.msg ? `m${w.msg.id}` : `w${w.who}`} />
                                    </span>
                                ))
                            ) : (
                                <span className="text-xs text-[var(--text-muted)]">无阻塞进程</span>
                            )}
                        </div>
                    </div>
                    <div className="grid auto-cols-fr grid-flow-col gap-1.5">
                        {FOR[k].map(to => key(`发给${to}`, `经${NAME[k]}发给${to}`, { op: 'send', box: k, to }, sendable(g, to)))}
                        {key('接收', `从${NAME[k]}接收`, { op: 'take', box: k }, !!g.who)}
                    </div>
                </div>
            </section>
        );
    };
    const answers = g.ask?.op === 'end' ? FATES.map(([id, name]) => ({ id, name, go: () => setG(finish(g, id)) })) : RESULTS.map(([id, name]) => ({ id, name, go: () => setG(judge(g, id)) }));
    return (
        <>
            <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="执行操作的进程">
                {WHO.map(w => {
                    const on = g.who === w;
                    const can = able(g, w);
                    return (
                        <button key={w} type="button" className="grid h-12 place-content-center rounded-[12px] border text-center text-sm leading-tight font-semibold transition-colors duration-150" style={{ ...wash(w, on ? 18 : 0), borderColor: on ? 'var(--c-ink)' : can ? 'color-mix(in oklch, var(--c) 50%, transparent)' : 'transparent' }} aria-pressed={on} disabled={!can} onClick={() => setG(choose(g, w))}>
                            {w}
                            <span className="text-xs font-normal text-[var(--text-muted)]">{over(g, w) ? '终止' : blocked(g, w) ? '阻塞' : '就绪'}</span>
                        </button>
                    );
                })}
            </div>
            <Board className="grid gap-3">{KINDS.map(card)}</Board>
            <div className="h-[5.5rem]">
                {g.ask ? (
                    <div className="grid gap-2">
                        <p className="grid min-h-[2.75rem] items-center text-sm font-semibold text-balance" aria-live="polite">
                            {asking(g)}
                        </p>
                        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="结果">
                            {answers.map(a => (
                                <button key={a.id} type="button" className="btn-secondary h-9 px-1 text-xs whitespace-nowrap" onClick={a.go}>
                                    {a.name}
                                </button>
                            ))}
                        </div>
                    </div>
                ) : (
                    <Note lines={4} tone={g.tone}>
                        {g.told ?? '信箱头记录创建者和核准的进程，系统据此判断进程的权限。'}
                    </Note>
                )}
            </div>
            <div className="grid gap-1">
                <Label>读者已预见的拒绝</Label>
                <div className="grid grid-cols-3 gap-1.5">
                    {KINDS.map(k => (
                        <p key={k} className={`grid h-9 place-content-center rounded-[12px] text-xs transition-colors duration-150 ${g.refused[k] ? 'bg-[color-mix(in_oklab,var(--status-positive)_12%,var(--bg))] font-semibold text-[var(--status-positive)]' : 'bg-[var(--surface-muted)] text-[var(--text-muted)]'}`}>
                            {g.refused[k] ?? NAME[k]}
                        </p>
                    ))}
                </div>
            </div>
            <div className="flex gap-1.5">
                <button type="button" className={`btn-secondary btn-sm ${PICK}`} aria-pressed={g.ask?.op === 'end'} disabled={over(g, OWNER)} onClick={() => setG(request(g, { op: 'end' }))}>
                    终止甲
                </button>
                <button type="button" className="btn-secondary btn-sm" disabled={g.boxes === START.boxes} onClick={() => setG(again(g))}>
                    恢复初始状态
                </button>
            </div>
        </>
    );
}
