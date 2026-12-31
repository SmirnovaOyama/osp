import { createContext, Fragment, useContext, type ReactNode, type Ref } from 'react';
import type { BitsBlock, Block, DiskBlock, FramesBlock, GanttBlock, TableBlock } from '../data/types';
import { runBits, runDisk, runFrames, runGantt, useFigure } from '../motion/figures';
import { Retry } from './icons';
import { Tex } from './Tex';

/* A question's words and figures (data/types.ts), drawn as Journal draws its
   own: hairlines between rows, thin lines, names in their curve's ink. */

/** What pressing a term in the text does, and which one is open. */
export const Terms = createContext<{ open: string | null; press: (term: string, says: string) => void } | null>(null);

/** How a bit of code in the text is drawn, where it isn't to be seen as code; `plain`, as nothing but its words. */
export const Coded = createContext<((code: string, plain?: boolean) => ReactNode | undefined) | null>(null);

/** The number a line of the reader's program goes by, where the program isn't seen as lines of text. */
export const Lines = createContext<((line: number) => number | undefined) | null>(null);

const MARKS = /`([^`]+)`|\*\*([^*]+)\*\*|\[\[([^|\]]+)\|((?:[^\]]|\](?!\]))+)\]\]|\$\$([^$]+)\$\$|\$([^$]+)\$/g;

/** A term is a button, and at either side of a button a browser may begin a new line, whatever stands there:
 *  the marks that can't end a line, and those that can't begin one, are kept with it. */
const OPENS = /[「『（《]+$/;
const SHUTS = /^[，。；：、？！…」』）》]+/;

/** A number stays on the line of its unit. */
const whole = (words: string) => words.replace(/(\d) (?=[A-Za-z%])/g, '$1\u00a0');

/** Text with its marks: `code`, **bold**, a formula in LaTeX ($…$, or $$…$$ on a line of its own), [[term|what it means]]. */
export function Rich({ text }: { text: string }) {
    const terms = useContext(Terms);
    const coded = useContext(Coded);
    const lines = useContext(Lines);
    const words = (t: string) => whole(lines ? t.replace(/第 (\d+) 行/g, (_, n) => `第 ${lines(Number(n)) || n} 行`) : t);
    const out: ReactNode[] = [];
    let at = 0;
    for (const m of text.matchAll(MARKS)) {
        const said = m[1] === undefined ? undefined : coded?.(m[1]);
        const pressed = terms && m[3] !== undefined;
        const opens = pressed ? OPENS.exec(text.slice(at, m.index))?.[0] ?? '' : '';
        const to = m.index - opens.length;
        // Code stands apart from Chinese by a space, and words don't.
        if (to > at) out.push(words(said ? text.slice(at, to).replace(/ $/, '') : text.slice(at, to)));
        if (said) {
            out.push(<Fragment key={m.index}>{said}</Fragment>);
            at = m.index + m[0].length;
            if (text[at] === ' ') at++;
            continue;
        }
        if (m[1] !== undefined) out.push(<code key={m.index}>{m[1]}</code>);
        else if (m[2] !== undefined) out.push(<strong key={m.index}><Rich text={m[2]} /></strong>);
        else if (m[5] !== undefined) out.push(<Tex key={m.index} src={m[5]} block />);
        else if (m[6] !== undefined) out.push(<Tex key={m.index} src={m[6]} />);
        else if (!pressed) out.push(<strong key={m.index}>{m[3]}</strong>);
        at = m.index + m[0].length;
        if (pressed) {
            const shuts = SHUTS.exec(text.slice(at))?.[0] ?? '';
            out.push(
                <span key={m.index} className="whitespace-nowrap">
                    {opens}
                    <button type="button" className="term" aria-expanded={terms.open === m[3]} onClick={() => terms.press(m[3], m[4])}>
                        {m[3]}
                    </button>
                    {shuts}
                </span>,
            );
            at += shuts.length;
        }
    }
    if (at < text.length) out.push(words(text.slice(at)));
    return <>{out}</>;
}

export function Blocks({ blocks }: { blocks: Block[] }) {
    return (
        <>
            {blocks.map((b, i) => (
                <BlockView key={i} block={b} />
            ))}
        </>
    );
}

export function BlockView({ block: b }: { block: Block }) {
    if (typeof b === 'string')
        return (
            <p>
                <Rich text={b} />
            </p>
        );
    if ('list' in b)
        return (
            <dl className="q-list">
                {b.list.map(([mark, text]) => (
                    <div key={mark}>
                        <dt>{mark}</dt>
                        <dd>
                            <Rich text={text} />
                        </dd>
                    </div>
                ))}
            </dl>
        );
    if ('code' in b) return <Code code={b.code} title={b.title} />;
    if ('codes' in b)
        return (
            <div className="@container">
                <div className="grid gap-2.5 @min-[34rem]:grid-cols-2">
                    {b.codes.map(c => (
                        <Code key={c.title} {...c} />
                    ))}
                </div>
            </div>
        );
    if ('table' in b) return <Table {...b.table} />;
    if ('gantt' in b) return <Gantt {...b.gantt} />;
    if ('disk' in b) return <Disk {...b.disk} />;
    if ('frames' in b) return <Frames {...b.frames} />;
    return <Bits {...b.bits} />;
}

const Caption = ({ children }: { children?: ReactNode }) => (children ? <figcaption className="q-caption">{typeof children === 'string' ? <Rich text={children} /> : children}</figcaption> : null);

/** A figure's foot: what it says, and what runs it again. */
const Foot = ({ children, again }: { children?: ReactNode; again?: () => void }) =>
    children || again ? (
        <figcaption className="q-caption q-foot">
            <span>{typeof children === 'string' ? <Rich text={children} /> : children}</span>
            {again && (
                <button type="button" className="q-again tap-target" aria-label="重放" title="重放" onClick={again}>
                    <Retry size={16} />
                </button>
            )}
        </figcaption>
    ) : null;

const Code = ({ code, title }: { code: string; title?: string }) => (
    <figure className="min-w-0">
        {title && <figcaption className="q-caption !mt-0 mb-1.5">{title}</figcaption>}
        <pre className="q-code">
            <code>{code}</code>
        </pre>
    </figure>
);

const cell = (v: string | number) => (typeof v === 'string' ? <Rich text={v} /> : v);

/** A cell of words, which may take a second line; figures and code stay on one. */
const wordy = (v: string | number) => typeof v === 'string' && (v.length > 9 || (v.match(/[\u4e00-\u9fff]/g)?.length ?? 0) > 6);

function Table({ head, rows, caption, mark }: TableBlock) {
    // One long cell lets its whole column give way: a single short neighbour
    // held to one line would push the last column off a phone.
    const long = head.map((_, k) => rows.some(r => wordy(r[k])));
    return (
        <figure>
            <div className="q-scroll">
                <table className="q-table">
                    <thead>
                        <tr>
                            {head.map((h, k) => (
                                <th key={h} scope="col" data-long={long[k] || undefined}>
                                    <Rich text={h} />
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((r, i) => (
                            <tr key={i} data-mark={mark?.includes(i) || undefined}>
                                {r.map((v, k) => (
                                    <td key={k} data-long={long[k] || undefined}>
                                        {cell(v)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <Caption>{caption}</Caption>
        </figure>
    );
}

/** A name that isn't anyone's turn: the system's own time. */
const OWN = '调度';

function Gantt({ lanes, end, unit, caption }: GanttBlock) {
    const { ref, again } = useFigure(runGantt);
    const who = [...new Set(lanes.flatMap(l => l.bars.map(b => b[2])))].filter(w => w !== OWN).sort();
    const pct = (t: number) => `${(t / end) * 100}%`;
    // Times that would run into one another go on two lines.
    const rows: number[][] = [[], []];
    for (const t of [...new Set([0, ...lanes.flatMap(l => l.bars.flatMap(b => [b[0], b[1]]))])].sort((a, b) => a - b)) {
        const free = rows.find(r => !r.length || (t - r[r.length - 1]) / end >= 0.065);
        free?.push(t);
    }
    return (
        <figure ref={ref as Ref<HTMLElement>} data-end={end}>
            <div className="q-gantt" role="img" aria-label={lanes.map(l => `${l.name}：${l.bars.map(([a, b, w]) => `${w} 从 ${a} 到 ${b}`).join('，')}`).join('；')}>
                <div className="q-clock-area" style={{ gridArea: `1 / 1 / span ${lanes.length} / 2` }}>
                    <i className="q-clock" />
                </div>
                {lanes.map((l, row) => (
                    <div key={l.name} className="q-lane" style={{ gridArea: `${row + 1} / 1` }}>
                        <span className="q-lane-name">{l.name}</span>
                        <div className="q-track">
                            {l.bars.map(([a, b, w]) => {
                                const k = who.indexOf(w) + 1;
                                return (
                                    <span
                                        key={a}
                                        className="q-bar"
                                        data-from={a}
                                        data-to={b}
                                        style={{ left: pct(a), width: pct(b - a), ...(k ? { '--c': `var(--curve-${k})`, '--c-ink': `var(--curve-${k}-ink)` } : {}) } as React.CSSProperties}
                                    >
                                        {(b - a) / end > 0.035 && w}
                                    </span>
                                );
                            })}
                        </div>
                    </div>
                ))}
                {rows.map(
                    (r, i) =>
                        r.length > 0 && (
                            <div key={i} className="q-lane q-ticks" style={{ gridArea: `${lanes.length + 1 + i} / 1` }}>
                                <span className="q-lane-name">{i === 0 ? unit : ''}</span>
                                <div className="q-track">
                                    {r.map(t => (
                                        <span key={t} data-at={t} style={{ left: pct(t) }}>
                                            {t}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        ),
                )}
            </div>
            <Foot again={again}>{caption}</Foot>
        </figure>
    );
}

/** Where a stop's number goes, clear of the lines in and out of it: outside a
 *  turn, and beside a line that carries on, above or below it. */
function labelAt(path: number[], i: number) {
    const right = (j: number) => (j < 0 || j >= path.length ? null : path[j] > path[i]);
    const [before, after] = [right(i - 1), right(i + 1)];
    if (before === null || after === null || before === after) return (before ?? after) ? 'left' : 'right';
    return before ? 'below' : 'above';
}

function Disk({ path, max, jump = [], edge = [], caption }: DiskBlock) {
    const { ref, again } = useFigure(runDisk);
    const ROW = 24;
    const height = (path.length - 1) * ROW;
    const x = (t: number) => (t / max) * 100;
    return (
        <figure ref={ref as Ref<HTMLElement>}>
            <div className="q-disk" role="img" aria-label={`磁头依次经过 ${path.join('、')} 号磁道`}>
                <div className="q-disk-axis">
                    <span>0</span>
                    <span>磁道号</span>
                    <span>{max}</span>
                </div>
                <div className="q-disk-plot" style={{ height }}>
                    <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
                        {path.slice(1).map((t, i) => (
                            <line key={i} x1={x(path[i])} y1={i * ROW} x2={x(t)} y2={(i + 1) * ROW} vectorEffect="non-scaling-stroke" strokeDasharray={jump.includes(i) ? '5 4' : undefined} />
                        ))}
                    </svg>
                    {path.map((t, i) => (
                        <span key={i} className="q-disk-stop" data-track={t} data-at={labelAt(path, i)} style={{ left: `${x(t)}%`, top: i * ROW }}>
                            <i />
                            <b>
                                {t}
                                {i === 0 && <small> 起点</small>}
                                {edge.includes(i) && <small> 边缘</small>}
                            </b>
                        </span>
                    ))}
                    <i className="q-disk-head" />
                </div>
            </div>
            <Foot again={again}>{caption ?? (jump.length ? '虚线表示磁头直接返回，磁头在途中不提供服务。' : undefined)}</Foot>
        </figure>
    );
}

function Frames({ refs, frames, fault, swap, caption }: FramesBlock) {
    const { ref, again } = useFigure(runFrames);
    const size = Math.max(...frames.map(f => f.length));
    return (
        <figure ref={ref as Ref<HTMLElement>}>
            <div className="q-scroll">
                <table className="q-table q-frames">
                    <thead>
                        <tr>
                            <th scope="row">访问</th>
                            {refs.map((r, i) => (
                                <th key={i} scope="col" data-ref={i}>
                                    {r}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {Array.from({ length: size }, (_, k) => (
                            <tr key={k}>
                                <th scope="row">页框 {k + 1}</th>
                                {frames.map((f, i) => (
                                    <td key={i} data-ref={i} data-new={(fault[i] && f[k] === refs[i]) || undefined}>
                                        {f[k] ?? ''}
                                    </td>
                                ))}
                            </tr>
                        ))}
                        <tr>
                            <th scope="row">结果</th>
                            {fault.map((miss, i) => (
                                <td key={i} data-ref={i} data-swap={swap?.[i] || undefined}>
                                    {swap?.[i] ? '换' : miss ? '缺' : '中'}
                                </td>
                            ))}
                        </tr>
                    </tbody>
                </table>
            </div>
            <Foot again={again}>{caption ?? '「中」表示命中；「缺」表示系统把所缺的页装入空闲页框；「换」表示系统先换出一页，再装入所缺的页。'}</Foot>
        </figure>
    );
}

function Bits({ fields, caption }: BitsBlock) {
    const { ref, again } = useFigure(runBits);
    return (
        <figure ref={ref as Ref<HTMLElement>}>
            <div className="q-bits">
                {fields.map((f, i) => (
                    <div key={f.name} style={{ flexGrow: f.bits ?? 1, '--c-ink': `var(--curve-${i + 1}-ink)` } as React.CSSProperties}>
                        <span>{f.name}</span>
                        {f.value && <code>{f.value}</code>}
                        {f.bits && <small>{f.bits} 位</small>}
                    </div>
                ))}
            </div>
            <Foot again={again}>{caption}</Foot>
        </figure>
    );
}
