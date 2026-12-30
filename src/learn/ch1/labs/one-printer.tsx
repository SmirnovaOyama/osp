import { useState } from 'react';
import { Board, Note, Segmented, Stats, Tok, ink, useGoal, useTicker } from '../../kit';
import { DOCS, PAGE, doing, mixed, over, press, readable, serve, sheets, start, type Doing, type Line, type Way } from './one-printer.sim';

/* The document is the button: a press sends its next line off, and the line
   itself goes to the paper, or to disk. The paper comes up out of the printer
   a line at a time. */

const ROW = 22;
const DOES: Record<Way, Record<Doing, string>> = {
    bare: { ask: '', line: '打印一行', free: '', wait: '', done: '打印完毕' },
    lock: { ask: '申请打印机', line: '打印一行', free: '释放打印机', wait: '正在等待', done: '使用完毕' },
    spool: { ask: '', line: '写入一行', free: '', wait: '', done: '执行其他工作' },
};
const BETWEEN: Record<Way, string> = { bare: '进程直接使用打印机', lock: '等待队列', spool: '磁盘' };

const Words = ({ line }: { line: Line }) => (
    <span className="w-max text-sm leading-[1.375rem] whitespace-nowrap text-[var(--c-ink)]" style={ink(line.who + 1)} data-flip={`${line.who}.${line.n}`}>
        {DOCS[line.who].lines[line.n]}
    </span>
);

export default function OnePrinter() {
    const [s, setS] = useState(() => start('bare'));
    useTicker(s.files.length > 0, 520, () => setS(serve));
    const done = over(s);
    const torn = sheets(s).some(x => x.length === PAGE && mixed(x));
    useGoal(0, s.way === 'bare' && torn);
    useGoal(1, s.way === 'lock' && done && s.waited.some(n => n > 0));
    useGoal(2, s.way === 'spool' && done && s.together);

    const tok = (who: number) => (
        <Tok key={who} k={who + 1} flip={`p${who}`}>
            {who < 2 ? DOCS[who].name : '丙'}
        </Tok>
    );
    const printed = (who: number) => s.printed.filter(l => l.who === who).length;
    const pages = sheets(s);
    return (
        <>
            <div className="flex items-center justify-between gap-2">
                <Segmented
                    aria-label="使用打印机的方式"
                    options={[
                        { id: 'bare', label: '不申请' },
                        { id: 'lock', label: '先申请' },
                        { id: 'spool', label: '先存盘' },
                    ]}
                    value={s.way}
                    onChange={way => setS(start(way))}
                />
                <button type="button" className="btn-secondary btn-sm" disabled={!s.said} onClick={() => setS(start(s.way))}>
                    重置
                </button>
            </div>
            <Board className="grid gap-3 @min-[30rem]:grid-cols-2 @min-[30rem]:gap-5">
                <div className="grid gap-3">
                    <div className="grid grid-cols-2 gap-3">
                        {DOCS.map((d, who) => {
                            const does = doing(s, who);
                            const home = s.holder !== who && s.outside !== who;
                            return (
                                <button
                                    key={d.name}
                                    type="button"
                                    className="job"
                                    style={{ ...ink(who + 1), display: 'block', padding: '0.625rem 0.75rem' }}
                                    disabled={does === 'wait' || does === 'done'}
                                    aria-label={`${d.name}，${d.about}，${DOES[s.way][does]}`}
                                    onClick={() => setS(press(s, who))}
                                >
                                    <span className="flex h-7 items-center gap-2 text-sm font-semibold">
                                        <span className="w-8">{home && tok(who)}</span>
                                        {d.about}
                                    </span>
                                    <span className="my-1.5 block" style={{ height: PAGE * ROW }}>
                                        {d.lines.map((_, n) => (
                                            <span key={n} className="block h-5.5">
                                                {n >= s.wrote[who] && <Words line={{ who, n }} />}
                                            </span>
                                        ))}
                                    </span>
                                    <span className="block text-xs font-medium text-[var(--text-muted)]">{DOES[s.way][does]}</span>
                                </button>
                            );
                        })}
                    </div>
                    <div className={`flex h-18 flex-col justify-center rounded-[12px] px-3 ${s.way === 'bare' ? 'items-center' : 'bg-[var(--surface-muted)]'}`}>
                        <p className="text-xs leading-5 text-[var(--text-muted)]">{BETWEEN[s.way]}</p>
                        {s.way === 'lock' && <div className="flex h-10 items-center justify-end">{s.outside !== undefined && tok(s.outside)}</div>}
                        {s.way === 'spool' && (
                            <div className="grid grid-cols-2 gap-3">
                                {DOCS.map((d, who) => (
                                    <span key={d.name} className="grid grid-cols-2">
                                        {d.lines.map((_, n) => (
                                            <span key={n} className="h-5.5">
                                                {n < s.wrote[who] && n >= printed(who) && <Words line={{ who, n }} />}
                                            </span>
                                        ))}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
                <div className="flex flex-col justify-end">
                    <div className="relative grid grid-cols-2 gap-3 px-3" style={{ height: PAGE * ROW + 12 }}>
                        {[0, 1].map(side => {
                            // The sheet being printed is on the right; the one before it has been cut off and put aside.
                            const no = pages.length - 2 + side;
                            const page = pages[no];
                            if (!page) return <span key={side} />;
                            const bad = mixed(page);
                            return (
                                <div key={side} className="relative">
                                    <span
                                        data-flip={`sheet${no}`}
                                        className="absolute inset-x-0 bottom-0 rounded-t-[8px] border border-b-0 bg-[var(--surface)]"
                                        style={{ height: page.length * ROW + 12, borderColor: bad ? 'var(--danger)' : 'var(--border-strong)' }}
                                    />
                                    <div className="absolute inset-x-3 bottom-1 grid">
                                        {page.map(l => (
                                            <Words key={`${l.who}.${l.n}`} line={l} />
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    <div className="relative z-1 flex h-10 items-center justify-between rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm">
                        打印机
                        {s.way === 'spool' ? tok(2) : s.holder !== undefined && tok(s.holder)}
                    </div>
                </div>
            </Board>
            <Note lines={3} tone={s.tone}>
                {s.said}
            </Note>
            <Stats
                cols={3}
                items={[
                    { name: '甲等待', value: s.waited[0], unit: '步' },
                    { name: '乙等待', value: s.waited[1], unit: '步' },
                    { name: '可读文档', value: readable(s), unit: '份', tone: done ? (readable(s) === 2 ? 'good' : 'bad') : undefined },
                ]}
            />
        </>
    );
}
