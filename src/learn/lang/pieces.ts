import { HOLE, LEVELS, parse, TYPES, unclosed, type Expr, type Named, type Stmt } from './parse.ts';

/* A program in pieces, for whoever puts one together without writing it. What
   is kept and what is run is always the text: it's taken apart to be shown,
   and each time a piece has been laid, moved or filled it's written out again,
   one piece to a line. */

export type Piece = { id: number; line: number; notes?: readonly string[] } & (
    | { k: 'func'; head: string; name: string; args: readonly string[]; a: Piece[] }
    | { k: 'do'; e: Expr }
    | { k: 'let'; n: Named }
    | { k: 'if'; if: Expr; a: Piece[]; b?: Piece[] }
    /** `last`: it asks after each round. `bare`: it does nothing but wait. */
    | { k: 'while'; if: Expr; a: Piece[]; last?: true; bare?: true }
    | { k: 'for'; init?: Stmt; if?: Expr; next?: Expr; a: Piece[]; bare?: true }
    | { k: 'break' | 'continue' }
    | { k: 'return'; v?: Expr }
);
/** A place between two pieces: the `i`th inside `of`, or in the program itself where that's 0. */
export interface Gap {
    of: number;
    part: 'a' | 'b';
    i: number;
}

/* ── from text to pieces ── */

/** Where nobody asks what it comes to, one more is one more, however it's written. */
const plainly = (e: Expr): Expr => (e.k === 'step' ? { k: 'set', to: e.to, op: e.by > 0 ? '+=' : '-=', v: { k: 'num', v: 1, line: e.line }, line: e.line } : e);
let ids = 0;
const inside = (s: Stmt): Piece[] => (s.k === 'block' ? s.body.flatMap(inside) : [piece(s)].flat());
function piece(s: Exclude<Stmt, { k: 'block' }>): Piece | Piece[] {
    const it = { id: ++ids, line: s.line, ...(s.notes && { notes: s.notes }) };
    const bare = 'body' in s && s.body.k === 'block' && s.body.bare ? ({ bare: true } as const) : null;
    switch (s.k) {
        case 'do':
            return { ...it, k: 'do', e: plainly(s.e) };
        case 'let':
            return s.all.map((n, i) => ({ ...(i ? { id: ++ids, line: n.line } : it), k: 'let', n }));
        case 'if':
            return { ...it, k: 'if', if: s.if, a: inside(s.a), ...(s.b && { b: inside(s.b) }) };
        case 'while':
            return { ...it, k: 'while', if: s.if, a: inside(s.body), ...(s.first ? { last: true } : bare) };
        case 'for':
            return { ...it, k: 'for', init: s.init, if: s.if, next: s.next && plainly(s.next), a: inside(s.body), ...bare };
        case 'return':
            return { ...it, k: 'return', v: s.v };
        default:
            return { ...it, k: s.k };
    }
}
/** The text in pieces. `tail` closes its last function, where that brace is given and not the reader's own. */
export function apart(text: string, tail = false): Piece[] {
    const { body, funcs } = parse(tail ? `${text}\n}` : text, true);
    const all: Piece[] = [...body.flatMap(inside), ...funcs.map((f): Piece => ({ id: ++ids, line: f.line, ...(f.notes && { notes: f.notes }), k: 'func', head: f.head, name: f.name, args: f.args, a: inside(f.body) }))];
    return all.sort((x, y) => x.line - y.line);
}

/* ── and back ── */

export const BINDS: Readonly<Record<string, number>> = Object.fromEntries(LEVELS.flatMap((ops, i) => ops.map(op => [op, i + 1])));
const TIGHT = LEVELS.length + 1;

