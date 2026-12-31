import { HOLE, type Expr } from './parse.ts';
import { apart, BINDS, isHole, part, say, values, type Path, type Piece } from './pieces.ts';

/* How a piece reads: a sentence with places in it. A lab says what its own
   calls and names are called; loops, choices and sums read alike in all. */

export interface Speech {
    /** What stands over the program, instead of the lines that are given; and under it. */
    head?: string;
    foot?: string;
    /** What a name, a call or an array is called, ① being its first argument or index. `go;` is how the
     *  call reads where it's a step of its own, `=go` where what it returns is kept in ① (its arguments
     *  are ② and so on), and `go{` where it's a function that is being written. Anything written out,
     *  such as `exit(1);` or `(cur + 1) % n`, goes before the same with places in it; and `(cur + │) % n`
     *  is said of every sum that is made like it, ① being what stands in the gap. */
    says?: Readonly<Record<string, string>>;
    /** A function whose heading can be pressed: for each way to write it, what stands in ① of `go{`, and how it's written then. */
    turns?: Readonly<Record<string, readonly [shown: string, next: string]>>;
    /** What can be laid besides what the keys write, as a key would write it. */
    also?: readonly string[];
    /** Keys, and names, that aren't wanted among the pieces. */
    but?: readonly string[];
    /** Names that are true or not by themselves, such as 「盘块 ① 空闲」. A condition may consist of one of
     *  them; anything else in it is still to be compared with something. */
    asks?: readonly string[];
    /** What a function is called in passing, where the lab tells of what came of it: as it stands, with
     *  its 「」 if a piece is meant. Without one, it's called what its piece says. */
    short?: Readonly<Record<string, string>>;
}
/** A place in a sentence: what's in it can be taken out, and something else put in. A sign between two values is one too. */
export interface Slot {
    path: Path;
    want: 'value' | 'place' | 'name' | 'head' | 'sign';
}
export type Word = string | Slot;

const MARKS = '①②③④⑤⑥';
const at = (path: Path, want: Slot['want'] = 'value'): Slot => ({ path, want });
/** What the sentence passes over isn't shown; what it knows nothing of comes after it. */
function fill(text: string, slots: readonly Slot[]): Word[] {
    const most = Math.max(-1, ...[...MARKS].map((m, i) => (text.includes(m) ? i : -1)));
    const left = new Set(slots.filter((_, i) => i > most));
    const out = text.split(/([①②③④⑤⑥])/).flatMap((x): Word[] => {
        const i = x.length === 1 ? MARKS.indexOf(x) : -1;
        if (i < 0) return x.trim() ? [x.trim()] : [];
        if (!slots[i]) return [];
        return [slots[i]];
    });
    return [...out, ...left];
}
const called = (name: string, slots: readonly Slot[], [open, close]: string): Word[] => [`${name}${open}`, ...slots.flatMap((s, i): Word[] => (i ? ['，', s] : [s])), close];

const SIGNS: Record<string, readonly [between: string, after?: string]> = {
    '+': ['+'],
    '-': ['−'],
    '*': ['×'],
    '/': ['÷', '的商'],
    '%': ['÷', '的余数'],
    '==': ['='],
    '!=': ['≠'],
    '<': ['<'],
    '<=': ['≤'],
    '>': ['>'],
    '>=': ['≥'],
    '&&': ['并且'],
    '||': ['或者'],
    '&': ['按位与'],
    '|': ['按位或'],
    '^': ['按位异或'],
    '<<': ['左移', '位'],
    '>>': ['右移', '位'],
};
/** How a sign is said between what stands on either side of it. */
export const between = (op: string) => SIGNS[op]?.[0] ?? op;
const WORDS: Record<string, string> = { true: '真', TRUE: '真', false: '假', FALSE: '假', NULL: '空' };

