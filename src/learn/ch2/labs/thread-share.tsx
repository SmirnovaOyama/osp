import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CodePad, ENTER, Foot, RUB, RunRow, ink, play, useDraft, useLevel, useReel, type PadKey, type Speech } from '../../kit';
import { FD, judge, LEVELS, other, rest, type Cell, type Frame, type Run } from './thread-share.sim';

/* The reader writes what two threads do, or a parent and its child, so that a
   number gets from the one to the other. Under the code lies what there is of
   memory: one frame round both, or one round each, and what the system keeps
   for them under that. */

/** T1 or the parent, and the one it makes. */
const HUES = [2, 10] as const;

const call = (name: string): PadKey => ({ text: `${name}(│)`, show: name });
const COMMON: readonly PadKey[] = [{ text: ' = ', show: '=' }, ';', ENTER, RUB];
const KEYS: readonly (readonly PadKey[])[] = [
    ['input()', 'create(f);', 'join();', call('print'), 'g', 'int ', 'n', ...COMMON],
    ['input()', 'join();', call('print'), 'int ', 'x', 'p', 'n', '*', '&', ...COMMON],
    ['input()', 'wait()', call('exit'), { text: `lseek(${FD}, │)`, show: 'lseek' }, `tell(${FD})`, { text: `read(${FD}, │)`, show: 'read' }, 'g', ...COMMON],
    ['join();', 'exit(0);', { text: `lseek(${FD}, │)`, show: 'lseek' }, `tell(${FD})`, `close(${FD})`, { text: ' == ', show: '==' }, ';', ENTER, RUB],
];
const WORDS: readonly (readonly [string, string][])[] = [
    [
        ['create(f)', '产生线程 T2，由它执行 f'],
        ['join()', '等待 T2 终止'],
        ['input()', '取得键入的下一个数'],
    ],
    [
        ['create(f, v)', '由新线程 T2 执行 f(v)'],
        ['join()', '等待 T2 终止'],
        ['input()', '取得键入的下一个数'],
    ],
    [
        ['wait()', '等待子进程，返回其退出码'],
        [`lseek(${FD}, n)`, '把读写位置移到 n'],
        [`tell(${FD})`, '返回读写位置'],
        [`read(${FD}, n)`, '读取 n 字节'],
    ],
    [
        ['start(f)', '由新的线程或子进程执行 f'],
        ['join()', '等待它终止'],
        [`tell(${FD})`, '返回读写位置，已关闭则为 -1'],
    ],
];
/** The same said in pieces. */
const SHARE = { 'main{': '主线程 T1', 'f{': '线程 T2', input: '键入的下一个数', 'join;': '等待线程 T2 终止', 'print;': '打印 ①' };
const THREAD = { main: '主线程 T1', f: '线程 T2', create: '「产生线程 T2」', join: '「等待线程 T2 终止」', fork: '「创建子进程」', exit: '「终止」' };
const CHILD = { 'main{': '父进程', input: '键入的下一个数', 'print;': '打印 ①', 'fork() == 0': '创建一个子进程后，执行者是子进程', wait: '子进程的退出码', 'wait;': '等待子进程终止', 'exit;': '终止，退出码为 ①', 'lseek;': '把读写位置移到 ②', 'tell(3)': '读写位置', read: '读取 ② 字节的结果', 'read;': '读取 ② 字节' };
const SPEECH: readonly Speech[] = [
    { head: '全局变量', says: { ...SHARE, 'create(f);': '产生线程 T2' }, short: THREAD, but: ['print(│)'], also: ['g = │;', 'print(│);', 'while (│);'], asks: [] },
    {
        head: '全局变量',
        says: { ...SHARE, 'f{': '线程 T2 取得 ①', 'create;': '产生线程 T2，把 ② 交给它' },
        short: THREAD,
        turns: { 'void f(int p)': ['数 p', 'void f(int *p)'], 'void f(int *p)': ['地址 p', 'void f(int p)'] },
        but: ['print(│)'],
        also: ['│ = │;', 'create(f, │);', 'print(│);', '*p', '&x'],
        asks: [],
    },
    { head: '全局变量', says: CHILD, short: { main: '父进程', fork: '「创建子进程」', exit: '「终止」' }, but: ['exit(│)', 'lseek(3, │)', 'read(3, │)', 'print(│)'], also: ['if (fork() == 0) ', 'g = │;', 'print(│);', 'wait();', 'lseek(3, │);', 'exit(│);'], asks: [] },
    {
        head: '全局变量',
        says: { 'main{': '主程序', 'f{': '新的线程或子进程', 'start(f);': '产生新的线程或子进程', 'join;': '等待它终止', 'exit(0);': '终止', 'lseek;': '把读写位置移到 ②', 'tell(3)': '读写位置', 'close(3)': '关闭文件的结果', 'close(3);': '关闭文件', 'print("线程");': '断定它是线程', 'print("进程");': '断定它是进程' },
        short: { main: '主程序', f: '新的线程或子进程', start: '「产生新的线程或子进程」', fork: '「创建子进程」', exit: '「终止」' },
        also: ['start(f);', 'if (│) {} else ', 'print("线程");', 'print("进程");', 'close(3);', 'lseek(3, │);'],
        but: ['close(3)', 'lseek(3, │)', 'exit(0);'],
        asks: [],
    },
];