/** An expression as it's written; in brackets if it binds less tightly than `least`. */
export function say(e: Expr, least = 0): string {
    const wrap = (binds: number, text: string) => (binds < least ? `(${text})` : text);
    switch (e.k) {
        case 'num':
            return e.as ?? String(e.v);
        case 'str':
            return `"${e.v.replace(/\n/g, '\\n')}"`;
        case 'var':
            return e.name;
        case 'at':
            return `${e.name}[${say(e.i)}]${e.j ? `[${say(e.j)}]` : ''}`;
        case 'un':
            return wrap(TIGHT, `${e.op}${say(e.a, e.op === '-' && (e.a.k === 'un' || e.a.k === 'step') ? TIGHT + 1 : TIGHT)}`);
        case 'bin':
            return wrap(BINDS[e.op], `${say(e.a, BINDS[e.op])} ${e.op} ${say(e.b, BINDS[e.op] + 1)}`);
        case 'pick':
            return wrap(0, `${say(e.if, 1)} ? ${say(e.a)} : ${say(e.b)}`);
        case 'set':
            return wrap(0, `${say(e.to)} ${e.op} ${say(e.v)}`);
        case 'step': {
            const by = e.by > 0 ? '++' : '--';
            return wrap(TIGHT, e.post ? `${say(e.to)}${by}` : `${by}${say(e.to)}`);
        }
        case 'call':
            return `${e.name}(${e.args.map(a => say(a)).join(', ')})`;
    }
}
/** The same where it stands by itself: adding one has a sign of its own. */
const done = (e: Expr) => (e.k === 'set' && (e.op === '+=' || e.op === '-=') && e.v.k === 'num' && e.v.v === 1 && !e.v.as ? `${say(e.to)}${e.op[0]}${e.op[0]}` : say(e));
const named = (n: Named) => `${n.ptr ? '*' : ''}${n.name}${n.size === undefined ? '' : `[${n.size}]`}${n.init === undefined ? '' : ` = ${Array.isArray(n.init) ? `{${n.init.map(x => say(x)).join(', ')}}` : say(n.init)}`}`;
const opening = (s: Stmt | undefined) => (!s ? '' : s.k === 'let' ? `${s.all[0].type} ${s.all.map(named).join(', ')}` : s.k === 'do' ? done(s.e) : '');

/** An `else` written behind it would be taken for its own. */
const greedy = (p: Piece): boolean => (p.k === 'if' ? (p.b ? p.b.length === 1 && greedy(p.b[0]) : true) : (p.k === 'while' && !p.last) || p.k === 'for' ? p.a.length === 1 && greedy(p.a[0]) : false);

/** The pieces as text, and the line each of them begins on. */
export function together(all: readonly Piece[], tail = false): { text: string; lines: Map<number, number> } {
    const out: string[] = [];
    const lines = new Map<number, number>();
    const put = (body: readonly Piece[], deep: string): void => body.forEach(p => one(p, deep));
    /** What's inside of `head`; whether it ended in a brace, which is then still to be written. */
    const held = (head: string, body: readonly Piece[], deep: string, braces = body.length !== 1 || !!body[0].notes || body[0].k === 'let') => {
        out.push(`${deep}${head}${braces ? ' {' : ''}`);
        put(body, `${deep}  `);
        return braces;
    };
    const one = (p: Piece, deep: string, before = ''): void => {
        for (const n of p.notes ?? []) out.push(deep + n);
        lines.set(p.id, out.length + 1);
        switch (p.k) {
            case 'func':
                out.push(`${deep}${p.head} {`);
                if (p.a.length) put(p.a, `${deep}  `);
                else out.push(`${deep}  `);
                out.push(`${deep}}`);
                return;
            case 'do':
                out.push(`${deep}${before}${done(p.e)};`);
                return;
            case 'let':
                out.push(`${deep}${before}${p.n.type} ${named(p.n)};`);
                return;
            case 'if': {
                const long = held(`${before}if (${say(p.if)})`, p.a, deep, p.a.length !== 1 || !!p.a[0].notes || p.a[0].k === 'let' || (!!p.b && greedy(p.a[0])));
                if (!p.b) {
                    if (long) out.push(`${deep}}`);
                    return;
                }
                const other = `${long ? '} ' : ''}else`;
                if (p.b.length === 1 && p.b[0].k === 'if' && !p.b[0].notes) return one(p.b[0], deep, `${other} `);
                if (held(other, p.b, deep)) out.push(`${deep}}`);
                return;
            }
            case 'while':
                if (p.last) {
                    const long = held(`${before}do`, p.a, deep);
                    out.push(`${deep}${long ? '} ' : ''}while (${say(p.if)});`);
                } else if (!p.a.length && p.bare) out.push(`${deep}${before}while (${say(p.if)});`);
                else if (held(`${before}while (${say(p.if)})`, p.a, deep)) out.push(`${deep}}`);
                return;
            case 'for': {
                const head = `${before}for (${opening(p.init)}; ${p.if ? say(p.if) : ''}; ${p.next ? done(p.next) : ''})`;
                if (!p.a.length && p.bare) out.push(`${deep}${head};`);
                else if (held(head, p.a, deep)) out.push(`${deep}}`);
                return;
            }
            case 'return':
                out.push(`${deep}${before}return${p.v ? ` ${say(p.v)}` : ''};`);
                return;
            default:
                out.push(`${deep}${before}${p.k};`);
        }
    };
    put(all, '');
    if (tail) out.pop();
    return { text: out.join('\n'), lines };
}

