import { Fragment, useContext, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as Ptr, type ReactNode } from 'react';
import { Rich } from '../../components/Rich';
import { play } from '../../lib/sound';
import { reducedMotion } from '../../lib/spring';
import { Fault, unclosed, type Expr } from '../lang/parse';
import { aloud, between, inShort, nextHole, reads, sentence, type Slot, type Speech, type Word } from '../lang/phrases';
import { apart, BINDS, change, copyOf, find, givenBy, hole, insert, inSight, isHole, LETTERS, move, numbered, part, put, renamed, rows as rowsOf, say, stock, together, values as valuesOf, type Gap, type Path, type Piece, type Row } from '../lang/pieces';
import { ink, Tok, type Tone } from './figures';
import { useFlip } from './flip';
import { useHold } from './hold';
import type { PadKey } from './keys';
import { LabName } from './name';

/* A program put together from pieces, for whoever has never written one. Each
   says in words what it does; one that repeats holds the others in its arm,
   and in that arm a line runs back up to where it begins. What a piece leaves
   open is filled from the names there are, or with figures; once it's full the
   pieces are back, and the signs stay for whoever wants to go on with it. The
   text is what's kept (lang/pieces.ts), and the other way to see it (pad.tsx). */

type Op = Extract<Expr, { k: 'bin' }>['op'];
interface Tree {
    text: string;
    all: readonly Piece[];
    /** The line of the text each of them stands on. */
    lines: ReadonlyMap<number, number>;
    /** Why there are none. */
    fault?: string;
}
const TOP: Gap = { of: 0, part: 'a', i: 0 };
const flat = (all: readonly Piece[]): Piece[] => all.flatMap(p => [p, ...flat('a' in p ? p.a : []), ...flat(('b' in p && p.b) || [])]);
function read(text: string): Tree {
    try {
        const all = apart(text, unclosed(text) > 0);
        return { text, all, lines: new Map(flat(all).map(p => [p.id, p.line])) };
    } catch (e) {
        return { text, all: [], lines: new Map(), fault: e instanceof Fault ? e.message : '系统无法读懂这段代码。' };
    }
}

/** What reckons, what compares, and what joins one condition to another: each always in the same place. */
const SUMS: readonly [Op, string][] = [['+', '+'], ['-', '−'], ['*', '×'], ['/', '÷商'], ['%', '÷余']];
const COMPARES: readonly [Op, string][] = [['==', '='], ['!=', '≠'], ['<', '<'], ['<=', '≤'], ['>', '>'], ['>=', '≥']];
const JOINS: readonly [Op, string][] = [['&&', '并且'], ['||', '或者']];
const kindOf = (op: string) => (COMPARES.some(([o]) => o === op) ? 'compare' : op === '!' || JOINS.some(([o]) => o === op) ? 'join' : 'sum');
const TYPED: Record<string, Op | '!'> = { '+': '+', '-': '-', '*': '*', '/': '/', '%': '%', '=': '==', '<': '<', '>': '>', '&': '&&', '|': '||', '!': '!' };

const Undo = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8.5 13.5 4 9l4.5-4.5M4 9h10.5a5.25 5.25 0 0 1 0 10.5H11" />
    </svg>
);

