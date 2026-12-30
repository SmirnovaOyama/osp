import { useState, type CSSProperties, type ReactNode } from 'react';
import { Board, Label, Note, Stepper, ink, useLab } from '../../kit';
import { ROOM, act, asked, can, open, over, type Byte, type Op, type Outcome, type Reader, type Writer } from './pipe.sim';

/* Eight bytes of room between two processes. The reader asks for an operation,
   says what will become of both of them, and only then does it happen. A wrong
   answer is the end of that pipe; the next one brings other messages. */

const HUE = { writer: 2, reader: 10 };
const WRITER: Record<Writer, string> = { run: '继续执行', block: '阻塞', dead: '终止' };
const READER: Record<Reader, string> = { run: '继续执行', block: '阻塞', end: '读到结尾' };
/** As many reads as fit in one row on a phone. */
const SHOWN = 4;

interface Said {
    writer?: Writer;
    reader?: Reader;
}

const wash: CSSProperties = { background: 'color-mix(in oklab, var(--c) 16%, var(--bg))' };
const Letters = ({ of, close }: { of: readonly Byte[]; close?: boolean }) =>
    of.map(b => (
        <span key={b.id} data-flip={b.id} className={`inline-block text-center font-mono text-sm font-medium text-[var(--c-ink)] ${close ? 'w-[0.5625rem]' : 'w-[1.125rem]'}`}>
            {b.ch}
        </span>
    ));

function Side({ name, state, k, stopped, keys, children, className }: { name: string; state: string; k: number; stopped: boolean; keys: ReactNode; children: ReactNode; className: string }) {
    return (
        <div className={`grid content-start gap-2 ${className}`} style={ink(k)}>
            <div className="flex items-center gap-2">
                <span className="text-sm font-semibold whitespace-nowrap text-[var(--c-ink)]">{name}</span>
                <span className={`flex-1 text-xs whitespace-nowrap ${stopped ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'}`}>{state}</span>
                {keys}
            </div>
            {children}
        </div>
    );
}

/** What will become of one of them: three answers, and afterwards which was right. */
function Fate<S extends string>({ name, k, names, value, right, onPick, className }: { name: string; k: number; names: Record<S, string>; value?: S; right?: S; onPick?: (s: S) => void; className: string }) {
    return (
        <div className={`grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-2 ${className}`} role="group" aria-label={`${name}的状态`} style={ink(k)}>
            <span className="text-xs font-semibold text-[var(--c-ink)]">{name}</span>
            <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(names) as S[]).map(s => (
                    <button
                        key={s}
                        type="button"
                        className="h-9 rounded-[12px] border border-[var(--border)] text-xs font-medium whitespace-nowrap text-[var(--text-muted)] transition-colors duration-150 enabled:border-[var(--border-strong)] enabled:text-[var(--text)] aria-pressed:enabled:border-[var(--accent)] aria-pressed:bg-[var(--accent-subtle)] aria-pressed:enabled:text-[var(--accent-ink)] data-[mark=right]:border-[var(--status-positive)] data-[mark=right]:bg-[color-mix(in_oklab,var(--status-positive)_12%,var(--bg))] data-[mark=right]:text-[var(--status-positive)] data-[mark=wrong]:border-[var(--danger)] data-[mark=wrong]:bg-[color-mix(in_oklab,var(--danger)_10%,var(--bg))] data-[mark=wrong]:text-[var(--danger)]"
                        aria-pressed={s === value}
                        data-mark={right === undefined ? undefined : s === right ? 'right' : s === value ? 'wrong' : undefined}
                        disabled={!onPick}
                        onClick={() => onPick?.(s)}
                    >
                        {names[s]}
                    </button>
                ))}
            </div>
        </div>
    );
}

