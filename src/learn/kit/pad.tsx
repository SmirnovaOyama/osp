import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { Rich } from '../../components/Rich';
import { plain, unclosed, WORDS } from '../lang/parse';
import { numberedLines } from '../lang/pieces';
import { goes, home } from './caret';
import type { Speech } from '../lang/phrases';
import { ink, Tok, type Tone } from './figures';
import { Keys, type PadKey } from './keys';
import { usePadMode } from './Lab';
import { Pieces, type Calls } from './pieces';

/* Where code is typed. The field itself has no colour: the words that are
   seen lie under it, letter for letter in the same place, so a name can wear
   the colour it has in the rest of the lab. Lines that are given stand over
   and under the reader's own, and are numbered with them.

   Whoever hasn't written code before puts the same program together from
   pieces (pieces.tsx); which of the two it is is chosen over the lab. */

const KNOWN = new Set(WORDS);
const PIECE = /(\/\/.*|\/\*.*?\*\/)|"[^"]*"?|'[^']*'?|([A-Za-z_]\w*)|\d\w*|\s+|[^\sA-Za-z_\d"'/]+|\//g;
const INDENT = '  ';
const SIGNS = [...'+-*/%<>='];

function Words({ text, names }: { text: string; names?: Record<string, number> }) {
    return [...text.matchAll(PIECE)].map((m, i) => {
        const [all, note, word] = m;
        if (note) return <i key={i}>{all}</i>;
        if (!word) return all;
        if (KNOWN.has(word)) return <b key={i}>{word}</b>;
        const k = names?.[word];
        if (k)
            return (
                <span key={i} data-k="" style={ink(k)}>
                    {word}
                </span>
            );
        return /^\s*\(/.test(text.slice(m.index + word.length)) ? <u key={i}>{word}</u> : word;
    });
}

export function CodePad({
    name,
    title,
    value,
    onChange,
    before = [],
    after = [],
    rows,
    tall = rows,
    at = [],
    fault,
    names,
    keys = [],
    speech,
    locked,
    onRun,
}: {
    name: string;
    title?: ReactNode;
    value: string;
    onChange: (code: string) => void;
    before?: readonly string[];
    after?: readonly string[];
    /** How many lines are seen at once: it's as tall as that whatever is in it. */
    rows: number;
    /** How many where the picture stands beside it and not below. */
    tall?: number;
    /** Who's at which line, counted from 1 over all of them. */
    at?: { line: number; name: string; k?: number; tone?: Tone; calls?: Calls }[];
    /** The line that can't be run. */
    fault?: number;
    /** Names with a colour of their own. */
    names?: Record<string, number>;
    keys?: readonly PadKey[];
    /** How the lab's own calls and names read where the program is in pieces. */
    speech?: Speech;
    locked?: boolean;
    /** Ctrl or ⌘ with Enter. */
    onRun?: () => void;
}) {
    const told = useMemo(() => {
        try {
            return { from: before.length, nos: numberedLines(value, unclosed(value) > 0) };
        } catch {
            return undefined;
        }
    }, [value, before.length]);
    const mode = usePadMode({ speech, names, lines: told });
    const field = useRef<HTMLTextAreaElement>(null);
    /** Where the caret was last, for keys pressed while nobody types. */
    const spot = useRef<[number, number]>([home(value), home(value)]);
    /** What the code was when the reader last had a hand in it. */
    const hand = useRef(value);
    const move = useRef<[number, number] | null>(null);
    const [away, setAway] = useState<number>();
    const view = useRef<HTMLDivElement>(null);
    const mine = value.split('\n');
    const lines = [...before, ...mine, ...after];

    useLayoutEffect(() => {
        const el = field.current;
        if (!el) return;
        if (move.current) {
            el.setSelectionRange(...move.current);
            spot.current = move.current;
            move.current = null;
        } else if (value !== hand.current) {
            // Another text altogether, such as the one it began with.
            spot.current = [home(value), home(value)];
            setAway(undefined);
        }
        hand.current = value;
        el.scrollTop = el.scrollLeft = 0;
    }, [value]);

    let caret: { row: number; col: number } | undefined;
    if (away !== undefined) {
        const upTo = value.slice(0, away).split('\n');
        caret = { row: before.length + upTo.length - 1, col: upTo[upTo.length - 1].length };
    }
    // The line that's running, or can't be, or is being put together, is among those that are seen.
    const row = fault ?? at[0]?.line ?? (caret && caret.row + 1);
    const col = row === undefined || fault !== undefined || at.length ? 0 : caret!.col;
    useLayoutEffect(() => {
        const box = view.current;
        const el = row ? box?.querySelectorAll<HTMLElement>('.pad-line')[row - 1] : undefined;
        if (!box || !el) return;
        const low = el.offsetTop + el.offsetHeight - Math.floor(box.clientHeight / el.offsetHeight) * el.offsetHeight;
        box.scrollTop = Math.min(el.offsetTop, Math.max(box.scrollTop, low));
        // The caret with a few letters on either side of it.
        const code = el.lastElementChild as HTMLElement;
        const x = el.querySelector<HTMLElement>('.pad-caret')?.offsetLeft ?? 0;
        const spare = 3 * parseFloat(getComputedStyle(code).fontSize);
        box.scrollLeft = Math.min(Math.max(0, x - spare), Math.max(box.scrollLeft, code.offsetLeft + x + spare - box.clientWidth));
    }, [row, col, rows, tall]);

    const take = (el: HTMLTextAreaElement, composing: boolean) => {
        const text = composing ? el.value : plain(el.value);
        // A phone's keyboard doesn't say which key it was, but what it put in does.
        const p = el.selectionStart;
        if (!composing && text === el.value && text.length === value.length + 1 && text.slice(0, p - 1) + text.slice(p) === value) {
            const l = line(p - 1);
            if (text[p - 1] === '\n') return enter(p - 1, p - 1);
            if (text[p - 1] === '}' && l.length > 1 && !l.trim()) return close(p - 1, p - 1);
        }
        if (text !== el.value) move.current = [plain(el.value.slice(0, el.selectionStart)).length, plain(el.value.slice(0, el.selectionEnd)).length];
        else spot.current = [el.selectionStart, el.selectionEnd];
        hand.current = text;
        onChange(text);
    };
    /** `text` in place of what's between `a` and `b`. The browser does it if somebody is typing, so that it can also undo it. */
    const put = (text: string, a = spot.current[0], b = spot.current[1]) => {
        const el = field.current;
        if (!el || locked) return;
        const inside = text.indexOf('│');
        const all = text.replace('│', '');
        const to = a + (inside < 0 ? all.length : inside);
        // Once the field already holds something else, it's only put right by being drawn again.
        if (document.activeElement === el && el.value === value) {
            el.setSelectionRange(a, b);
            const done = all ? document.execCommand('insertText', false, all) : a === b || document.execCommand('delete');
            if (done) {
                el.setSelectionRange(to, to);
                spot.current = [to, to];
                return;
            }
        }
        move.current = [to, to];
        if (document.activeElement !== el) setAway(to);
        const next = value.slice(0, a) + all + value.slice(b);
        if (next === value) spot.current = [to, to];
        else {
            hand.current = next;
            onChange(next);
        }
    };
    const line = (p: number) => value.slice(value.lastIndexOf('\n', p - 1) + 1, p);
    const enter = (a: number, b: number) => {
        const pad = /^ */.exec(line(a))![0];
        const opens = /\{\s*$/.test(line(a));
        // The space that stood between two statements isn't taken along to the next line.
        const c = line(a).trim() ? b + /^ */.exec(value.slice(b))![0].length : b;
        put(`\n${pad}${opens ? INDENT : ''}${opens && value[c] === '}' ? `│\n${pad}` : ''}`, a, c);
    };
    const rub = (a: number, b: number) => {
        if (a !== b) return put('', a, b);
        const l = line(a);
        put('', Math.max(0, a - (l && !l.trim() && l.length % 2 === 0 ? 2 : 1)), a);
    };
    const close = (a: number, b: number) => {
        const l = line(a);
        put('}', l && !l.trim() ? Math.max(a - 2, a - l.length) : a, b);
    };
    const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.nativeEvent.isComposing || locked) return;
        const { selectionStart: a, selectionEnd: b } = e.currentTarget;
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onRun?.();
        else if (e.metaKey || e.ctrlKey || e.altKey) return;
        else if (e.key === 'Enter') enter(a, b);
        else if (e.key === '}' && a === b && line(a) && !line(a).trim()) close(a, b);
        else if (e.key === 'Backspace' && a === b && line(a) && !line(a).trim()) rub(a, b);
        else if (e.key === 'Escape') e.currentTarget.blur();
        else return;
        e.preventDefault();
    };
    const press = (text: string) => {
        const [a, b] = spot.current;
        if (text === '\n') {
            const to = a === b ? goes(value, a, text).at : a;
            enter(to, a === b ? to : b);
        }
        else if (text === '\b') rub(a, b);
        else if (text === '}') close(a, b);
        else if (a !== b) put(text);
        else {
            const to = goes(value, a, text);
            put(to.text, to.at, to.at);
        }
    };

    const seen = { '--rows': rows, '--tall': tall } as CSSProperties;
    if (mode === 'pieces')
        return (
            <figure className="pad" data-spoken={!!speech?.says || undefined}>
                {title && <figcaption className="lab-label">{typeof title === 'string' ? <Rich text={title} /> : title}</figcaption>}
                <Pieces name={name} value={value} onChange={onChange} before={before} at={at} fault={fault} names={names} keys={keys} speech={speech} locked={locked} onRun={onRun} style={seen} />
            </figure>
        );
    return (
        <figure className="pad" data-locked={locked || undefined}>
            {title && <figcaption className="lab-label">{typeof title === 'string' ? <Rich text={title} /> : title}</figcaption>}
            <div className="pad-view" style={seen}>
                <div ref={view} className="pad-scroll scrollbar-hide">
                    <div className="pad-in">
                        {lines.map((text, i) => {
                            const here = at.filter(a => a.line === i + 1);
                            const own = i >= before.length && i < before.length + mine.length;
                            return (
                                <div key={i} className="pad-line" data-own={own || undefined} data-here={here.length > 0 || undefined} data-tone={fault === i + 1 ? 'bad' : here[0]?.tone} data-k={here.length ? '' : undefined} style={here.length ? ink(here[0].k) : undefined}>
                                    <span className="pad-no">
                                        {here.length
                                            ? here.map(a => (
                                                  <Tok key={a.name} k={a.k} tone={a.tone}>
                                                      {a.name}
                                                  </Tok>
                                              ))
                                            : i + 1}
                                    </span>
                                    <code>
                                        <Words text={text} names={names} />
                                        {caret?.row === i && <span className="pad-caret" style={{ left: `${caret.col}ch` }} />}
                                    </code>
                                </div>
                            );
                        })}
                        <textarea
                            ref={field}
                            className="pad-field"
                            aria-label={name}
                            aria-invalid={fault !== undefined || undefined}
                            value={value}
                            readOnly={locked}
                            spellCheck={false}
                            autoCapitalize="off"
                            autoCorrect="off"
                            autoComplete="off"
                            wrap="off"
                            style={{ '--from': before.length, '--lines': mine.length, ...(after.length ? null : { height: 'auto', bottom: 0 }) } as CSSProperties}
                            onChange={e => take(e.currentTarget, (e.nativeEvent as InputEvent).isComposing)}
                            onCompositionEnd={e => take(e.currentTarget, false)}
                            onSelect={e => (spot.current = [e.currentTarget.selectionStart, e.currentTarget.selectionEnd])}
                            onFocus={() => setAway(undefined)}
                            onKeyDown={onKeyDown}
                        />
                    </div>
                </div>
            </div>
            <Keys keys={keys} signs={SIGNS} press={press} locked={locked} />
        </figure>
    );
}