/* ── one of them, taken hold of ── */

export type Path = readonly (string | number)[];
const PARTS = ['a', 'b'] as const;
type Held = { a?: Piece[]; b?: Piece[] };

/** Any part of a piece, however deep, and the piece with something else there. */
export const part = (x: unknown, path: Path): unknown => path.reduce<unknown>((o, k) => (o as Record<string | number, unknown> | undefined)?.[k], x);
export function put<T>(x: T, path: Path, v: unknown): T {
    if (!path.length) return v as T;
    const [k, ...rest] = path;
    const next = put((x as Record<string | number, unknown>)[k], rest, v);
    return (Array.isArray(x) ? x.map((old, i) => (i === Number(k) ? next : old)) : { ...x, [k]: next }) as T;
}

export function find(all: readonly Piece[], id: number): Piece | undefined {
    for (const p of all) {
        if (p.id === id) return p;
        for (const x of PARTS) {
            const it = find((p as Held)[x] ?? [], id);
            if (it) return it;
        }
    }
    return undefined;
}
/** Another piece in its stead, or several, or none. */
export function change(all: readonly Piece[], id: number, by: (p: Piece) => readonly Piece[]): Piece[] {
    return all.flatMap(p => {
        if (p.id === id) return by(p);
        let next = p;
        for (const x of PARTS) {
            const was = (p as Held)[x];
            if (was && find(was, id)) next = { ...next, [x]: change(was, id, by) } as Piece;
        }
        return [next];
    });
}
const spliced = (list: readonly Piece[], i: number, more: readonly Piece[]) => [...list.slice(0, i), ...more, ...list.slice(i)];
export const insert = (all: readonly Piece[], gap: Gap, more: readonly Piece[]): Piece[] =>
    gap.of ? change(all, gap.of, p => [{ ...p, [gap.part]: spliced((p as Held)[gap.part] ?? [], gap.i, more), ...('bare' in p && { bare: undefined }) } as Piece]) : spliced(all, gap.i, more);
export function move(all: readonly Piece[], id: number, gap: Gap): Piece[] {
    const it = find(all, id);
    if (!it || (gap.of && find([it], gap.of))) return [...all];
    // The old one keeps its place, under no name, until the new one stands in its own.
    return change(insert(change(all, id, p => [{ ...p, id: -1 }]), gap, [it]), -1, () => []);
}

/* ── how they stand under one another ── */

export interface Row {
    key: string;
    p: Piece;
    part: 'whole' | 'head' | 'else' | 'mouth' | 'foot';
    /** The pieces it's inside of, from the outermost; `top`: it's the first in there. */
    arms: { loop: boolean; top: boolean }[];
    /** Where something laid behind it goes. */
    gap: Gap;
}
export function rows(all: readonly Piece[]): Row[] {
    const out: Row[] = [];
    const walk = (list: readonly Piece[], of: number, side: 'a' | 'b', loops: readonly boolean[]) =>
        list.forEach((p, i) => {
            const row = (part: Row['part'], gap: Gap, arms = loops, top = !i && (part === 'head' || part === 'whole')) =>
                out.push({ key: `${p.id}${part === 'head' || part === 'whole' ? '' : part}${part === 'mouth' ? gap.part : ''}`, p, part, arms: arms.map((loop, k) => ({ loop, top: top && k === arms.length - 1 })), gap });
            const after: Gap = { of, part: side, i: i + 1 };
            if (p.k === 'func') {
                row('head', { of: p.id, part: 'a', i: 0 });
                return walk(p.a, p.id, 'a', []);
            }
            if (!('a' in p) || ('bare' in p && p.bare && !p.a.length)) return void row('whole', after);
            const inner = [...loops, p.k !== 'if'];
            const mouth = (x: 'a' | 'b', list: readonly Piece[]) => {
                if (list.length) walk(list, p.id, x, inner);
                else row('mouth', { of: p.id, part: x, i: 0 }, inner, true);
            };
            row('head', { of: p.id, part: 'a', i: 0 });
            mouth('a', p.a);
            if (p.k === 'if' && p.b) {
                row('else', { of: p.id, part: 'b', i: 0 });
                mouth('b', p.b);
            }
            row('foot', after);
        });
    walk(all, 0, 'a', []);
    return out;
}