export default function PipeLab() {
    const { reach } = useLab();
    const [pipe, setPipe] = useState(() => open());
    const [size, setSize] = useState(4);
    const [op, setOp] = useState<Op | null>(null);
    const [said, setSaid] = useState<Said>({});
    const [last, setLast] = useState<Outcome | null>(null);

    const wrong = !!last && !op && (said.writer !== last.pipe.writer || said.reader !== last.pipe.reader);
    const ended = wrong || over(pipe);
    const n = pipe.reader === 'block' ? pipe.want : size;

    const ask = (next: Op) => {
        setOp(next);
        setSaid({});
    };
    const say = (more: Said) => {
        const all = { ...said, ...more };
        setSaid(all);
        if (!op || !all.writer || !all.reader) return;
        const o = act(pipe, op, n);
        setPipe(o.pipe);
        setLast(o);
        setOp(null);
        if (all.writer !== o.pipe.writer || all.reader !== o.pipe.reader) return;
        if (o.woke) reach(o.woke === 'writer' ? 0 : 1);
        if (o.told) reach(2);
    };
    const renew = () => {
        setPipe(open(pipe.begun));
        setOp(null);
        setSaid({});
        setLast(null);
    };

    const key = (what: Op, name: string) => (
        <button type="button" className="btn-secondary btn-sm aria-pressed:bg-[var(--accent-subtle)] aria-pressed:text-[var(--accent-ink)]" aria-pressed={op === what} disabled={ended || !can(pipe, what)} onClick={() => ask(what)}>
            {name}
        </button>
    );
    const end = (name: string, isOpen: boolean) => <span className={isOpen ? 'text-[var(--text-muted)]' : 'text-[var(--danger)]'}>{isOpen ? name : `${name}已关闭`}</span>;
    const marks = op ? undefined : last?.pipe;
    return (
        <>
            <Board className="grid gap-4 @min-[30rem]:grid-cols-2 @min-[30rem]:gap-x-7">
                <Side
                    name="写进程"
                    state={WRITER[pipe.writer]}
                    k={HUE.writer}
                    stopped={pipe.writer !== 'run'}
                    className="@min-[30rem]:order-2"
                    keys={
                        <>
                            {key('write', '写入')}
                            {key('closeW', '关闭写端')}
                        </>
                    }
                >
                    <div className="flex h-9 items-center justify-between gap-2">
                        <span className="text-xs text-[var(--text-muted)]">{pipe.writer === 'dead' ? '未能写入' : pipe.writer === 'block' ? '尚未写入' : pipe.openW ? '下一条消息' : '不再写入'}</span>
                        <span className="flex h-7 items-center rounded-[8px] px-1.5" style={wash}>
                            <Letters of={pipe.hand} />
                        </span>
                    </div>
                </Side>
                <div className="grid gap-1.5 @min-[30rem]:order-3 @min-[30rem]:col-span-2" style={ink(HUE.writer)}>
                    <div className="grid grid-cols-[1fr_auto_1fr] text-xs">
                        {end('读端', pipe.openR)}
                        <span className="tabular-nums">
                            管道 {pipe.bytes.length} / {ROOM} 字节
                        </span>
                        <span className="text-end">{end('写端', pipe.openW)}</span>
                    </div>
                    <div className="grid grid-cols-8 gap-1 rounded-[12px] border border-[var(--border-strong)] p-1">
                        {Array.from({ length: ROOM }, (_, i) => (
                            <span key={i} className="grid h-8 place-items-center rounded-[8px] bg-[var(--surface-muted)]" style={pipe.bytes[i] && wash}>
                                {pipe.bytes[i] && <Letters of={[pipe.bytes[i]]} />}
                            </span>
                        ))}
                    </div>
                </div>
                <Side
                    name="读进程"
                    state={READER[pipe.reader]}
                    k={HUE.reader}
                    stopped={pipe.reader !== 'run'}
                    className="@min-[30rem]:order-1"
                    keys={
                        <>
                            {key('read', '读取')}
                            {key('closeR', '关闭读端')}
                        </>
                    }
                >
                    <Stepper name="每次读取" value={n} min={pipe.reader === 'block' ? n : 1} max={pipe.reader === 'block' ? n : 6} unit="字节" onChange={setSize} />
                    <div className="flex h-7 items-center gap-1.5" role="group" aria-label="各次读出的内容">
                        {pipe.got.length ? (
                            pipe.got.slice(-SHOWN).map(g => (
                                <span key={g[0].id} className="flex h-7 items-center rounded-[8px] px-1" style={wash}>
                                    <Letters of={g} close />
                                </span>
                            ))
                        ) : (
                            <span className="text-xs text-[var(--text-muted)]">尚未读出数据</span>
                        )}
                    </div>
                </Side>
            </Board>
            <Note lines={3} tone={wrong ? 'bad' : last && !op && (last.woke || last.told) ? 'good' : undefined}>
                {op ? asked(pipe, op, n) : last ? last.says : `管道的容量为 ${ROOM} 个字节，它起初为空。空闲空间不足时，写进程先写入一部分数据，其余的数据留待以后写入。`}
            </Note>
            <div className="grid gap-2">
                <Label>操作之后的状态</Label>
                <div className="grid gap-1.5 @min-[30rem]:grid-cols-2 @min-[30rem]:gap-x-7">
                    <Fate name="写进程" k={HUE.writer} names={WRITER} value={said.writer} right={marks?.writer} onPick={op ? writer => say({ writer }) : undefined} className="@min-[30rem]:order-2" />
                    <Fate name="读进程" k={HUE.reader} names={READER} value={said.reader} right={marks?.reader} onPick={op ? reader => say({ reader }) : undefined} className="@min-[30rem]:order-1" />
                </div>
            </div>
            <div>
                <button type="button" className={`${ended ? 'btn-primary' : 'btn-secondary'} btn-sm`} disabled={!last && !op} onClick={renew}>
                    换一条管道
                </button>
            </div>
        </>
    );
}
