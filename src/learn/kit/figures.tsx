import { useRef, type CSSProperties, type ReactNode } from 'react';
import { Odometer } from '../../components/Odometer';
import { Rich } from '../../components/Rich';
import { useFlip } from './flip';
import { rem } from './size';

/* What labs are drawn with. Whoever is on them wears a colour of their own,
   `k`, from 1 to 10, the same everywhere in the lab: a process, a page, a
   file. A `tone` says how something stands instead: good, bad, on (where the
   eye should be), quiet. */

export type Tone = 'good' | 'bad' | 'on' | 'quiet';

/** Colour `k` as the two a figure needs: for shapes, and for words. */
export const ink = (k?: number): CSSProperties => {
    if (!k) return {};
    const n = ((k - 1) % 10) + 1;
    return { '--c': `var(--curve-${n})`, '--c-ink': `var(--curve-${n}-ink)` } as CSSProperties;
};

/** Someone, by name: P1, 页 3, a car. `flip` is its name for moving about (Board). */
export function Tok({ children, k, tone, flip, big, on, onClick, label }: { children: ReactNode; k?: number; tone?: Tone; flip?: string; big?: boolean; /** Picked out from the others. */ on?: boolean; onClick?: () => void; label?: string }) {
    const rest = { className: 'tok', 'data-tone': tone, 'data-flip': flip, 'data-big': big || undefined, 'data-on': on || undefined, style: ink(k), 'aria-label': label };
    return onClick ? (
        <button type="button" {...rest} aria-pressed={on} onClick={onClick}>
            {children}
        </button>
    ) : (
        <span {...rest}>{children}</span>
    );
}

/** A ground on which toks change places: one that's in another spot when it's
 *  drawn again goes there. Every tok on it needs its own `flip`. */