/** Each of them has a number, from the first to the last, whatever lines they'd take as text. A function's heading has none. */
export function numbered(all: readonly Piece[]): Map<number, number> {
    const out = new Map<number, number>();
    const walk = (list: readonly Piece[]) =>
        list.forEach(p => {
            if (p.k !== 'func') out.set(p.id, out.size + 1);
            for (const x of PARTS) walk((p as Held)[x] ?? []);
        });
    walk(all);
    return out;
}
/** For every line of a text, the number of the piece it belongs to; 0 before the first. */
export function numberedLines(text: string, tail = false): number[] {
    const all = apart(text, tail);
    const nos = numbered(all);
    const on = new Map<number, number>();
    const walk = (list: readonly Piece[]) =>
        list.forEach(p => {
            const no = nos.get(p.id);
            if (no && !on.has(p.line)) on.set(p.line, no);
            for (const x of PARTS) walk((p as Held)[x] ?? []);
        });
    walk(all);
    let last = 0;
    return text.split('\n').map((_, i) => (last = on.get(i + 1) ?? last));
}

/* ── names ── */

const own = (s: Stmt | undefined) => (s?.k === 'let' ? s.all.map(n => n.name) : []);
/** What has been declared where a piece stands, or in front of a gap. */
export function inSight(all: readonly Piece[], at: number | Gap): string[] {
    const walk = (list: readonly Piece[], of: number, side: 'a' | 'b', seen: readonly string[]): readonly string[] | undefined => {
        let now = seen;
        for (let i = 0; i <= list.length; i++) {
            if (typeof at === 'object' && at.of === of && at.i === i && (!of || at.part === side)) return now;
            const p = list[i];
            if (!p) break;
            const more = p.k === 'func' ? [...now, ...p.args] : p.k === 'for' ? [...now, ...own(p.init)] : now;
            if (p.id === at) return more;
            for (const x of PARTS) {
                const it = (p as Held)[x] && walk((p as Held)[x]!, p.id, x, more);
                if (it) return it;
            }
            if (p.k === 'let') now = [...now, p.n.name];
        }
        return undefined;
    };
    return [...new Set(walk(all, 0, 'a', []) ?? [])].filter(n => n !== HOLE);
}

/** The names that the lines given over a program put in its hands. */
export function givenBy(lines: readonly string[]): string[] {
    const text = lines.join('\n').replace(/…/g, '');
    const open = unclosed(text);
    try {
        const all = apart(`${text}${'}'.repeat(open)}`);
        const last = all[all.length - 1];
        // The one that's still open is the one the reader writes.
        const inner = open && last?.k === 'func' ? [...last.args, ...inSight(all, { of: last.id, part: 'a', i: last.a.length })] : [];
        return [...new Set([...all.flatMap(p => (p.k === 'let' ? [p.n.name] : [])), ...inner])];
    } catch {
        return [];
    }
}

/* ── what there is to lay ── */