const ringed = (on: boolean, k: number): CSSProperties => (on ? { boxShadow: `inset 0 0 0 1.5px var(--curve-${k}-ink)` } : {});
const box = 'rounded-[8px] px-2 leading-6';

/** From an address to the variable that lies there, over the gap between the two stacks. */
function Points({ from, to, k }: { from: number; to: number; k: number }) {
    const top = Math.min(from, to);
    const h = Math.abs(from - to) * 28 + 24;
    const [a, b] = [from, to].map(row => (row - top) * 28 + 12);
    return (
        <svg viewBox={`0 0 24 ${h}`} className="pointer-events-none justify-self-center" style={{ gridColumn: '1 / 3', gridRow: `${top} / ${Math.max(from, to) + 1}`, width: '1.5rem', height: `${h / 16}rem` }} fill="none" stroke={`var(--curve-${k}-ink)`} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={`M24 ${a}C12 ${a} 14 ${b} 2 ${b}M6.5 ${b - 4.5}L2 ${b}L6.5 ${b + 4.5}`} />
        </svg>
    );
}

function Memory({ f, cells, level, tone }: { f: Frame; cells: readonly Cell[]; level: number; tone?: 'good' | 'bad' }) {
    const one = f.mode === 'thread';
    const names = level === 3 && one ? (['T1', 'T2'] as const) : other(f.mode);
    const file = level > 1;
    /** As many variables as have room, one under another. Without a file there's more: every level is as tall as the others. */
    const room = file ? 2 : 3;
    const all = cells.map((c, i) => ({ ...c, i }));
    const common = all.filter(c => c.of === undefined).slice(0, room - 1);
    /** Those that fit, and always the one that was touched last. */
    const own = (of: 0 | 1) => {
        const list = all.filter(c => c.of === of);
        const most = room - common.length;
        const at = Math.max(0, list.findIndex(c => c.i === f.hit) - most + 1);
        return list.slice(at, at + most);
    };
    const who = HUES[(f.who ?? 0) as 0 | 1];
    const cell = (c: Cell & { i: number }, side: 0 | 1, wide = false, row?: number) => (
        <div
            key={`${c.i}/${side}`}
            className={`${box} flex min-w-0 items-baseline gap-2`}
            style={{
                gridColumn: wide ? '1 / 3' : one ? side + 1 : 1,
                gridRow: row,
                ...ink(c.of === undefined && wide ? undefined : HUES[side]),
                background: c.of === undefined && wide ? 'color-mix(in oklab, var(--text) 8%, var(--bg))' : 'color-mix(in oklab, var(--c) 13%, var(--bg))',
                ...ringed(f.hit === c.i && (one || f.who === side), who),
            }}
        >
            <code className="truncate">{c.name}</code>
            <span className="text-xs whitespace-nowrap text-[var(--text-muted)]">地址 {c.addr}</span>
            <span className="ml-auto font-semibold">{f.mem[side][c.i]}</span>
        </div>
    );
    const head = (side: 0 | 1) => (
        <p key={side} className="flex gap-2 whitespace-nowrap" style={{ gridColumn: one ? side + 1 : 1, gridRow: 1 }}>
            <span className="font-semibold" style={{ color: `var(--curve-${HUES[side]}-ink)` }}>
                {names[side]}
            </span>
            <span className="text-[var(--text-muted)]">{f.over[side] ? (side && level === 2 ? `退出码 ${f.left}` : '已终止') : side && !f.born ? '尚未产生' : ''}</span>
        </p>
    );
    /** Whatever holds an address of the other's leads there. */
    const mine = own(0);
    const theirs = f.born ? own(1) : [];
    const leads = theirs.flatMap((c, i) => {
        const to = c.ptr ? mine.findIndex(x => x.addr === f.mem[1][c.i]) : -1;
        return to < 0 ? [] : [<Points key={`to${c.i}`} from={common.length + i + 2} to={common.length + to + 2} k={HUES[1]} />];
    });
    const grid = 'grid content-start gap-1 px-2 pt-1 pb-2';
    const frame = 'rounded-[12px] border border-[var(--border-strong)]';
    const rows = { gridTemplateRows: `1.5rem repeat(${room}, 1.5rem)${file ? ' 1.5rem' : ''}` };
    const descriptor = (side: 0 | 1, column: string): ReactNode => (
        <div key={`fd${side}`} className={`${box} border border-dashed whitespace-nowrap border-[var(--border-strong)] leading-[1.375rem]`} style={{ gridColumn: column, gridRow: room + 2, ...ringed(f.hit === 'fd' && (one || f.who === side), who) }}>
            {f.open[side] ? <span>描述符 {FD}</span> : f.shut && (one || f.who === side) ? <span>已关闭，得到 -1</span> : <span className="text-[var(--text-muted)]">{FD} 号已关闭</span>}
        </div>
    );
    const line = (side: 0 | 1, left: string) => <i key={side} className="absolute inset-y-0 border-l-[1.5px] border-[var(--text-muted)]" style={{ left, visibility: f.open[side] && (one || !side || (f.born && !f.over[1])) ? undefined : 'hidden' }} />;
    const out = f.out[f.out.length - 1];
    return (
        <div className={`text-[0.8125rem] leading-6 tabular-nums ${file ? '' : 'pb-[7px]'}`}>
            <p className="flex justify-between gap-3 whitespace-nowrap">
                {level === 3 ? (
                    <span className="text-[var(--text-muted)]">这一次产生的是{one ? '线程' : '子进程'}</span>
                ) : (
                    <span className="flex gap-2 text-[var(--text-muted)]">
                        键盘
                        {f.typed.slice(0, 2).map((n, i) => (
                            <span key={n} className="px-1" style={i < f.next ? { color: 'var(--text)', fontWeight: 600, ...(f.hit === 'key' && i === f.next - 1 ? { borderRadius: 6, ...ringed(true, who) } : null) } : undefined}>
                                {n}
                            </span>
                        ))}
                    </span>
                )}
                <span className="flex gap-2">
                    <span className="text-[var(--text-muted)]">屏幕</span>
                    <span className="min-w-8 text-right font-semibold" style={{ color: out && tone ? `var(--${tone === 'bad' ? 'danger' : 'status-positive'})` : undefined }}>
                        {out ? out.v : '–'}
                    </span>
                </span>
            </p>
            {one ? (
                <div className={`${frame} ${grid} grid-cols-2`} style={{ ...rows, ...(level === 1 && { columnGap: '1.5rem' }) }}>
                    {head(0)}
                    {head(1)}
                    {common.map((c, i) => cell(c, 0, true, i + 2))}
                    {[mine, theirs].flatMap((list, side) => list.map((c, i) => cell(c, side as 0 | 1, false, common.length + i + 2)))}
                    {level === 1 && leads}
                    {file && descriptor(0, '1 / 3')}
                </div>
            ) : (
                <div className="grid grid-cols-2 gap-2">
                    {([0, 1] as const).map(side => (
                        <div key={side} className={`${frame} ${grid} min-w-0 grid-cols-1`} style={{ ...rows, borderStyle: side && !f.born ? 'dashed' : undefined }}>
                            {head(side)}
                            {(!side || f.born) && (
                                <>
                                    {[...common, ...own(0), ...(side ? own(1) : [])].slice(0, room).map((c, i) => cell(c, side, false, i + 2))}
                                    {file && descriptor(side, '1')}
                                </>
                            )}
                        </div>
                    ))}
                </div>
            )}
            {file && (
                <>
                    <div className="relative h-2.5">{one ? line(0, '50%') : ([0, 1] as const).map(side => line(side, side ? '75%' : '25%'))}</div>
                    <p className={`${box} flex justify-between gap-2 whitespace-nowrap bg-[var(--surface-muted)] leading-7`} style={ringed(f.hit === 'file', who)}>
                        <span>文件的读写位置</span>
                        <span className="font-semibold">{f.at}</span>
                    </p>
                </>
            )}
        </div>
    );
}

