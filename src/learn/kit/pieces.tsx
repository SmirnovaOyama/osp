import { Fragment, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as Ptr, type ReactNode } from 'react';
import { Rich } from '../../components/Rich';
import { play } from '../../lib/sound';
import { Fault, unclosed, type Expr } from '../lang/parse';
import { aloud, inShort, nextHole, reads, sentence, type Slot, type Speech, type Word } from '../lang/phrases';
import { apart, change, copyOf, find, givenBy, hole, insert, inSight, isHole, LETTERS, move, part, put, renamed, rows as rowsOf, say, stock, together, type Gap, type Path, type Piece, type Row } from '../lang/pieces';
import { ink, Tok, type Tone } from './figures';
import { useFlip } from './flip';
import { useHold } from './hold';
import type { PadKey } from './keys';

/* A program put together from pieces, for whoever has never written one. Each
   says in words what it does; one that repeats holds the others in its arm,
   and in that arm a line runs back up to where it begins. What a piece leaves
   open is filled from the names there are, or with figures and signs. The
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

const SIGNS: readonly [Op | '!', string][] = [['+', '+'], ['-', '−'], ['*', '×'], ['/', '÷商'], ['%', '÷余'], ['==', '='], ['!=', '≠'], ['<', '<'], ['<=', '≤'], ['>', '>'], ['>=', '≥'], ['&&', '并且'], ['||', '或者'], ['!', '非']];
const TYPED: Record<string, Op | '!'> = { '+': '+', '-': '-', '*': '*', '/': '/', '%': '%', '=': '==', '<': '<', '>': '>', '&': '&&', '|': '||', '!': '!' };

const Undo = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8.5 13.5 4 9l4.5-4.5M4 9h10.5a5.25 5.25 0 0 1 0 10.5H11" />
    </svg>
);

const nameOf = (e?: Expr): string | undefined => (e && 'name' in e ? e.name : e?.k === 'set' || e?.k === 'step' ? nameOf(e.to) : undefined);
const FLOW = new Set(['if', 'while', 'for', 'break', 'continue', 'return']);

type Held = { id: number; path: Path; /** The figures typed in it so far. */ typed?: string };
const WANTS: Record<string, Slot['want']> = { to: 'place', name: 'name', head: 'head' };
const wanted = (path: Path): Slot['want'] => WANTS[path[path.length - 1]] ?? 'value';
const spell = (id: number, path: Path) => `${id}:${path.join('.')}`;
const unspell = (text: string): Held => {
    const [id, path] = text.split(':');
    return { id: Number(id), path: path.split('.').map(k => (/^\d+$/.test(k) ? Number(k) : k)) };
};

/** The name or the place in an array, just filled in, that a condition consists of so far. */
function unasked(p: Piece, path: Path): Path | undefined {
    const over = (at: Path) => (at.length > 1 ? (part(p, at.slice(0, -1)) as Expr | undefined) : undefined);
    let at = path;
    while (over(at)?.k === 'at') at = at.slice(0, -1);
    const e = part(p, at) as Expr;
    if (at[0] !== 'if' || (e.k !== 'at' && e.k !== 'var') || isHole(e)) return undefined;
    for (let up = at; up.length > 1; up = up.slice(0, -1)) {
        const by = over(up);
        if (by?.k !== 'bin' || (by.op !== '&&' && by.op !== '||')) return undefined;
    }
    return at;
}