/** What the page is scrolled in. */
const scroller = (el: Element): Element => {
    for (let at = el.parentElement; at; at = at.parentElement) if (at.scrollHeight > at.clientHeight && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
    return document.documentElement;
};
const nameOf = (e?: Expr): string | undefined => (e && 'name' in e ? e.name : e?.k === 'set' || e?.k === 'step' ? nameOf(e.to) : undefined);
const FLOW = new Set(['if', 'while', 'for', 'break', 'continue', 'return']);

interface Held {
    id: number;
    path: Path;
    /** The figures typed in it so far. */
    typed?: string;
    /** It was come to by going on, and not pressed: a sign goes behind all that stands there so far. */
    flow?: true;
    /** Nothing's open in the piece any more. The pieces are to be had again, and this can still be gone on with. */
    full?: true;
}
const WANTS: Record<string, Slot['want']> = { to: 'place', name: 'name', head: 'head', op: 'sign' };
const wanted = (path: Path): Slot['want'] => WANTS[path[path.length - 1]] ?? 'value';
const spell = (id: number, path: Path) => `${id}:${path.join('.')}`;
const unspell = (text: string): Held => {
    const [id, path] = text.split(':');
    return { id: Number(id), path: path.split('.').map(k => (/^\d+$/.test(k) ? Number(k) : k)) };
};

/** What a condition consists of so far, if that asks nothing yet: a number, just filled in, that's compared with none. */
function unasked(p: Piece, path: Path, asks: readonly string[] = []): Path | undefined {
    const over = (at: Path) => (at.length > 1 ? (part(p, at.slice(0, -1)) as Expr | undefined) : undefined);
    if (path[0] !== 'if') return undefined;
    let at = path;
    // What it's part of: an index, an argument, a sum.
    for (;;) {
        const by = over(at);
        if (Array.isArray(by)) at = at.slice(0, -1);
        else if (by?.k === 'at' || by?.k === 'call' || (by?.k === 'bin' && kindOf(by.op) === 'sum')) at = at.slice(0, -1);
        else break;
    }
    const e = part(p, at) as Expr;
    const by = over(at);
    if (isHole(e) || (by && !(by.k === 'bin' && kindOf(by.op) === 'join'))) return undefined;
    if (e.k === 'at' || e.k === 'var' || e.k === 'call') return asks.includes(e.name) ? undefined : at;
    return e.k === 'num' || (e.k === 'bin' && kindOf(e.op) === 'sum') ? at : undefined;
}
/** Whether what stands there may be true or not, and isn't sure to be a number, as an index is, an argument, or what's kept under one of these names. */
function canAsk(p: Piece, path: Path, numbers: ReadonlySet<string>) {
    if (path.some(k => k === 'args' || k === 'i' || k === 'j' || k === 'next')) return false;
    const kept = p.k === 'let' ? p.n.name : p.k === 'for' && path[0] === 'init' ? '' : p.k === 'do' && p.e.k === 'set' ? nameOf(p.e.to) : undefined;
    return kept === undefined || (kept !== '' && !numbers.has(kept));
}

const places = new Map<string, string[]>();
/** What was there on the levels before lies where it lay, and what's new comes after it. */
function placed<T>(lab: string, all: readonly T[], name: (x: T) => string): T[] {
    const known = places.get(lab) ?? [];
    places.set(lab, [...known, ...all.map(name).filter(n => !known.includes(n))]);
    const at = (x: T) => places.get(lab)!.indexOf(name(x));
    return [...all].sort((a, b) => at(a) - at(b));
}

/** Which calls of a line are under way, where not all of it is: `['fork', 1]` is the second fork in it. */
export type Calls = readonly (readonly [name: string, nth: number])[];

interface Look {
    says?: Speech['says'];
    turns?: Speech['turns'];
    names?: Record<string, number>;
    /** The place that's being filled. */
    on?: string;
    /** The places that are being worked out. */
    now?: readonly string[];
}
/** What governs the others in the site's own colour, a call in its own, and what only reckons in none. */
function shade(p: Piece, { names, says }: Look): { kind: string; k?: number } {
    if (FLOW.has(p.k)) return { kind: 'flow' };
    const e = p.k !== 'do' ? undefined : p.e.k === 'set' && p.e.v.k === 'call' && (says?.[`=${p.e.v.name}`] || says?.[`=${say(p.e.v)}`]) ? p.e.v : p.e;
    return e?.k === 'call' ? { kind: 'call', k: names?.[e.name] ?? 2 } : { kind: 'plain' };
}
/** Where one of these holds another of its own kind, no brackets are needed to tell them apart. */
const CHAINS = new Set(['&&', '||', '+']);
function Phrase({ words, p, look, deep = 0, op }: { words: readonly Word[]; p: Piece; look: Look; deep?: number; op?: string }) {
    return words.map((w, i) => {
        if (typeof w === 'string')
            return (
                <Fragment key={i}>
                    {i > 0 && !/^[，）]/.test(w) && <wbr />}
                    <span className={w.length < 9 ? 'whitespace-nowrap' : undefined}>{w}</span>
                </Fragment>
            );
        const v = part(p, w.path) as Expr | string;
        const id = spell(p.id, w.path);
        if (w.want === 'sign')
            return (
                <Fragment key={i}>
                    {i > 0 && <wbr />}
                    <span className="slot-sign" data-slot={id} data-on={look.on === id || undefined}>
                        {between(v as string)}
                    </span>
                </Fragment>
            );
        const inside = typeof v === 'string' ? [look.turns?.[v]?.[0] ?? v] : sentence(v, w.path, look.says);
        const k = typeof v === 'string' ? undefined : look.names?.[nameOf(v) ?? ''];
        const plain = inside.every(x => typeof x === 'string');
        const own = typeof v === 'object' && v.k === 'bin' ? v.op : undefined;
        const chained = !!own && own === op && CHAINS.has(own);
        return (
            <Fragment key={i}>
                {i > 0 && <wbr />}
                <span className="slot" data-slot={id} data-on={look.on === id || undefined} data-now={look.now?.includes(id) || undefined} data-open={(typeof v === 'object' && isHole(v)) || undefined} data-deep={deep % 2 || undefined} data-chained={chained || undefined} data-full={!plain || undefined} data-k={k ? '' : undefined} style={ink(k)}>
                    {plain ? inside.join('') : <Phrase words={inside} p={p} look={look} deep={chained ? deep : deep + 1} op={own} />}
                </span>
            </Fragment>
        );
    });
}
export function Pieces({
    name,
    value,
    onChange,
    before,
    at,
    fault,
    names,
    keys,
    speech = {},
    locked,
    onRun,
    style,
}: {
    name: string;
    value: string;
    onChange: (code: string) => void;
    before: readonly string[];
    at: readonly { line: number; name: string; k?: number; tone?: Tone; calls?: Calls }[];
    fault?: number;
    names?: Record<string, number>;
    keys: readonly PadKey[];
    speech?: Speech;
    locked?: boolean;
    onRun?: () => void;
    style?: CSSProperties;
}) {
    const [kept, keep] = useState<Tree>(() => read(value));
    let tree = kept;
    // Another text altogether, such as the one it began with.
    if (kept.text !== value) keep((tree = read(value)));
    const { all, lines } = tree;
    const tail = unclosed(tree.text) > 0;
    const { says } = speech;
    const [past, setPast] = useState<readonly Tree[]>([]);
    /** The row something new is laid behind; the last one, if none was chosen. */
    const [caret, setCaret] = useState<string>();
    const [slot, setSlot] = useState<Held>();
    const [drag, setDrag] = useState<{ what: string; w: number; row?: string }>();
    const press = useRef<{ pointer: number; x: number; y: number; dx: number; dy: number; w: number; what: string; moved: boolean; /** A finger that has begun to scroll. */ off?: boolean } | null>(null);
    const root = useRef<HTMLDivElement>(null);
    const view = useRef<HTMLDivElement>(null);
    const sheet = useRef<HTMLDivElement>(null);
    const ghost = useRef<HTMLDivElement>(null);
    const list = useFlip<HTMLDivElement>();
    /** How tall the program has been since it was given, the text it was given last by hand, and when something under it was pressed. */
    const tall = useRef({ now: 0, most: 0, text: value, pressed: 0 });

    const rows = useMemo(() => rowsOf(all), [all]);
    const last = rows[rows.length - 1];
    const here = rows.find(r => r.key === caret);
    // Nothing that stands behind a program's end is ever come to: until another place is chosen, what's laid goes before it.
    const ends = last?.p.k === 'return' && last.p === all[all.length - 1];
    const spot = caret === 'top' ? 'top' : (here ?? (ends ? rows[rows.length - 2] : last))?.key ?? 'top';
    const gapOf = (key?: string): Gap => (key === 'top' ? TOP : rows.find(r => r.key === key)?.gap ?? last?.gap ?? TOP);

    const texts = useMemo(() => [...keys.map(k => (typeof k === 'string' ? k : k.text)), ...(speech.also ?? [])].filter(k => !speech.but?.includes(k)), [keys, speech]);
    const lab = useContext(LabName);
    const has = useMemo(() => {
        const { pieces, values } = stock(texts);
        return { pieces: placed(lab, pieces, p => together([p]).text), values: placed(lab, values, e => say(e)) };
    }, [texts, lab]);
    /** What the lines that are given put in the program's hands. */
    const given = useMemo(() => givenBy(before).filter(n => !speech.but?.includes(n)), [before, speech]);
    /** Names that only a piece brings with it: until it's laid there is nothing they'd stand for. */
    const brought = useMemo(() => has.pieces.flatMap(p => (p.k === 'let' ? [p.n.name] : p.k === 'for' && p.init?.k === 'let' ? p.init.all.map(n => n.name) : [])), [has]);
    const there = (name: string) => given.includes(name) || (!!says?.[name] && !brought.includes(name));

    const piece = slot && find(all, slot.id);
    const filled = piece && slot ? (part(piece, slot.path) as Expr | string | undefined) : undefined;
    const want = slot && filled !== undefined ? wanted(slot.path) : undefined;
    const open = !!want && !slot?.full;
    useLayoutEffect(() => {
        if (open) sheet.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
    }, [open]);

    const write = (next: readonly Piece[], was: Tree = tree) => {
        const { text, lines } = together(next, tail);
        setPast(old => [...old.slice(-60), was]);
        keep({ text, all: next, lines });
        tall.current.text = text;
        onChange(text);
    };
    const lay = (p: Piece, gap: Gap) => {
        const it = copyOf(p, all, gap, [...given, ...Object.keys(says ?? {}).filter(there)]);
        play('place');
        write(insert(all, gap, [it]));
        setCaret(String(it.id));
        const first = nextHole(it);
        setSlot(first && { id: it.id, path: first, flow: true });
    };
    const remove = (id: number) => {
        if (find(all, id)?.k === 'func') return;
        const i = rows.findIndex(r => r.p.id === id);
        play('unplug');
        setCaret(rows[i - 1]?.key ?? 'top');
        setSlot(undefined);
        write(change(all, id, () => []));
    };
    /** Something else in the place that's being filled, and on to the next that's open. */
    const fill = (e: Expr | string, to?: Held) => {
        if (!slot || !piece) return;
        play('key');
        const next = put(piece, slot.path, e);
        write(change(all, piece.id, () => [next]));
        if (to) return setSlot({ ...to, flow: true, full: undefined });
        const open = nextHole(next, slot.path);
        const more = open ?? (typeof e === 'string' ? undefined : unasked(next, slot.path, speech.asks));
        if (more) setSlot({ id: piece.id, path: more, flow: true });
        // A place that's written to is a name and no more.
        else setSlot(want === 'value' ? { id: piece.id, path: slot.path, flow: true, full: true } : undefined);
    };
    const rename = (to: string) => {
        const from = filled as string;
        const once = flat(all).filter(p => (p.k === 'let' && p.n.name === from) || (p.k === 'for' && p.init?.k === 'let' && p.init.all.some(n => n.name === from))).length < 2;
        play('key');
        write(once ? renamed(all, from, to) : change(all, piece!.id, p => [renamed(p, from, to)]));
        setSlot(undefined);
    };
    const digit = (d: string) => {
        if (!slot || want !== 'value') return;
        const typed = `${slot.typed ?? ''}${d}`.replace(/^0+(?=\d)/, '').slice(0, 6);
        fill({ k: 'num', v: Number(typed), line: 0 }, { ...slot, typed });
    };
    const sign = (op: Op | '!') => {
        if (!slot || !piece || want !== 'value') return;
        const get = (at: Path) => part(piece, at) as Expr;
        const over = (at: Path) => (at.length > 1 ? get(at.slice(0, -1)) : undefined);
        const kind = kindOf(op);
        const swap = (at: Path, to: Path) => {
            play('key');
            const it = put(piece, at, { ...get(at), op });
            write(change(all, piece.id, () => [it]));
            const open = nextHole(it, at);
            setSlot(open || slot.path === to ? { ...slot, path: isHole(part(it, to) as Expr) ? to : open ?? to } : { ...slot, path: to });
        };
        let path = slot.path;
        const e = get(path);
        // Two numbers are compared once.
        if (e.k === 'bin' && kind === 'compare' && kindOf(e.op) === kind) return swap(path, path);
        // One sign right behind another is meant in its stead.
        const by = over(path);
        if (isHole(e) && slot.flow && op !== '!' && by?.k === 'bin' && path[path.length - 1] === 'b' && kindOf(by.op) === kind && (kind !== 'sum' || BINDS[by.op] === BINDS[op])) return swap(path.slice(0, -1), path);
        // A question is asked of the whole number that stands there, and joined to the whole question. Apart from
        // that, one goes on behind what was just filled in, as it's said; where a place was pressed, only that is meant.
        for (;;) {
            const o = over(path);
            if (Array.isArray(o) || o?.k === 'at' || o?.k === 'call') {
                // Of what it's an index of, too.
                if (kind !== 'join' || !slot.full) break;
                path = path.slice(0, -1);
            } else if (o?.k === 'un' && (o.op === '!' ? kind === 'join' : kind !== 'sum' || !isHole(e))) path = path.slice(0, -1);
            else if (o?.k !== 'bin') break;
            else if (kind === 'compare' && kindOf(o.op) === 'compare') return swap(path.slice(0, -1), slot.path);
            else if (kind !== 'sum' && kindOf(o.op) !== 'join') path = path.slice(0, -1);
            else if (op !== '!' && slot.flow && path[path.length - 1] === 'b' && BINDS[o.op] >= BINDS[op]) path = path.slice(0, -1);
            else break;
        }
        const it = get(path);
        const open = isHole(it);
        play('key');
        if (op === '!' && it.k === 'un' && it.op === '!') {
            write(change(all, piece.id, () => [put(piece, path, it.a)]));
            return setSlot({ ...slot, path });
        }
        const alone = op === '!' || (op === '-' && open);
        const next = put(piece, path, alone ? { k: 'un', op: op as '!' | '-', a: it, line: 0 } : { k: 'bin', op, a: it, b: hole(), line: 0 });
        write(change(all, piece.id, () => [next]));
        setSlot({ id: piece.id, path: [...path, alone || open ? 'a' : 'b'], flow: true, ...(!nextHole(next) && { full: true }) });
    };
    const rub = () => {
        if (!slot || !piece || want === 'name' || want === 'sign') {
            const row = here ?? (caret === 'top' ? undefined : last);
            return void (row && remove(row.p.id));
        }
        const e = filled as Expr;
        if (slot.typed && slot.typed.length > 1) return fill({ k: 'num', v: Number(slot.typed.slice(0, -1)), line: 0 }, { ...slot, typed: slot.typed.slice(0, -1) });
        if (!isHole(e)) return fill(hole(), { id: piece.id, path: slot.path });
        const up = slot.path.slice(0, -1);
        const over = part(piece, up) as Expr | undefined;
        if (over?.k !== 'bin' && over?.k !== 'un') return setSlot(undefined);
        play('key');
        write(change(all, piece.id, p => [put(p, up, over.k === 'bin' ? (slot.path[slot.path.length - 1] === 'a' ? over.b : over.a) : hole())]));
        setSlot({ id: piece.id, path: up, flow: true });
    };
    const undo = () => {
        const was = past[past.length - 1];
        if (!was) return;
        play('key');
        setPast(past.slice(0, -1));
        setSlot(undefined);
        keep(was);
        tall.current.text = was.text;
        onChange(was.text);
    };

    /* ── carried by hand ── */

    const rowAt = (e: { clientX: number; clientY: number }) => {
        const box = view.current!;
        const r = box.getBoundingClientRect();
        if (e.clientX < r.left - 16 || e.clientX > r.right + 10 || e.clientY < r.top - 24 || e.clientY > r.bottom + 24) return undefined;
        let found = 'top';
        for (const el of box.querySelectorAll<HTMLElement>('[data-row]')) {
            const b = el.getBoundingClientRect();
            if (e.clientY > b.top + b.height / 2) found = el.dataset.row!;
        }
        return found;
    };
    const hold = useHold(root, () => !!press.current?.moved);
    const letGo = () => {
        const p = press.current;
        press.current = null;
        hold.pass();
        setDrag(undefined);
        return p;
    };
    /** It's in hand from here on. */
    const lift = () => {
        const p = press.current;
        if (!p || p.moved) return;
        p.moved = true;
        try {
            root.current?.setPointerCapture(p.pointer);
        } catch {
            /* let go of already */
        }
        play('lift');
        setSlot(undefined);
    };
    const carry = (e: { clientX: number; clientY: number }) => {
        const p = press.current!;
        const box = view.current!;
        const v = box.getBoundingClientRect();
        const row = rowAt(e);
        if (row !== undefined) box.scrollTop += e.clientY < v.top + 18 ? -8 : e.clientY > v.bottom - 18 ? 8 : 0;
        if (drag?.what !== p.what || drag.row !== row) setDrag({ what: p.what, w: p.w, row });
        const r = root.current!.getBoundingClientRect();
        const go = () => ghost.current && (ghost.current.style.translate = `${e.clientX - r.left - p.dx}px ${e.clientY - r.top - p.dy}px`);
        if (ghost.current) go();
        else queueMicrotask(go);
    };
    const hands = {
        onPointerDown: (e: Ptr<HTMLElement>) => {
            const el = (e.target as HTMLElement).closest<HTMLElement>('[data-carry]');
            if (!el || locked || e.button !== 0 || !e.isPrimary) return;
            const r = el.getBoundingClientRect();
            press.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, dx: Math.min(e.clientX - r.left, 120), dy: Math.min(e.clientY - r.top, 20), w: r.width, what: el.dataset.carry!, moved: false };
            if (e.pointerType === 'touch' && !el.classList.contains('step-grip'))
                hold.rest(() => {
                    const p = press.current;
                    if (!p || p.off) return;
                    lift();
                    carry({ clientX: p.x, clientY: p.y });
                });
        },
        onPointerMove: (e: Ptr<HTMLElement>) => {
            const p = press.current;
            if (p?.pointer !== e.pointerId) return;
            if (!p.moved) {
                const [x, y] = [e.clientX - p.x, e.clientY - p.y];
                if (p.off || Math.hypot(x, y) < 6) return;
                // Down or up is where the page goes, so a finger that hasn't waited means the page.
                p.off = e.pointerType === 'touch' && !(e.target as HTMLElement).closest('.step-grip') && Math.abs(y) > Math.abs(x);
                hold.pass();
                if (p.off) return;
                lift();
            }
            carry(e);
        },
        onPointerUp: (e: Ptr<HTMLElement>) => {
            if (press.current?.pointer !== e.pointerId) return;
            const row = press.current.moved ? rowAt(e) : undefined;
            const p = letGo()!;
            if (!p.moved) return;
            if (p.what.startsWith('+')) row !== undefined && lay(has.pieces[Number(p.what.slice(1))], gapOf(row));
            else if (row === undefined) remove(Number(p.what));
            else {
                play('place');
                write(move(all, Number(p.what), gapOf(row)));
                setCaret(p.what);
            }
            const stop = (c: Event) => {
                c.stopPropagation();
                c.preventDefault();
            };
            window.addEventListener('click', stop, { capture: true, once: true });
            setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50);
        },
        onPointerCancel: (e: Ptr<HTMLElement>) => {
            if (press.current?.pointer === e.pointerId) letGo();
        },
    };
    const onClick = (e: React.MouseEvent<HTMLElement>) => {
        // Safari doesn't give what's pressed the keyboard.
        root.current?.focus({ preventScroll: true });
        if (locked) return;
        const el = e.target as HTMLElement;
        const s = el.closest<HTMLElement>('[data-slot]');
        const row = el.closest<HTMLElement>('[data-row]');
        if (s) {
            play('key');
            const next = unspell(s.dataset.slot!);
            const e = part(find(all, next.id), next.path) as Expr | string;
            if (wanted(next.path) === 'head') {
                setSlot(undefined);
                write(change(all, next.id, p => [put(p, next.path, speech.turns?.[e as string]?.[1] ?? e)]));
            } else {
                setSlot(slot && !slot.full && spell(slot.id, slot.path) === s.dataset.slot ? undefined : next);
            }
        } else if (row) setSlot(undefined);
        if (row) setCaret(row.dataset.row);
    };
    const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onRun?.();
        else if (locked) return;
        else if (e.key === 'z' && (e.metaKey || e.ctrlKey)) undo();
        else if (e.metaKey || e.ctrlKey) return;
        else if (e.key === 'Backspace' || e.key === 'Delete') rub();
        else if (slot && /^\d$/.test(e.key)) digit(e.key);
        else if (slot && TYPED[e.key]) sign(TYPED[e.key]);
        else if (slot && (e.key === 'Enter' || e.key === 'Escape')) setSlot(undefined);
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            const order = ['top', ...rows.map(r => r.key)];
            const i = order.indexOf(spot);
            const to = order[i + (e.key === 'ArrowUp' ? -1 : 1)];
            if (to === undefined) return;
            setSlot(undefined);
            setCaret(to);
        } else return;
        e.preventDefault();
    };

    /* ── who's where ── */

    const rowOf = (line: number): string => {
        const own = line - before.length;
        if (own < 1) return 'top';
        let found = 'top';
        for (const r of rows) {
            if (r.part !== 'whole' && r.part !== 'head') continue;
            const l = lines.get(r.p.id)!;
            if (l === own) return r.key;
            if (l < own) found = r.key;
        }
        return own > tree.text.split('\n').length && speech.foot ? 'end' : found;
    };
    const wrong = fault === undefined ? undefined : rowOf(fault);
    const who = at.map(a => ({ ...a, row: rowOf(a.line) }));
    const eye = wrong ?? who[0]?.row ?? drag?.row ?? (slot ? String(slot.id) : spot);
    // A program that's opened is read from its first line; it moves once something in it has.
    const stood = useRef(`${eye} ${rows.length}`);
    useLayoutEffect(() => {
        const box = view.current;
        const el = box?.querySelector<HTMLElement>(`[data-row="${eye}"]`);
        if (!box || !el || drag || stood.current === `${eye} ${rows.length}`) return;
        stood.current = `${eye} ${rows.length}`;
        // One that holds others is shown with the place it has for them.
        const under = el.dataset.part === 'head' && wrong === undefined && !who.length ? (el.nextElementSibling?.nextElementSibling as HTMLElement | null) : null;
        const foot = under ?? el;
        const room = foot.offsetTop + foot.offsetHeight + 10 - box.clientHeight;
        const to = Math.min(el.offsetTop - 6, Math.max(box.scrollTop, room));
        if (to !== box.scrollTop) box.scrollTo({ top: to, behavior: 'smooth' });
        // Only when another row is meant, or there are more of them.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [eye, rows.length]);
    // It grows with the program, and what lies under it stays under the hand that just pressed it.
    useLayoutEffect(() => {
        const box = view.current;
        const t = tall.current;
        if (!box) return;
        // Another text altogether starts afresh.
        if (tree.text !== t.text) t.most = 0;
        t.text = tree.text;
        box.style.minHeight = t.most ? `${t.most}px` : '';
        const now = box.offsetHeight;
        const by = now - t.now;
        if (t.now && by > 0 && performance.now() - t.pressed < 400) scroller(box).scrollBy({ top: by, behavior: 'instant' });
        t.now = now;
        t.most = Math.max(t.most, now);
    }, [tree]);

    const look: Look = { says, turns: speech.turns, names, on: slot && spell(slot.id, slot.path) };
    const gone = drag && !drag.what.startsWith('+') ? new Set(flat([find(all, Number(drag.what))].filter(p => !!p)).map(p => p.id)) : undefined;
    const mark = drag ? drag.row : locked || (slot && !slot.full) ? undefined : spot;
    const line = (key: string, no: ReactNode, inner: ReactNode, more?: { row?: Row; deep?: number; id?: number }) => {
        const on = who.filter(w => w.row === key);
        const r = more?.row;
        return (
            <div key={key} data-row={key} className="piece" data-flip={key} data-part={r?.part} data-here={on.length > 0 || undefined} data-fault={wrong === key || undefined} data-gone={(r && gone?.has(r.p.id)) || undefined} style={on.length ? ({ '--who': on[0].k ? `var(--curve-${on[0].k}-ink)` : 'var(--text)' } as CSSProperties) : undefined}>
                <span className="piece-no">
                    {on.length ? on.map(a => <Tok key={a.name} k={a.k} tone={a.tone}>{a.name}</Tok>) : no}
                </span>
                {r?.arms.map((a, i) => <i key={i} className="arm" data-loop={a.loop || undefined} data-top={a.top || undefined} />)}
                {inner}
                {mark === key && <span className="piece-caret" style={{ '--deep': more?.deep ?? 0 } as CSSProperties} />}
            </div>
        );
    };
    /** Counted from the first to the last, whatever lines they'd take in the text. */
    const nos = useMemo(() => numbered(all), [all]);
    const draw = (r: Row) => {
        const { p } = r;
        const { kind, k } = shade(p, look);
        const said = reads(p, says, speech.turns);
        const deep = r.arms.length + (r.part === 'else' || (r.part === 'head' && p.k !== 'func') ? 1 : 0);
        const words = r.part === 'else' ? ['否则'] : r.part === 'foot' ? said.foot : r.part === 'mouth' ? undefined : said.head;
        const carry = p.k === 'func' ? undefined : p.id;
        const no = r.part === 'whole' || r.part === 'head' ? nos.get(p.id) ?? '' : '';
        const now = who.flatMap(w =>
            w.row !== r.key || !w.calls ? [] : w.calls.flatMap(([name, nth]) => valuesOf(p).filter(v => v.e.k === 'call' && v.e.name === name).slice(nth, nth + 1).map(v => spell(p.id, v.path))),
        );
        if (r.part === 'mouth') return line(r.key, no, <span className="piece-mouth" />, { row: r, deep });
        return line(
            r.key,
            no,
            <>
                <span className={p.k === 'func' ? 'piece-hat' : 'brick'} data-carry={carry} data-kind={kind} data-part={r.part} data-thin={!words || undefined} data-k={k ? '' : undefined} style={k ? ink(k) : undefined}>
                    {r.part !== 'foot' && r.part !== 'else' && p.notes?.map(n => <small key={n}>{n.replace(/^\/[/*]\s*|\s*\*\/$/g, '')}</small>)}
                    {words && <Phrase words={words} p={p} look={now.length ? { ...look, now } : look} />}
                </span>
                {carry !== undefined && r.part !== 'else' && r.part !== 'foot' && <span className="step-grip" data-carry={carry} aria-hidden="true" />}
            </>,
            { row: r, deep },
        );
    };

    /* ── what there is to lay, and to fill in ── */

    const seen = slot ? inSight(all, slot.id) : [];
    /** Names that mean nothing where it would stand. */
    const known = (e: Expr): boolean => (e.k === 'var' ? isHole(e) || seen.includes(e.name) || there(e.name) : e.k === 'un' ? known(e.a) : e.k === 'at' ? seen.includes(e.name) || there(e.name) : true);
    /** Every name and value there is, in an order that stays the same: as many as there'll ever be room needed for. */
    const every = useMemo(() => {
        const out: Expr[] = [];
        const names = [...given, ...flat(all).flatMap(p => (p.k === 'let' ? [p.n.name] : p.k === 'for' && p.init?.k === 'let' ? p.init.all.map(n => n.name) : p.k === 'func' ? p.args : []))];
        for (const e of [...names.map((name): Expr => ({ k: 'var', name, line: 0 })), ...has.values]) if (!isHole(e) && !out.some(o => say(o) === say(e))) out.push(e);
        return out;
    }, [given, all, has]);
    const numbers = useMemo(() => new Set(flat(all).flatMap(p => (p.k === 'let' && p.n.type !== 'bool' ? [p.n.name] : p.k === 'for' && p.init?.k === 'let' ? p.init.all.map(n => n.name) : []))), [all]);
    const ask = !!piece && !!slot && want === 'value' && canAsk(piece, slot.path, numbers);
    // Words between 「」 are no number, and only a call can be handed them; nor is what's true or not.
    const handed = !!slot && slot.path[slot.path.length - 2] === 'args';
    const meant = (e: Expr) => (want === 'place' ? e.k === 'var' || e.k === 'at' || (e.k === 'un' && e.op === '*') : (e.k !== 'str' || handed) && (ask || !speech.asks?.includes(nameOf(e) ?? '')));
    const fits = want === 'value' || want === 'place' ? every.filter(e => (e.k !== 'var' || seen.includes(e.name) || given.includes(e.name) || has.values.some(v => v.k === 'var' && v.name === e.name)) && known(e) && meant(e)) : [];
    const free = want === 'name' ? [...new Set([...brought, ...has.values.flatMap(e => (e.k === 'var' && !known(e) ? [e.name] : [])), ...LETTERS])].filter(n => n !== filled && !seen.includes(n)).slice(0, 8) : [];
    const word = (e: Expr) => {
        // As it would stand in a piece, for its words are kept with its place.
        const p: Piece = { id: 0, line: 0, k: 'return', v: e };
        return { p, words: sentence(e, ['v'], says) };
    };
    const tool = (text: ReactNode, label: string, act: () => void, off?: boolean) => (
        <button type="button" className="pad-key" data-sign="" aria-label={label} title={label} disabled={locked || off} onClick={act}>
            {text}
        </button>
    );
    const key = (text: string, act: () => void, col?: number) => (
        <button key={text} type="button" className="fit" style={col ? { gridColumn: col } : undefined} disabled={locked} onClick={act}>
            {text}
        </button>
    );
    const fit = (e: Expr) => {
        const { p, words } = word(e);
        const k = names?.[nameOf(e) ?? ''];
        return (
            <button key={say(e)} type="button" className="fit" data-k={k ? '' : undefined} style={ink(k)} disabled={locked} onClick={() => fill(e)}>
                <Phrase words={words} p={p} look={{ says, names }} />
            </button>
        );
    };
    /** What reckons and what joins, for a place that's open and for one that has just been filled. */
    const signs = want === 'value' && [...SUMS, ...(ask || (slot?.full && /^(if|v)$/.test(String(slot.path[0]))) ? JOINS : [])].map(([op, text], i) => key(text, () => sign(op), i + 1));
    /** The others there are in place of the one that was pressed. */
    const others = want === 'sign' ? [SUMS, COMPARES, JOINS].find(all => all.some(([op]) => op === filled)) : undefined;
    const held = drag && (drag.what.startsWith('+') ? has.pieces[Number(drag.what.slice(1))] : find(all, Number(drag.what)));

    return (
        <div ref={root} className="pieces" role="group" aria-label={name} tabIndex={-1} style={style} {...hands} onKeyDown={onKeyDown}>
            <div ref={view} className="pieces-view scrollbar-hide" onClick={onClick}>
                <div ref={list} className="pieces-list">
                    {tree.fault ? (
                        <p className="pieces-fault">
                            <Rich text={tree.fault} />
                        </p>
                    ) : (
                        <>
                            {line('top', '', <span className="piece-hat">{speech.head ?? '开始'}</span>)}
                            {rows.map(draw)}
                            {speech.foot && line('end', '', <span className="piece-hat">{speech.foot}</span>)}
                        </>
                    )}
                </div>
            </div>
            {/* Pressing one mustn't take the keyboard away from the program. */}
            <div className="fits" data-out={(drag && !drag.what.startsWith('+') && drag.row === undefined) || undefined} onMouseDown={e => e.preventDefault()} onClickCapture={() => (tall.current.pressed = performance.now())}>
                <div data-on={!open || undefined}>
                    <div className="fits-some">
                        {has.pieces.map((p, i) => {
                            const { kind, k } = shade(p, look);
                            return (
                                <button key={i} type="button" className="brick" data-carry={`+${i}`} data-kind={kind} data-k={k ? '' : undefined} style={k ? ink(k) : undefined} disabled={locked || !!tree.fault} onClick={() => lay(p, gapOf(spot))}>
                                    <Phrase words={inShort(p, says)} p={p} look={{ says, names }} />
                                </button>
                            );
                        })}
                    </div>
                    <div className="fits-keys">
                        {slot?.full && signs}
                        <span className="fits-end">
                            {tool('⌫', '删除', rub, !rows.length || spot === 'top')}
                            {tool(<Undo />, '撤销', undo, !past.length)}
                        </span>
                    </div>
                </div>
                {/* What a place is filled with lies over whatever is below, for as long as it's being filled. */}
                {open && (
                    <div ref={sheet} className="fits-over" data-on="">
                        <div className="grid">
                            <div className="fits-some col-start-1 row-start-1">
                                {fits.map(fit)}
                                {free.map(n => key(n, () => rename(n)))}
                            </div>
                            {/* The room it takes where every one of them can be used: so the keys under them stay where they are. */}
                            <div className="fits-some invisible col-start-1 row-start-1" aria-hidden="true">
                                {every.map(fit)}
                            </div>
                        </div>
                        <div className="fits-keys">
                            {others?.map(([op, text], i) => key(text, () => fill(op), i + 1))}
                            {want === 'value' && [...'0123456789'].map((d, i) => key(d, () => digit(d), i + 1))}
                            {signs}
                            {ask && key('非', () => sign('!'), 8)}
                            <span className="fits-end">
                                {want !== 'name' && want !== 'sign' && tool('⌫', '删除', rub)}
                                <button type="button" className="fit-turn" disabled={locked} onClick={() => setSlot(undefined)}>
                                    完成
                                </button>
                            </span>
                            {ask && COMPARES.map(([op, text], i) => key(text, () => sign(op), i + 1))}
                        </div>
                    </div>
                )}
            </div>
            {held && (
                <div ref={ghost} className="brick brick-ghost" data-kind={shade(held, look).kind} data-k={shade(held, look).k ? '' : undefined} style={{ maxWidth: 220, ...ink(shade(held, look).k) }} aria-hidden="true">
                    {aloud(reads(held, says).head, held, says)}
                </div>
            )}
        </div>
    );
}