type Says = NonNullable<Speech['says']>;
const gapped = new WeakMap<Says, readonly { sum: Expr; gap: Path; text: string }[]>();
/** The sums that go by a name of their own, though something in them is open. */
function sums(says: Says) {
    const known = gapped.get(says);
    if (known) return known;
    const all = Object.entries(says).flatMap(([code, text]) => {
        if (!code.includes('│')) return [];
        const p: Piece = { id: 0, line: 0, k: 'return', v: (apart(`${code.replace('│', HOLE)};`)[0] as Extract<Piece, { k: 'do' }>).e };
        return [{ sum: p.v!, gap: nextHole(p)!.slice(1), text }];
    });
    gapped.set(says, all);
    return all;
}
/** The same, whatever stands in the gap. */
const alike = (a: unknown, b: unknown): boolean => {
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return a === b;
    if (isHole(a as Expr)) return true;
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => k === 'line' || alike((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
};

/** What an expression is made of; one word alone if there's nothing in it to be changed. */
export function sentence(e: Expr, path: Path, says: Speech['says'] = {}): Word[] {
    const go = (...k: Path) => at([...path, ...k]);
    const whole = e.k === 'var' || e.k === 'num' || e.k === 'str' ? undefined : says[say(e)];
    if (whole) return [whole];
    const like = e.k === 'bin' && sums(says).find(s => alike(s.sum, e));
    if (like) return fill(like.text, [go(...like.gap)]);
    switch (e.k) {
        case 'num':
            return [e.as ? WORDS[e.as] ?? e.as : String(e.v)];
        case 'str':
            return [`「${e.v}」`];
        case 'var':
            return [e.name === HOLE ? '' : says[e.name] ?? e.name];
        case 'at': {
            const slots = [go('i'), ...(e.j ? [go('j')] : [])];
            return says[e.name] ? fill(says[e.name], slots) : e.j ? [`${e.name}[`, slots[0], '][', slots[1], ']'] : called(e.name, slots, '[]');
        }
        case 'call': {
            const slots = e.args.map((_, i) => go('args', i));
            return says[e.name] ? fill(says[e.name], slots) : slots.length ? called(e.name, slots, '()') : [`${e.name}()`];
        }
        case 'un':
            if (e.op === '*' || e.op === '&') return [go('a'), e.op === '*' ? '所指的变量' : '的地址'];
            return [e.op === '!' ? '非' : e.op === '-' ? '−' : e.op, go('a')];
        case 'bin': {
            const after = SIGNS[e.op][1];
            return [go('a'), at([...path, 'op'], 'sign'), go('b'), ...(after ? [after] : [])];
        }
        case 'pick':
            return [go('if'), '成立时取', go('a'), '，否则取', go('b')];
        case 'set':
            return e.op === '=' ? [at([...path, 'to'], 'place'), '记下', go('v')] : [at([...path, 'to'], 'place'), e.op, go('v')];
        case 'step':
            return e.post ? [at([...path, 'to'], 'place'), e.by > 0 ? '（随后加 1）' : '（随后减 1）'] : [e.by > 0 ? '加 1 之后的' : '减 1 之后的', at([...path, 'to'], 'place')];
    }
}

const SETS: Record<string, string> = { '=': '把 ① 改为 ②', '+=': '把 ① 加上 ②', '-=': '把 ① 减去 ②', '*=': '把 ① 乘以 ②', '/=': '把 ① 除以 ② ，取商', '%=': '把 ① 除以 ② ，取余数' };
/** Something that's done, and not asked for its value. */
function deed(e: Expr, path: Path, says: Speech['says'] = {}): Word[] {
    if (e.k === 'call') {
        const whole = says[`${say(e)};`];
        if (whole) return [whole];
        if (says[`${e.name};`]) return fill(says[`${e.name};`], e.args.map((_, i) => at([...path, 'args', i])));
    }
    if (e.k === 'set' && e.op === '=' && e.v.k === 'call') {
        const to = at([...path, 'to'], 'place');
        const whole = says[`=${say(e.v)}`];
        if (whole) return fill(whole, [to]);
        if (says[`=${e.v.name}`]) return fill(says[`=${e.v.name}`], [to, ...e.v.args.map((_, i) => at([...path, 'v', 'args', i]))]);
    }
    if (e.k === 'set') return fill(SETS[e.op] ?? `① ${e.op} ②`, [at([...path, 'to'], 'place'), at([...path, 'v'])]);
    if (e.k === 'call') return sentence(e, path, says);
    // Worked out for what happens on the way.
    const asks = (e.k === 'bin' && (e.op === '&&' || e.op === '||')) || (e.k === 'un' && e.op === '!');
    return [asks ? '判断' : '计算', at(path)];
}

/** The sentence a piece begins with, and the one that ends it, if there is one. */
export function reads(p: Piece, says: Speech['says'] = {}, turns?: Speech['turns']): { head: Word[]; foot?: Word[] } {
    switch (p.k) {
        case 'func': {
            const text = says[`${p.name}{`] ?? says[`${p.name};`] ?? says[p.name];
            if (turns?.[p.head]) return { head: fill(text ?? `${p.name}(①)`, [at(['head'], 'head')]) };
            return { head: [text ? text.replace(/[①②③④⑤⑥]/g, m => p.args[MARKS.indexOf(m)] ?? '') : `${p.name}(${p.args.join(', ')})`] };
        }
        case 'do':
            return { head: deed(p.e, ['e'], says) };
        case 'let':
            if (p.n.ptr) return { head: ['设', at(['n', 'name'], 'name'), ...(p.n.init ? ['为地址', at(['n', 'init'])] : ['，用来存放地址'])] };
            if (p.n.size !== undefined) return { head: ['设', at(['n', 'name'], 'name'), `为 ${p.n.size} 个数`, ...(Array.isArray(p.n.init) ? p.n.init.flatMap((_, i): Word[] => ['，', at(['n', 'init', i])]).slice(1) : [])] };
            return { head: p.n.init ? ['设', at(['n', 'name'], 'name'), '为', at(['n', 'init'])] : ['设', at(['n', 'name'], 'name')] };
        case 'if':
            return { head: ['如果', at(['if'])] };
        case 'while':
            if (p.last) return { head: ['重复'], foot: ['当', at(['if']), '时再次重复'] };
            return { head: ['当', at(['if']), p.bare && !p.a.length ? '时一直等待' : '时重复'] };
        case 'for': {
            const { init, next } = p;
            const from: Word[] =
                init?.k === 'let' && init.all.length === 1 && init.all[0].init && !Array.isArray(init.all[0].init)
                    ? [at(['init', 'all', 0, 'name'], 'name'), '从', at(['init', 'all', 0, 'init']), '起，']
                    : init?.k === 'do' && init.e.k === 'set' && init.e.op === '='
                      ? [at(['init', 'e', 'to'], 'place'), '从', at(['init', 'e', 'v']), '起，']
                      : [];
            const same = next?.k === 'set' && from.length && (next.op === '+=' || next.op === '-=');
            const by: Word[] = !next ? [] : same ? [next.op === '+=' ? '，每次加' : '，每次减', at(['next', 'v'])] : ['，每次', ...deed(next, ['next'], says)];
            return { head: [...from, ...(p.if ? ['当', at(['if']), '时重复'] : ['一直重复']), ...by] };
        }
        case 'break':
            return { head: ['跳出重复'] };
        case 'continue':
            return { head: ['开始下一次重复'] };
        case 'return':
            if (!p.v) return { head: [says['return;'] ?? '结束'] };
            return { head: says[`return ${say(p.v)};`] ? [says[`return ${say(p.v)};`]] : fill(says.return ?? '结束，结果为 ①', [at(['v'])]) };
    }
}
/** On the piece while it still lies among the others: a loop that counts would be too long there. */
export function inShort(p: Piece, says?: Speech['says']): Word[] {
    const by = p.k === 'for' && p.next?.k === 'set' && (p.next.op === '+=' || p.next.op === '-=') && p.next.v.k !== 'var' ? p.next : undefined;
    if (p.k === 'for' && p.init?.k === 'let' && by) return [`${p.init.all[0].name} 逐次${by.op === '+=' ? '加' : '减'} ${say(by.v)}，重复`];
    return p.k === 'if' && p.b ? [...reads(p, says).head, '否则'] : reads(p, says).head;
}

/** The next place in it that is still empty, after `from`. */
export function nextHole(p: Piece, from?: Path): Path | undefined {
    const holes = values(p).filter(v => v.e.k === 'var' && v.e.name === HOLE);
    if (!from) return holes[0]?.path;
    const all = values(p).map(v => v.path.join('.'));
    const i = all.indexOf(from.join('.'));
    return (holes.find(h => all.indexOf(h.path.join('.')) > i) ?? holes[0])?.path;
}

/* ── spoken of ── */

/** Whether an operand has to be set off where there's nothing but the words to show what belongs together. */
const apartFrom = (p: Piece, path: Path) => {
    const [e, over] = [part(p, path), part(p, path.slice(0, -1))] as (Expr | undefined)[];
    return e?.k === 'bin' && over?.k === 'bin' && (BINDS[e.op] < BINDS[over.op] || (BINDS[e.op] === BINDS[over.op] && path[path.length - 1] === 'b'));
};
/** A sentence as running text: its places are filled with what's in them, or left out. */
export const aloud = (words: readonly Word[], p: Piece, says?: Speech['says']): string =>
    words
        .map(w => {
            if (typeof w === 'string') return w;
            const v = part(p, w.path) as Expr | string;
            const text = typeof v === 'string' ? (w.want === 'sign' ? between(v) : v) : aloud(sentence(v, w.path, says), p, says) || '…';
            return apartFrom(p, w.path) ? `（${text}）` : text;
        })
        .join(' ');
/** What's in a place stands a little apart, as it does on the piece, but not next to a full-width sign. */
const closed = (text: string) => text.replace(/\s+(?=[，）])|(?<=[（，])\s+/g, '');
const NAMED = /^([A-Za-z_]\w*)(?:\(\))?;?$/;
const MARKED = /[①②③④⑤⑥]/;
/** What's no program by itself, but is spoken of all the same. */
const PARTS: Readonly<Record<string, string>> = { if: '如果', else: '否则', while: '当 … 时重复', for: '逐次加 1，重复', '&&': '并且', '||': '或者', '!': '非', '/': '÷ … 的商', '%': '÷ … 的余数', '==': '=', '!=': '≠', '<=': '≤', '>=': '≥' };

/** What a bit of code is called where the program is in pieces, and the piece it is, if it's one. `plain`: these are
 *  the lab's own words and not a piece's. Nothing, if it has no name there but its own. */
export function spoken(code: string, { says = {}, short = {} }: Speech): { text: string; p?: Piece; plain?: true } | undefined {
    const text = code.trim();
    if (PARTS[text]) return { text: PARTS[text] };
    // The rest of a condition, with the sign it's joined on by.
    const [, sign, rest] = /^(&&|\|\||[=!<>]=)\s*(.+)$/.exec(text) ?? [];
    if (sign) return { text: closed(`${PARTS[sign]} ${spoken(rest, { says, short })?.text ?? rest}`) };
    const name = NAMED.exec(text)?.[1];
    if (name && short[name]) return { text: short[name], plain: true };
    let p: Piece | undefined;
    try {
        const all = apart(/[;}]$/.test(text) ? text : `${text};`);
        if (all.length === 1) p = all[0];
    } catch {
        return undefined;
    }
    if (name && (!p || p.k === 'do')) {
        const word = [says[`${name}();`], says[`${name};`], says[`=${name}`], says[name], says[`${name}{`]].find(Boolean);
        // One that says no more than the name does is the name's own place.
        if (!word || new RegExp(`(^|[^A-Za-z_])${name}($|\\W)`).test(word)) return undefined;
        const called = MARKED.test(word) || word !== says[name];
        return { text: closed(word.replace(/[①②③④⑤⑥]/g, '…').replace(/^\s*…\s*|[，\s]*…\s*$/g, '')), ...(called && { p: { id: 0, line: 1, k: 'do', e: { k: 'call', name, args: [], line: 1 } } }) };
    }
    if (!p) return undefined;
    const step = p.k !== 'do' || /;$/.test(text) || !!says[`${text};`] || (p.e.k === 'call' ? !!says[`${p.e.name};`] : p.e.k === 'set');
    /** A step with all that's in it. */
    const whole = (x: Piece): string => {
        const { head, foot } = reads(x, says);
        return [aloud(head, x, says), ...('a' in x ? x.a.map(whole) : []), ...(x.k === 'if' && x.b ? ['否则', ...x.b.map(whole)] : []), ...(foot ? [aloud(foot, x, says)] : [])].join('，');
    };
    const words = closed(step ? whole(p) : aloud(sentence((p as Extract<Piece, { k: 'do' }>).e, ['e'], says), p, says));
    return words.replace(/\s/g, '') === text.replace(/[\s;]/g, '') ? undefined : { text: words, ...(step && { p }) };
}