interface Look {
    says?: Speech['says'];
    turns?: Speech['turns'];
    names?: Record<string, number>;
    /** The place that's being filled. */
    on?: string;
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
        const inside = typeof v === 'string' ? [look.turns?.[v]?.[0] ?? v] : sentence(v, w.path, look.says);
        const id = spell(p.id, w.path);
        const k = typeof v === 'string' ? undefined : look.names?.[nameOf(v) ?? ''];
        const plain = inside.every(x => typeof x === 'string');
        const own = typeof v === 'object' && v.k === 'bin' ? v.op : undefined;
        const chained = !!own && own === op && CHAINS.has(own);
        return (
            <Fragment key={i}>
                {i > 0 && <wbr />}
                <span className="slot" data-slot={id} data-on={look.on === id || undefined} data-open={(typeof v === 'object' && isHole(v)) || undefined} data-deep={deep % 2 || undefined} data-chained={chained || undefined} data-full={!plain || undefined} data-k={k ? '' : undefined} style={ink(k)}>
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
    at: readonly { line: number; name: string; k?: number; tone?: Tone }[];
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
    const [signs, setSigns] = useState(false);
    const [drag, setDrag] = useState<{ what: string; w: number; row?: string }>();
    const press = useRef<{ pointer: number; x: number; y: number; dx: number; dy: number; w: number; what: string; moved: boolean; /** A finger that has begun to scroll. */ off?: boolean } | null>(null);
    const root = useRef<HTMLDivElement>(null);
    const view = useRef<HTMLDivElement>(null);
    const ghost = useRef<HTMLDivElement>(null);
    const list = useFlip<HTMLDivElement>();

    const rows = useMemo(() => rowsOf(all), [all]);
    const last = rows[rows.length - 1];
    const here = rows.find(r => r.key === caret);
    const spot = caret === 'top' ? 'top' : (here ?? last)?.key ?? 'top';
    const gapOf = (key?: string): Gap => (key === 'top' ? TOP : rows.find(r => r.key === key)?.gap ?? last?.gap ?? TOP);

    const texts = useMemo(() => [...keys.map(k => (typeof k === 'string' ? k : k.text)), ...(speech.also ?? [])].filter(k => !speech.but?.includes(k)), [keys, speech]);
    const has = useMemo(() => stock(texts), [texts]);
    /** What the lines that are given put in the program's hands. */
    const given = useMemo(() => givenBy(before).filter(n => !speech.but?.includes(n)), [before, speech]);
    /** Names that only a piece brings with it: until it's laid there is nothing they'd stand for. */
    const brought = useMemo(() => has.pieces.flatMap(p => (p.k === 'let' ? [p.n.name] : p.k === 'for' && p.init?.k === 'let' ? p.init.all.map(n => n.name) : [])), [has]);
    const there = (name: string) => given.includes(name) || (!!says?.[name] && !brought.includes(name));

    const piece = slot && find(all, slot.id);
    const filled = piece && slot ? (part(piece, slot.path) as Expr | string | undefined) : undefined;
    const want = slot && filled !== undefined ? wanted(slot.path) : undefined;

    const write = (next: readonly Piece[], was: Tree = tree) => {
        const { text, lines } = together(next, tail);
        setPast(old => [...old.slice(-60), was]);
        keep({ text, all: next, lines });
        onChange(text);
    };
    const lay = (p: Piece, gap: Gap) => {
        const it = copyOf(p, all, gap, [...given, ...Object.keys(says ?? {}).filter(there)]);
        play('place');
        write(insert(all, gap, [it]));
        setCaret(String(it.id));
        const first = nextHole(it);
        setSigns(false);
        setSlot(first && { id: it.id, path: first });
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
        const open = to ?? (nextHole(next, slot.path) && { id: piece.id, path: nextHole(next, slot.path)! });
        // What a choice or a loop asks is seldom a name alone: it stays in hand, and the signs lie ready.
        const more = open || typeof e === 'string' ? undefined : unasked(next, slot.path);
        setSlot(open || (more && { id: piece.id, path: more }));
        if (!to) setSigns(!!more);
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
        const up = slot.path.slice(0, -1);
        const over = part(piece, up) as Expr | undefined;
        // A number below nought is one number.
        const path = over?.k === 'un' && over.op === '-' && !isHole(filled as Expr) ? up : slot.path;
        const e = part(piece, path) as Expr;
        const open = isHole(e);
        const alone = op === '!' || (op === '-' && open);
        const next: Expr = alone ? { k: 'un', op: op as '!' | '-', a: e, line: 0 } : { k: 'bin', op, a: e, b: hole(), line: 0 };
        play('key');
        const it = put(piece, path, next);
        write(change(all, piece.id, () => [it]));
        setSlot({ id: piece.id, path: [...path, alone || open ? 'a' : 'b'] });
        if (!alone) setSigns(false);
    };
    const rub = () => {
        if (!slot || !piece || want === 'name') {
            const row = here ?? (caret === 'top' ? undefined : last);
            return void (row && remove(row.p.id));
        }
        const e = filled as Expr;
        if (slot.typed && slot.typed.length > 1) return fill({ k: 'num', v: Number(slot.typed.slice(0, -1)), line: 0 }, { ...slot, typed: slot.typed.slice(0, -1) });
        if (!isHole(e)) return fill(hole(), { ...slot, typed: undefined });
        const up = slot.path.slice(0, -1);
        const over = part(piece, up) as Expr | undefined;
        if (over?.k !== 'bin' && over?.k !== 'un') return setSlot(undefined);
        play('key');
        write(change(all, piece.id, p => [put(p, up, over.k === 'bin' ? (slot.path[slot.path.length - 1] === 'a' ? over.b : over.a) : hole())]));
        setSlot({ id: piece.id, path: up });
    };
    const undo = () => {
        const was = past[past.length - 1];
        if (!was) return;
        play('key');
        setPast(past.slice(0, -1));
        setSlot(undefined);
        keep(was);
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
                setSigns(typeof e === 'object' && e.k === 'num' && !e.as);
                setSlot(slot && spell(slot.id, slot.path) === s.dataset.slot ? undefined : next);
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

    const look: Look = { says, turns: speech.turns, names, on: slot && spell(slot.id, slot.path) };
    const gone = drag && !drag.what.startsWith('+') ? new Set(flat([find(all, Number(drag.what))].filter(p => !!p)).map(p => p.id)) : undefined;
    const mark = drag ? drag.row : locked || slot ? undefined : spot;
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
    const draw = (r: Row) => {
        const { p } = r;
        const { kind, k } = shade(p, look);
        const said = reads(p, says, speech.turns);
        const deep = r.arms.length + (r.part === 'else' || (r.part === 'head' && p.k !== 'func') ? 1 : 0);
        const words = r.part === 'else' ? ['否则'] : r.part === 'foot' ? said.foot : r.part === 'mouth' ? undefined : said.head;
        const carry = p.k === 'func' ? undefined : p.id;
        const no = r.part === 'whole' || r.part === 'head' ? lines.get(p.id)! + before.length : '';
        if (r.part === 'mouth') return line(r.key, no, <span className="piece-mouth" />, { row: r, deep });
        return line(
            r.key,
            no,
            <>
                <span className={p.k === 'func' ? 'piece-hat' : 'brick'} data-carry={carry} data-kind={kind} data-part={r.part} data-thin={!words || undefined} data-k={k ? '' : undefined} style={k ? ink(k) : undefined}>
                    {r.part !== 'foot' && r.part !== 'else' && p.notes?.map(n => <small key={n}>{n.replace(/^\/[/*]\s*|\s*\*\/$/g, '')}</small>)}
                    {words && <Phrase words={words} p={p} look={look} />}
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
    const fits: Expr[] = [];
    if (want === 'value' || want === 'place') {
        const names = [...seen, ...given].map((name): Expr => ({ k: 'var', name, line: 0 }));
        for (const e of [...names, ...has.values.filter(known)]) if ((want === 'value' || e.k === 'var' || e.k === 'at' || (e.k === 'un' && e.op === '*')) && !fits.some(f => say(f) === say(e))) fits.push(e);
    }
    const free = want === 'name' ? [...new Set([...brought, ...has.values.flatMap(e => (e.k === 'var' && !known(e) ? [e.name] : [])), ...LETTERS])].filter(n => n !== filled && !seen.includes(n)).slice(0, 8) : [];
    const word = (e: Expr) => {
        // As it would stand in a piece, for its words are kept with its place.
        const p: Piece = { id: 0, line: 0, k: 'return', v: e };
        return { p, words: sentence(e, ['v'], says) };
    };
    const face = !want ? 0 : signs && want === 'value' ? 2 : 1;
    const tool = (text: ReactNode, label: string, act: () => void, off?: boolean) => (
        <button type="button" className="pad-key" data-sign="" aria-label={label} title={label} disabled={locked || off} onClick={act}>
            {text}
        </button>
    );
    const turn = (text: string, act: () => void) => (
        <button type="button" className="fit-turn" disabled={locked} onClick={act}>
            {text}
        </button>
    );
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
            <div className="fits" data-out={(drag && !drag.what.startsWith('+') && drag.row === undefined) || undefined} onMouseDown={e => e.preventDefault()}>
                <div data-on={face === 0 || undefined}>
                    {has.pieces.map((p, i) => {
                        const { kind, k } = shade(p, look);
                        return (
                            <button key={i} type="button" className="brick" data-carry={`+${i}`} data-kind={kind} data-k={k ? '' : undefined} style={k ? ink(k) : undefined} disabled={locked || !!tree.fault} onClick={() => lay(p, gapOf(spot))}>
                                <Phrase words={inShort(p, says)} p={p} look={{ says, names }} />
                            </button>
                        );
                    })}
                    <span className="fit-end">
                        {tool('⌫', '删除', rub, !rows.length || spot === 'top')}
                        {tool(<Undo />, '撤销', undo, !past.length)}
                    </span>
                </div>
                <div data-on={face === 1 || undefined}>
                    {fits.map(e => {
                        const { p, words } = word(e);
                        const k = names?.[nameOf(e) ?? ''];
                        return (
                            <button key={say(e)} type="button" className="fit" data-k={k ? '' : undefined} style={ink(k)} disabled={locked} onClick={() => fill(e)}>
                                <Phrase words={words} p={p} look={{ says, names }} />
                            </button>
                        );
                    })}
                    {free.map(n => (
                        <button key={n} type="button" className="fit" disabled={locked} onClick={() => rename(n)}>
                            {n}
                        </button>
                    ))}
                    <span className="fit-end">
                        {want === 'value' && turn('数与运算', () => setSigns(true))}
                        {want !== 'name' && tool('⌫', '删除', rub)}
                        {turn('完成', () => setSlot(undefined))}
                    </span>
                </div>
                <div data-on={face === 2 || undefined} data-tens="">
                    {[...'0123456789'].map(d => (
                        <button key={d} type="button" className="fit" disabled={locked} onClick={() => digit(d)}>
                            {d}
                        </button>
                    ))}
                    {SIGNS.map(([op, text]) => (
                        <button key={op} type="button" className="fit" disabled={locked} onClick={() => sign(op)}>
                            {text}
                        </button>
                    ))}
                    <span className="fit-end">
                        {turn('名称', () => setSigns(false))}
                        {tool('⌫', '删除', rub)}
                        {turn('完成', () => setSlot(undefined))}
                    </span>
                </div>
            </div>
            {held && (
                <div ref={ghost} className="brick brick-ghost" data-kind={shade(held, look).kind} data-k={shade(held, look).k ? '' : undefined} style={{ maxWidth: 220, ...ink(shade(held, look).k) }} aria-hidden="true">
                    {aloud(reads(held, says).head, held, says)}
                </div>
            )}
        </div>
    );
}