function Play({ level }: { level: number }) {
    const task = LEVELS[level];
    const [code, setCode] = useDraft(String(level), task.start);
    const idle = useMemo(() => rest(level, code), [level, code]);
    // All the orders there are take a while to be tried, so that's done for what is sent, not for every letter.
    const [sent, send] = useState<{ code: string }>();
    const run = useMemo((): Run => (sent ? judge(level, sent.code) : { ...rest(level, ''), won: false, says: '' }), [level, sent]);
    const { frames } = run;
    const reel = useReel(
        frames.length - 1,
        at => (at < 14 ? 800 : 260),
        at => {
            const { hit, born, shut } = frames[at];
            play(born && !frames[at - 1]?.born ? 'place' : hit === 'key' ? 'key' : hit === 'file' ? 'flow' : hit === 'fd' && !shut ? 'unplug' : 'tick');
        },
    );
    const start = useRef(reel.start);
    start.current = reel.start;
    useEffect(() => {
        if (sent) start.current();
    }, [sent]);
    const { over } = reel;
    const f = reel.at === undefined ? idle.frames[0] : frames[reel.at];
    const cells = reel.at === undefined ? idle.cells : run.cells;
    const won = over && run.won;
    const edit = (next: string) => {
        setCode(next);
        reel.clear();
    };
    const go = () => send({ code });
    // A name that both have, or that both processes have a copy of, is nobody's.
    const names = useMemo(() => Object.fromEntries(idle.cells.filter(c => c.of !== undefined && level !== 2 && !idle.cells.some(d => d.name === c.name && d.of !== c.of)).map(c => [c.name, HUES[c.of!]])), [idle, level]);
    const called = f.mode === 'thread' ? ['T1', 'T2'] : ['父', '子'];
    const at = f.lines.flatMap((line, i) => (line && !(run.line && over) ? [{ line, name: called[i], k: HUES[i] }] : [])).sort((a, b) => +(b.name === called[f.who ?? 0]) - +(a.name === called[f.who ?? 0]));
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-x-5 gap-y-3 @min-[36rem]:grid-cols-[20rem_minmax(0,1fr)]">
                <CodePad name="双方执行的程序" value={code} onChange={edit} rows={level < 2 ? 9 : 7} names={names} keys={KEYS[level]} speech={SPEECH[level]} at={at} fault={over ? run.line : undefined} locked={reel.running} onRun={go} />
                <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-2">
                    <dl data-words="" className="flex flex-wrap content-start gap-x-3.5 text-[0.8125rem] leading-5 text-[var(--text-muted)]">
                        {WORDS[level].map(([name, says]) => (
                            <div key={name} className="flex gap-1.5">
                                <dt className="whitespace-nowrap">
                                    <code className="text-[var(--text)]">{name}</code>
                                </dt>
                                <dd>{says}</dd>
                            </div>
                        ))}
                    </dl>
                    <Memory f={f} cells={cells} level={level} tone={over && reel.at === reel.last ? (run.won ? 'good' : 'bad') : undefined} />
                </div>
            </div>
            <Foot won={won} says={over ? run.says : undefined} tone={over ? (won ? 'good' : 'bad') : undefined} hints={task.hints}>
                <RunRow reel={{ ...reel, start: go }}>执行</RunRow>
                <button type="button" data-undo="" className="btn-ghost btn-sm" disabled={code === task.start || reel.running} onClick={() => edit(task.start)}>
                    还原
                </button>
            </Foot>
        </div>
    );
}

export default function ThreadShare() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