export const LETTERS = ['i', 'j', 'k', 'x', 'y', 't', 'm', 'q'];
const COUNTING = (name: string) => `for (int ${name} = 0; ${name} < ${HOLE}; ${name}++) {}`;
/** The code a key writes, made whole: what it leaves open is a hole. Nothing, if it's only a sign. */
function whole(key: string): { code: string; value?: true } | undefined {
    const text = key.replace(/│/g, HOLE).trim();
    const word = /^[A-Za-z_]\w*/.exec(text)?.[0];
    if (/^□.*;$/.test(text)) return { code: text };
    if (text === '=') return { code: `${HOLE} = ${HOLE};` };
    if (/^=\s*\d+;$/.test(text)) return { code: `${HOLE} ${text}` };
    if (/^(?:[&*][A-Za-z_]\w*|"[^"]*"|'[^']*')$/.test(text)) return { code: `${text};`, value: true };
    if (text === '++' || text === '--') return { code: `${HOLE}${text};` };
    if (/^[-+*/%]=$/.test(text)) return { code: `${HOLE} ${text} ${HOLE};` };
    if (/^\([A-Za-z_]/.test(text)) return { code: `${text};`, value: true };
    if (!word) return undefined;
    if (word === 'else') return { code: `if (${HOLE}) {} else {}` };
    if (word === 'if' || word === 'while') return { code: text === word ? `${word} (${HOLE}) {}` : text.endsWith(';') ? text : `${text} {}` };
    if (word === 'for') return { code: /;[^;]*;/.test(text) ? `${text} {}` : COUNTING(/int\s+(\w+)/.exec(text)?.[1] ?? 'i') };
    if (word === 'return') return { code: text.endsWith(';') ? text : `return ${HOLE};` };
    if (TYPES.includes(word)) return { code: text === word ? `${word} k = ${HOLE};` : text.endsWith(';') ? text : `${text} ${HOLE};` };
    if (text.endsWith('=')) return { code: `${text} ${HOLE};` };
    return text.endsWith(';') ? { code: text } : { code: `${text};`, value: true };
}
export interface Stock {
    pieces: Piece[];
    values: Expr[];
}
/** What the keys of a lab come to where nothing is typed. */
export function stock(keys: readonly string[]): Stock {
    const out: Stock = { pieces: [], values: [] };
    const seen = new Set<string>();
    for (const key of keys) {
        const it = whole(key);
        if (!it) continue;
        try {
            const [p] = apart(it.code);
            const name = `${it.value ? '' : ';'}${together([p]).text}`;
            if (!p || seen.has(name)) continue;
            seen.add(name);
            if (!it.value) out.pieces.push(p);
            else if (p.k === 'do') out.values.push(p.e);
        } catch {
            /* a sign among the keys that's nothing by itself */
        }
    }
    return out;
}
/** One name in place of another, wherever it's meant. */
export const renamed = <T>(x: T, from: string, to: string): T => {
    if (Array.isArray(x)) return x.map(y => renamed(y, from, to)) as T;
    if (!x || typeof x !== 'object') return x;
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'name' && v === from ? to : renamed(v, from, to)])) as T;
};
/** A piece of the stock, to be laid at this place: what it declares gets a name that isn't taken there. */
export function copyOf(p: Piece, all: readonly Piece[], gap: Gap, taken: readonly string[] = []): Piece {
    const names = [...inSight(all, gap), ...taken];
    const mine = p.k === 'let' ? p.n.name : p.k === 'for' ? own(p.init)[0] : undefined;
    const again = (x: Piece): Piece => ({ ...x, id: ++ids, ...('a' in x && { a: x.a.map(again) }), ...('b' in x && x.b && { b: x.b.map(again) }) }) as Piece;
    const it = again(p);
    if (!mine || mine === HOLE || !names.includes(mine)) return it;
    const free = LETTERS.find(l => !names.includes(l));
    return free ? renamed(it, mine, free) : it;
}

/* ── places to fill ── */

/** Every value there is in a piece, outermost first, by where it stands. What a call or an index is made of comes after it. */
export function values(p: Piece): { path: Path; e: Expr }[] {
    const out: { path: Path; e: Expr }[] = [];
    const walk = (e: Expr | undefined, path: Path) => {
        if (!e) return;
        out.push({ path, e });
        const go = (k: string) => walk((e as unknown as Record<string, Expr>)[k], [...path, k]);
        if (e.k === 'at') ['i', 'j'].forEach(go);
        else if (e.k === 'un') go('a');
        else if (e.k === 'bin') ['a', 'b'].forEach(go);
        else if (e.k === 'pick') ['if', 'a', 'b'].forEach(go);
        else if (e.k === 'set') ['to', 'v'].forEach(go);
        else if (e.k === 'step') go('to');
        else if (e.k === 'call') e.args.forEach((a, i) => walk(a, [...path, 'args', i]));
    };
    const init = (n: Named, path: Path) => (Array.isArray(n.init) ? n.init.forEach((x, i) => walk(x, [...path, 'init', i])) : walk(n.init, [...path, 'init']));
    switch (p.k) {
        case 'do':
            walk(p.e, ['e']);
            break;
        case 'let':
            init(p.n, ['n']);
            break;
        case 'if':
        case 'while':
            walk(p.if, ['if']);
            break;
        case 'for':
            if (p.init?.k === 'let') p.init.all.forEach((n, i) => init(n, ['init', 'all', i]));
            else if (p.init?.k === 'do') walk(p.init.e, ['init', 'e']);
            walk(p.if, ['if']);
            walk(p.next, ['next']);
            break;
        case 'return':
            walk(p.v, ['v']);
    }
    return out;
}
export const isHole = (e: Expr) => e.k === 'var' && e.name === HOLE;
export const hole = (line = 0): Expr => ({ k: 'var', name: HOLE, line });