export function Board({ children, className = '', style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
    const box = useFlip();
    return (
        <div ref={box} className={className} style={style}>
            {children}
        </div>
    );
}

/** A named place with toks in it, in a row: a ready queue, a CPU, a buffer.
 *  It keeps its height, empty or not; give it `lines` when there can be more
 *  toks than go in one row on a phone. */
export function Queue({ name, children, note, tone, k, lines = 1, onClick }: { name: ReactNode; children?: ReactNode; note?: ReactNode; tone?: Tone; k?: number; lines?: number; onClick?: () => void }) {
    const inside = (
        <>
            <span className="queue-name">{name}</span>
            <span className="queue-in" style={lines > 1 ? { minHeight: `${lines * 1.75 + (lines - 1) * 0.375}rem` } : undefined}>
                {children}
            </span>
            {note !== undefined && <span className="queue-note">{note}</span>}
        </>
    );
    return onClick ? (
        <button type="button" className="queue" data-tone={tone} style={ink(k)} onClick={onClick}>
            {inside}
        </button>
    ) : (
        <div className="queue" data-tone={tone} style={ink(k)}>
            {inside}
        </div>
    );
}

export interface Turn {
    from: number;
    to: number;
    who?: string;
    k?: number;
    tone?: Tone;
    /** Only a thin line: come, and waiting for its turn. */
    wait?: boolean;
}

/** Who had what, when: a lane each, a bar a turn. With `now`, nothing after it
 *  has happened yet, and a line stands there. */
export function Lanes({ lanes, end, now, unit = '', ticks, marks = [], nameWidth = '3rem' }: { lanes: { name: string; bars: Turn[]; k?: number }[]; end: number; now?: number; unit?: string; /** Times to write under it; by default, where bars begin and end. */ ticks?: number[]; /** Moments to point out: an arrival, a deadline. */ marks?: { at: number; lane: number; name?: string; k?: number; tone?: Tone }[]; nameWidth?: string }) {
    const pct = (t: number) => `${(Math.min(end, Math.max(0, t)) / end) * 100}%`;
    const till = now ?? end;
    const times = ticks ?? [...new Set([0, ...lanes.flatMap(l => l.bars.flatMap(b => [b.from, b.to]))])].filter(t => t <= till).sort((a, b) => a - b);
    // Times that would run into one another go on two lines.
    const rows: number[][] = [[], []];
    for (const t of times) rows.find(r => !r.length || (t - r[r.length - 1]) / end >= 0.075)?.push(t);
    return (
        <div className="lanes" style={{ '--lane-name': nameWidth } as CSSProperties} role="img" aria-label={lanes.map(l => `${l.name}：${l.bars.filter(b => b.from < till).map(b => `${b.who ?? (b.wait ? '等待' : '占用')} 从 ${b.from} 到 ${Math.min(b.to, till)}`).join('，') || '空闲'}`).join('；')}>
            <div className="lane-rows">
                {lanes.map((l, i) => (
                    <div key={l.name} className="lane">
                        <span className="lane-name" style={ink(l.k)} data-k={l.k ? '' : undefined}>
                            {l.name}
                        </span>
                        <div className="lane-track">
                            {l.bars.map((b, n) => (
                                <span key={n} className="lane-bar" data-tone={b.tone} data-gone={b.from >= till || undefined} data-wait={b.wait || undefined} style={{ left: pct(b.from), width: `${(Math.max(0, Math.min(b.to, till) - b.from) / end) * 100}%`, ...ink(b.k) }}>
                                    {!b.wait && (Math.min(b.to, till) - b.from) / end > 0.045 && b.who}
                                </span>
                            ))}
                            {marks
                                .filter(m => m.lane === i)
                                .map((m, n) => (
                                    <span key={`m${n}`} className="lane-mark" data-tone={m.tone} style={{ left: pct(m.at), ...ink(m.k) }} title={m.name}>
                                        {m.name && <small>{m.name}</small>}
                                    </span>
                                ))}
                        </div>
                    </div>
                ))}
                {now !== undefined && (
                    <div className="lane-now" aria-hidden="true">
                        <i style={{ left: pct(now) }} />
                    </div>
                )}
            </div>
            <div className="lane-times" aria-hidden="true">
                {(now === undefined && !rows[1].length ? rows.slice(0, 1) : rows).map((r, i) => (
                    <div key={i} className="lane">
                        <span className="lane-name">{i === 0 ? unit : ''}</span>
                        <div className="lane-track">
                            {r.map(t => (
                                <span key={t} style={{ left: pct(t) }}>
                                    {t}
                                </span>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

export interface CellItem {
    label?: ReactNode;
    /** A second line, smaller. */
    sub?: ReactNode;
    k?: number;
    tone?: Tone;
    /** Its name for a screen reader, when its label isn't enough. */
    says?: string;
}

/** Boxes in a grid: page frames, blocks of a disk, a bitmap, a stack. */
export function Cells({ items, cols, min, h = 36, onPick, picked, label }: { items: CellItem[]; /** How many across; or let `min` decide. */ cols?: number; /** The least width of one, e.g. '2.5rem': as many across as fit. */ min?: string; h?: number; onPick?: (i: number) => void; picked?: number | readonly number[]; label?: string }) {
    const chosen = picked === undefined ? [] : typeof picked === 'number' ? [picked] : picked;
    return (
        <div className="cells" role="group" aria-label={label} style={{ gridTemplateColumns: cols ? `repeat(${cols}, minmax(0, 1fr))` : `repeat(auto-fill, minmax(${min ?? '2.5rem'}, 1fr))` }}>
            {items.map((c, i) => {
                const rest = { className: 'cell', 'data-tone': c.tone, 'data-k': c.k ? '' : undefined, 'data-on': chosen.includes(i) || undefined, style: { minHeight: h, ...ink(c.k) }, 'aria-label': c.says };
                const inside = (
                    <>
                        <span>{c.label}</span>
                        {c.sub !== undefined && <small>{c.sub}</small>}
                    </>
                );
                return onPick ? (
                    <button key={i} type="button" {...rest} aria-pressed={chosen.includes(i)} onClick={() => onPick(i)}>
                        {inside}
                    </button>
                ) : (
                    <span key={i} {...rest}>
                        {inside}
                    </span>
                );
            })}
        </div>
    );
}

export interface Seg {
    id: string | number;
    from: number;
    len: number;
    name?: ReactNode;
    sub?: ReactNode;
    k?: number;
    tone?: Tone;
}

/** Memory from its first address at the top to its last at the foot, what's in
 *  it drawn as big as it is. A piece that moves or grows slides there. */
export function MemMap({ size, segs, h = 320, unit = '', onPick, picked, base = 0, format = String }: { size: number; segs: Seg[]; h?: number; unit?: string; onPick?: (id: Seg['id']) => void; picked?: Seg['id']; base?: number; /** How to write an address. */ format?: (at: number) => string }) {
    const y = (a: number) => ((a - base) / size) * h;
    // An address is written where it doesn't run into the one above it.
    let above = -Infinity;
    const at = [...new Set([...segs.flatMap(s => [s.from, s.from + s.len]), base])]
        .sort((a, b) => a - b)
        .filter(a => {
            const ok = y(a) - above >= 17 && (a === base + size || y(base + size) - y(a) >= 17);
            if (ok) above = y(a);
            return ok;
        });
    if (at[at.length - 1] !== base + size) at.push(base + size);
    return (
        <div className="mem" style={{ height: rem(h) }}>
            <div className="mem-at" aria-hidden="true">
                {at.map(a => (
                    <span key={a} style={{ top: rem(y(a)) }}>
                        {format(a)}
                        {unit && ` ${unit}`}
                    </span>
                ))}
            </div>
            <div className="mem-bar">
                {segs.map(s => {
                    const tall = y(base + s.len);
                    const rest = { className: 'mem-seg', 'data-tone': s.tone, 'data-k': s.k ? '' : undefined, 'data-on': picked === s.id || undefined, style: { top: rem(y(s.from)), height: rem(tall), ...ink(s.k) } };
                    const inside = tall >= 18 && (
                        <>
                            <span>{s.name}</span>
                            {s.sub !== undefined && <small>{s.sub}</small>}
                        </>
                    );
                    return onPick ? (
                        <button key={s.id} type="button" {...rest} aria-pressed={picked === s.id} onClick={() => onPick(s.id)}>
                            {inside}
                        </button>
                    ) : (
                        <span key={s.id} {...rest}>
                            {inside}
                        </span>
                    );
                })}
            </div>
        </div>
    );
}

/** Numbers that come of it, each under its name. */
export function Stats({ items, cols }: { /** How many across, when they're all short; or as many as fit. */ cols?: number; items: { name: string; value: number | string; decimals?: number; unit?: string; tone?: Tone; k?: number }[] }) {
    return (
        <dl className="stats" style={cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } : undefined}>
            {items.map(s => (
                <div key={s.name} data-tone={s.tone} style={ink(s.k)}>
                    <dt>{s.name}</dt>
                    <dd>
                        {typeof s.value === 'number' && Number.isFinite(s.value) ? <Odometer value={s.value} decimals={s.decimals ?? 0} places={String(Math.round(Math.abs(s.value) * 10 ** (s.decimals ?? 0))).length} /> : <span>{typeof s.value === 'number' ? '–' : s.value}</span>}
                        {s.unit && <small>{s.unit}</small>}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/** Thin bars one under another, to compare: a name, how long it is, the number. */
export function Bars({ items, max, unit, decimals = 0 }: { items: { name: string; value: number; k?: number; tone?: Tone }[]; /** What a whole bar stands for; by default the longest of them. */ max?: number; unit?: string; decimals?: number }) {
    const most = max ?? Math.max(1e-9, ...items.map(i => i.value).filter(Number.isFinite));
    return (
        <dl className="bars">
            {items.map(i => (
                <div key={i.name} data-tone={i.tone} data-k={i.k ? '' : undefined} style={ink(i.k)}>
                    <dt>{i.name}</dt>
                    <dd aria-hidden="true">
                        <i style={{ width: `${Number.isFinite(i.value) ? Math.min(100, Math.max(0, (i.value / most) * 100)) : 0}%` }} />
                    </dd>
                    <dd className="bars-value">
                        {Number.isFinite(i.value) ? <Odometer value={i.value} decimals={decimals} places={String(Math.round(Math.abs(i.value) * 10 ** decimals)).length} /> : '–'}
                        {unit && <small>{unit}</small>}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

export interface TableRow {
    cells: ReactNode[];
    /** Whose row it is: its first cell wears the colour. */
    k?: number;
    tone?: Tone;
    /** The one in play. */
    on?: boolean;
}

/** Rows and columns: a page table, who holds what and who still needs what.
 *  A cell may hold a Stepper or a field as well as words. */
export function Table({ head, rows, onRow, dense, label }: { head: ReactNode[]; rows: TableRow[]; /** Pressing a row. */ onRow?: (i: number) => void; /** Narrower columns, for matrices. */ dense?: boolean; label?: string }) {
    const put = (c: ReactNode) => (typeof c === 'string' ? <Rich text={c} /> : c);
    return (
        <div className="q-scroll">
            <table className="q-table lab-table" data-dense={dense || undefined} aria-label={label}>
                <thead>
                    <tr>
                        {head.map((h, i) => (
                            <th key={i} scope="col">
                                {put(h)}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r, i) => (
                        <tr key={i} data-on={r.on || undefined} data-tone={r.tone} data-k={r.k ? '' : undefined} data-press={onRow ? '' : undefined} style={ink(r.k)} onClick={onRow && (() => onRow(i))}>
                            {r.cells.map((c, n) => (
                                <td key={n}>{n === 0 && onRow ? <button type="button">{put(c)}</button> : put(c)}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

/** What has happened, the latest first, in a space that keeps its height. */
export function Log({ lines, rows = 4 }: { lines: readonly ReactNode[]; rows?: number }) {
    const count = lines.length;
    return (
        <ol className="lab-log scrollbar-hide" style={{ '--rows': rows } as CSSProperties} aria-live="polite" tabIndex={count > rows ? 0 : undefined}>
            {lines
                .map((text, i) => (
                    <li key={i} data-new={i === count - 1 || undefined}>
                        {typeof text === 'string' ? <Rich text={text} /> : text}
                    </li>
                ))
                .reverse()}
        </ol>
    );
}

/** Code with whoever is at a line standing beside it, by name. Lines count from 0. */
export function Code({ lines, at = [], title, dim, onLine }: { lines: readonly string[]; at?: { line: number; name: string; k?: number; tone?: Tone }[]; title?: string; /** Lines out of play. */ dim?: (line: number) => boolean; onLine?: (line: number) => void }) {
    const box = useFlip();
    const id = useRef(`c${Math.round(Math.random() * 1e9)}`);
    return (
        <figure className="min-w-0">
            {title && <figcaption className="lab-label">{title}</figcaption>}
            <div ref={box} className="code scrollbar-hide" data-who={at.length ? '' : undefined}>
                {lines.map((text, i) => {
                    const here = at.filter(a => a.line === i);
                    const Tag = onLine ? 'button' : 'div';
                    return (
                        <Tag key={i} {...(onLine ? { type: 'button' as const, onClick: () => onLine(i) } : null)} className="code-line" data-here={here.length || undefined} data-dim={dim?.(i) || undefined} style={here.length === 1 ? ink(here[0].k) : undefined} data-tone={here.length === 1 ? here[0].tone : undefined}>
                            <span className="code-who">
                                {here.map(a => (
                                    <Tok key={a.name} k={a.k} tone={a.tone} flip={`${id.current}${a.name}`}>
                                        {a.name}
                                    </Tok>
                                ))}
                            </span>
                            <code>{text || ' '}</code>
                        </Tag>
                    );
                })}
            </div>
        </figure>
    );
}
