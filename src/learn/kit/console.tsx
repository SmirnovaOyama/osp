import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { play } from '../../lib/sound';
import { plain } from '../lang/parse';
import { ink, type Tone } from './figures';
import { Keys, type PadKey } from './keys';

/* A command line: what was asked and answered stands over the line that's
   being typed. What a command does is the lab's affair; here it's only read. */

/** A line, or one of a table: rows that follow one another stand in columns. */
type Told = string | { text: ReactNode; k?: number; tone?: Tone } | { row: readonly ReactNode[]; k?: number; tone?: Tone };
/** One command, the prompt it was given at, and what came of it. */
export interface Turned {
    prompt?: string;
    ask: string;
    says: readonly Told[];
}

const SIGNS = [...'/.-~*>|&'];

/** A command's words, the quoted ones whole; `>`, `>>`, `<` and `|` are words by themselves. */
export const split = (command: string): string[] => [...plain(command).matchAll(/"([^"]*)"?|'([^']*)'?|>>|[<>|]|[^\s"'<>|]+/g)].map(m => m[1] ?? m[2] ?? m[0]);

/** What all of them begin with. */
const common = (all: readonly string[]) => all.reduce((a, b) => {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return a.slice(0, i);
});

const NUMBER = /^[\d?]+[KMG%]?$/;
function Answer({ says }: { says: readonly Told[] }) {
    const parts: (Exclude<Told, { row: unknown }> | Extract<Told, { row: unknown }>[])[] = [];
    for (const s of says) {
        const last = parts[parts.length - 1];
        if (typeof s === 'string' || !('row' in s)) parts.push(s);
        else if (Array.isArray(last)) last.push(s);
        else parts.push([s]);
    }
    return parts.map((part, i) => {
        if (Array.isArray(part)) {
            const wide = Math.max(...part.map(p => p.row.length));
            return (
                <div key={i} className="console-table" style={{ gridTemplateColumns: `repeat(${wide - 1}, max-content) minmax(0, 1fr)` }}>
                    {part.map((p, j) => (
                        <p key={j} data-k={p.k ? '' : undefined} data-tone={p.tone} style={ink(p.k)}>
                            {p.row.map((cell, c) => (
                                <span key={c} data-number={(c < wide - 1 && typeof cell === 'string' && NUMBER.test(cell)) || undefined}>
                                    {cell}
                                </span>
                            ))}
                        </p>
                    ))}
                </div>
            );
        }
        const line = typeof part === 'string' ? { text: part } : part;
        return (
            <p key={i} data-k={line.k ? '' : undefined} data-tone={line.tone} style={ink(line.k)}>
                {line.text}
            </p>
        );
    });
}

export function Console({
    name,
    title,
    prompt,
    turns,
    onRun,
    rows,
    keys = [],
    names = [],
    locked,
}: {
    name: string;
    title?: ReactNode;
    prompt: string;
    turns: readonly Turned[];
    onRun: (command: string) => void;
    /** How many lines are seen at once: it's as tall as that whatever is in it. */
    rows: number;
    keys?: readonly PadKey[];
    /** What Tab can finish: commands, and the names of what's there now. */
    names?: readonly string[];
    locked?: boolean;
}) {
    const field = useRef<HTMLInputElement>(null);
    const view = useRef<HTMLDivElement>(null);
    const [text, setText] = useState('');
    /** Where the caret is, for keys pressed while nobody types. */
    const [at, setAt] = useState(0);
    const [typing, setTyping] = useState(false);
    /** How many commands back the one shown was taken from. */
    const back = useRef(0);

    useLayoutEffect(() => {
        const el = view.current!;
        el.scrollTop = el.scrollHeight;
    }, [turns.length, text]);
    useLayoutEffect(() => {
        if (document.activeElement === field.current) field.current!.setSelectionRange(at, at);
    }, [text, at]);

    const write = (next: string, caret = next.length) => {
        setText(next);
        setAt(caret);
    };
    const run = () => {
        if (locked || !text.trim()) return;
        play('tick');
        back.current = 0;
        write('');
        onRun(plain(text).trim());
    };
    const recall = (by: number) => {
        const to = Math.min(turns.length, Math.max(0, back.current + by));
        back.current = to;
        write(to ? turns[turns.length - to].ask : '');
    };
    const finish = () => {
        const word = /\S*$/.exec(text.slice(0, at))![0];
        const fit = word ? names.filter(n => n.startsWith(word)) : [];
        if (!fit.length) return false;
        const whole = common(fit) + (fit.length === 1 && !fit[0].endsWith('/') ? ' ' : '');
        write(text.slice(0, at - word.length) + whole + text.slice(at), at - word.length + whole.length);
        return true;
    };
    const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.nativeEvent.isComposing || locked) return;
        if (e.key === 'Enter') run();
        else if (e.key === 'ArrowUp') recall(1);
        else if (e.key === 'ArrowDown') recall(-1);
        else if (e.key === 'Escape') e.currentTarget.blur();
        // With nothing to finish it goes on to the next thing on the page, as everywhere.
        else if (e.key !== 'Tab' || e.shiftKey || !finish()) return;
        e.preventDefault();
    };
    const press = (key: string) => {
        if (key === '\n') return run();
        if (key === '\b') return write(text.slice(0, Math.max(0, at - 1)) + text.slice(at), Math.max(0, at - 1));
        const inside = key.indexOf('│');
        const all = key.replace('│', '');
        write(text.slice(0, at) + all + text.slice(at), at + (inside < 0 ? all.length : inside));
    };

    return (
        <figure className="pad" data-locked={locked || undefined}>
            {title && <figcaption className="lab-label">{title}</figcaption>}
            <div className="pad-view" data-console="" style={{ '--rows': rows } as CSSProperties} onClick={() => !getSelection()?.toString() && field.current?.focus({ preventScroll: true })}>
                <div ref={view} className="pad-scroll scrollbar-hide" role="log" aria-label={name}>
                    {turns.map((t, i) => (
                        <Fragment key={i}>
                            <p>
                                <b>{t.prompt ?? prompt}</b>
                                {/* A phone has no ↑: a command is taken up again by touching it. */}
                                <button
                                    type="button"
                                    tabIndex={-1}
                                    disabled={locked}
                                    onClick={e => {
                                        e.stopPropagation();
                                        play('key');
                                        write(t.ask);
                                    }}
                                >
                                    {t.ask}
                                </button>
                            </p>
                            <Answer says={t.says} />
                        </Fragment>
                    ))}
                    <label className="console-now">
                        <b>{prompt}</b>
                        <span>
                            <input
                                ref={field}
                                className="figure-input"
                                aria-label={`${name}的命令`}
                                value={text}
                                readOnly={locked}
                                spellCheck={false}
                                autoCapitalize="off"
                                autoCorrect="off"
                                autoComplete="off"
                                enterKeyHint="go"
                                onChange={e => write(e.currentTarget.value, e.currentTarget.selectionStart ?? undefined)}
                                onSelect={e => setAt(e.currentTarget.selectionEnd ?? text.length)}
                                onFocus={() => setTyping(true)}
                                onBlur={() => setTyping(false)}
                                onKeyDown={onKeyDown}
                            />
                            {!typing && !locked && (
                                <span aria-hidden="true">
                                    {text.slice(0, at)}
                                    <i className="pad-caret" />
                                </span>
                            )}
                        </span>
                    </label>
                </div>
            </div>
            <Keys keys={keys} signs={SIGNS} press={press} locked={locked} />
        </figure>
    );
}
