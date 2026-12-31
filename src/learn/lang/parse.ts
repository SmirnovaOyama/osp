/* A little C, as it's written on a blackboard: whole numbers, arrays of them,
   if, while, for, and calls. Readers type it in a lab, so what's wrong with it
   is said in a sentence, with the line it's on. */

/** What's wrong with a piece of code, and where: lines count from 1. */
export class Fault extends Error {
    line: number;
    constructor(line: number, says: string) {
        super(says);
        this.line = line;
    }
}

/** What stands where nothing has been put yet: a program with one in it can be read, and not run. */
export const HOLE = '□';

export type Expr = { line: number } & (
    | { k: 'num'; v: number; /** As it was written, where that isn't its figures. */ as?: string }
    | { k: 'str'; v: string }
    | { k: 'var'; name: string }
    | { k: 'at'; name: string; i: Expr; /** Its second index, in a table. */ j?: Expr }
    | { k: 'un'; op: string; a: Expr }
    | { k: 'bin'; op: string; a: Expr; b: Expr }
    | { k: 'pick'; if: Expr; a: Expr; b: Expr }
    | { k: 'set'; to: Place; op: string; v: Expr }
    | { k: 'step'; to: Place; by: 1 | -1; post: boolean }
    | { k: 'call'; name: string; args: Expr[] }
);
export type Place = Extract<Expr, { k: 'var' | 'at' }>;
export interface Named {
    line: number;
    name: string;
    type: string;
    /** It holds an address. */
    ptr?: true;
    size?: number;
    init?: Expr | Expr[];
}
export type Stmt = { line: number; /** The remarks that stand before it. */ notes?: string[] } & (
    | { k: 'do'; e: Expr }
    | { k: 'let'; all: Named[] }
    | { k: 'if'; if: Expr; a: Stmt; b?: Stmt }
    | { k: 'while'; if: Expr; body: Stmt; first?: true }
    | { k: 'for'; init?: Stmt; if?: Expr; next?: Expr; body: Stmt }
    | { k: 'block'; body: Stmt[]; /** Nothing but a `;`. */ bare?: true }
    | { k: 'break' | 'continue' }
    | { k: 'return'; v?: Expr }
);
export interface Func {
    line: number;
    /** Everything before its first brace. */
    head: string;
    notes?: string[];
    name: string;
    args: string[];
    body: Stmt;
}

/* ── words ── */

interface Tok {
    t: 'num' | 'id' | 'str' | 'op' | 'end';
    v: string;
    line: number;
    /** Where it begins. */
    at: number;
    notes?: string[];
}
export const TYPES = ['int', 'bool', 'char', 'void', 'semaphore', 'pid_t', 'long', 'unsigned'];
export const WORDS = [...TYPES, 'if', 'else', 'while', 'do', 'for', 'break', 'continue', 'return', 'true', 'false', 'TRUE', 'FALSE', 'NULL'];
const VALUES: Record<string, number> = { true: 1, false: 0, TRUE: 1, FALSE: 0, NULL: 0 };
const OPS = ['<<=', '>>=', '&&', '||', '==', '!=', '<=', '>=', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', ...'+-*/%<>=!&|^~()[]{};,?:.'];

/** Keys pressed while the keyboard is set to Chinese, or tidied by a phone: they're taken for what was meant. */
const MEANT: Record<string, string> = { '\u3000': ' ', '\u00a0': ' ', '“': '"', '”': '"', '‘': "'", '’': "'", '【': '[', '】': ']', '《': '<', '》': '>', '、': '/', '。': '.', '–': '-' };
export const plain = (text: string) =>
    text
        .replace(/——|—/g, '--')
        .replace(/[\uff01-\uff5e]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
        .replace(/[\u3000\u00a0“”‘’【】《》、。–]/g, c => MEANT[c]);

function words(source: string): Tok[] {
    const s = plain(source);
    const out: Tok[] = [];
    let line = 1;
    let notes: string[] | undefined;
    const put = (t: Tok['t'], v: string, at: number) => {
        out.push({ t, v, line, at, ...(notes && { notes }) });
        notes = undefined;
    };
    for (let i = 0; i < s.length; ) {
        const c = s[i];
        if (c === '\n') line++;
        if (/\s/.test(c)) {
            i++;
            continue;
        }
        if (s.startsWith('//', i)) {
            const from = i;
            while (i < s.length && s[i] !== '\n') i++;
            (notes ??= []).push(s.slice(from, i).trimEnd());
            continue;
        }
        if (s.startsWith('/*', i)) {
            const end = s.indexOf('*/', i + 2);
            if (end < 0) throw new Fault(line, '注释「/*」没有以「*/」结束。');
            line += s.slice(i, end).split('\n').length - 1;
            (notes ??= []).push(s.slice(i, end + 2));
            i = end + 2;
            continue;
        }
        const id = /^(?:[A-Za-z_]\w*|□)/.exec(s.slice(i, i + 64))?.[0];
        if (id) {
            put('id', id, i);
            i += id.length;
            continue;
        }
        const num = /^(0x[\da-fA-F]+|0b[01]+|\d+)/.exec(s.slice(i, i + 40))?.[0];
        if (num) {
            if (/^[\w.]/.test(s[i + num.length] ?? '')) throw new Fault(line, `「${/^[\w.]+/.exec(s.slice(i))![0]}」不是一个整数。`);
            put('num', num, i);
            i += num.length;
            continue;
        }
        if (c === '"' || c === "'") {
            const end = s.indexOf(c, i + 1);
            if (end < 0 || s.slice(i, end).includes('\n')) throw new Fault(line, '引号没有成对出现。');
            const text = s.slice(i + 1, end).replace(/\\n/g, '\n');
            put(c === "'" && text.length === 1 && /\d/.test(text) ? 'num' : 'str', text, i);
            i = end + 1;
            continue;
        }
        const op = OPS.find(o => s.startsWith(o, i));
        if (!op) throw new Fault(line, `代码中不能出现「${c}」。`);
        put('op', op, i);
        i += op.length;
    }
    put('end', '', s.length);
    return out;
}

/* ── sentences ── */

/** Loosest first: each row binds tighter than the one before it. */
export const LEVELS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '<=', '>', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
const SETS = ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='];

/** How many braces are open at its end. */
export const unclosed = (source: string) => words(source).reduce((n, t) => n + (t.t !== 'op' ? 0 : t.v === '{' ? 1 : t.v === '}' ? -1 : 0), 0);

/** `raw`: with its stars and ampersands, which mean nothing to whoever runs it (run.ts). */
export function parse(source: string, raw = false): { body: Stmt[]; funcs: Func[] } {
    const all = words(source);
    let i = 0;
    const now = () => all[i];
    const last = () => all[Math.max(0, i - 1)];
    const is = (v: string) => now().v === v && (now().t === 'op' || now().t === 'id');
    const take = (v: string) => is(v) && !!all[i++];
    const shown = (t: Tok) => (t.t === 'end' ? '代码到此结束' : `此处却是「${t.t === 'str' ? `"${t.v}"` : t.v}」`);
    /** What has to come next. If it's missing, it's missing at the end of the line before. */
    const need = (v: string, after?: string) => {
        if (take(v)) return;
        const at = last();
        if (v === ';') throw new Fault(at.line, `第 ${at.line} 行的「${at.v}」之后缺少「;」。`);
        throw new Fault(at.line, `第 ${at.line} 行${after ? `的${after}` : ''}缺少「${v}」，${shown(now())}。`);
    };
    const isType = (t = now()) => t.t === 'id' && TYPES.includes(t.v);

    const place = (e: Expr): Place => {
        if (e.k === 'var' || e.k === 'at') return e;
        // What an address leads to, which nobody has to run.
        if (raw && e.k === 'un' && e.op === '*') return e as unknown as Place;
        throw new Fault(e.line, '赋值号的左边必须是一个变量。');
    };
    const first = (): Expr => {
        const t = now();
        const { line } = t;
        if (t.t === 'num') {
            i++;
            return { k: 'num', v: Number(t.v), line, ...(/^0\w/.test(t.v) && { as: t.v }) };
        }
        if (t.t === 'str') {
            i++;
            return { k: 'str', v: t.v, line };
        }
        if (take('(')) {
            if (isType()) {
                // A cast changes nothing here.
                i++;
                need(')');
                return first();
            }
            const e = expr();
            need(')', '圆括号');
            return e;
        }
        if (take('++') || take('--')) {
            const by = last().v === '++' ? 1 : -1;
            return { k: 'step', to: place(first()), by, post: false, line };
        }
        if (is('!') || is('-') || is('~') || is('+') || is('&') || (raw && is('*'))) {
            i++;
            const a = first();
            // &S, as wait() and signal() are sometimes called: the thing itself is what's handed over.
            return t.v === '+' || (t.v === '&' && !raw) ? a : { k: 'un', op: t.v, a, line };
        }
        if (t.t !== 'id') throw new Fault(t.t === 'end' ? last().line : line, t.t === 'end' ? `第 ${last().line} 行的代码没有写完。` : `「${t.v}」不应当出现在此处。`);
        i++;
        if (t.v in VALUES) return { k: 'num', v: VALUES[t.v], line, as: t.v };
        if (WORDS.includes(t.v)) throw new Fault(line, `「${t.v}」不应当出现在此处。`);
        let e: Expr;
        if (take('(')) {
            const args: Expr[] = [];
            if (!is(')'))
                do args.push(expr());
                while (take(','));
            need(')', `函数「${t.v}」`);
            e = { k: 'call', name: t.v, args, line };
        } else if (take('[')) {
            const at = expr();
            need(']', `数组「${t.v}」`);
            e = { k: 'at', name: t.v, i: at, line };
            if (take('[')) {
                e.j = expr();
                need(']', `数组「${t.v}」`);
            }
        } else e = { k: 'var', name: t.v, line };
        if (is('.')) throw new Fault(line, '代码中没有结构体，因此不能使用「.」。');
        if (take('++') || take('--')) return { k: 'step', to: place(e), by: last().v === '++' ? 1 : -1, post: true, line };
        return e;
    };
    const binary = (level: number): Expr => {
        if (level === LEVELS.length) return first();
        let a = binary(level + 1);
        while (now().t === 'op' && LEVELS[level].includes(now().v)) {
            const { v: op, line } = all[i++];
            a = { k: 'bin', op, a, b: binary(level + 1), line };
        }
        return a;
    };
    const expr = (): Expr => {
        const a = binary(0);
        const { v: op, line, t } = now();
        if (t === 'op' && SETS.includes(op)) {
            i++;
            return { k: 'set', to: place(a), op, v: expr(), line };
        }
        if (take('?')) {
            const yes = expr();
            need(':', '条件表达式');
            return { k: 'pick', if: a, a: yes, b: expr(), line };
        }
        return a;
    };
    const named = (type: string): Named => {
        let ptr = false;
        while (take('*')) ptr = true;
        const t = now();
        if (t.t !== 'id' || WORDS.includes(t.v)) throw new Fault(t.line, `「${type}」之后应当是变量的名字，${shown(t)}。`);
        i++;
        const out: Named = { line: t.line, name: t.v, type, ...(ptr && { ptr }) };
        if (take('[')) {
            if (!is(']')) {
                if (now().t !== 'num') throw new Fault(t.line, `数组「${t.v}」的长度必须是一个整数。`);
                out.size = Number(all[i++].v);
            }
            need(']', `数组「${t.v}」`);
            out.size ??= -1;
        }
        if (take('=')) {
            if (take('{')) {
                const list: Expr[] = [];
                while (!is('}')) {
                    list.push(expr());
                    if (!take(',')) break;
                }
                need('}', `数组「${t.v}」`);
                out.init = list;
                if (out.size === -1) out.size = list.length;
            } else out.init = expr();
        }
        if (out.size === -1) throw new Fault(t.line, `数组「${t.v}」没有写明长度。`);
        return out;
    };
    const lets = (): Stmt => {
        const { v: type, line } = all[i++];
        const list = [named(type)];
        while (take(',')) list.push(named(type));
        return { k: 'let', all: list, line };
    };
    const test = (what: string) => {
        need('(', what);
        const e = expr();
        need(')', what);
        return e;
    };
    const stmt = (): Stmt => {
        const { notes } = now();
        const s = statement();
        return notes ? { ...s, notes } : s;
    };
    const statement = (): Stmt => {
        const { line } = now();
        if (take('{')) {
            const body: Stmt[] = [];
            while (!is('}')) {
                if (now().t === 'end') throw new Fault(line, `第 ${line} 行的「{」没有与之配对的「}」。`);
                body.push(stmt());
            }
            i++;
            return { k: 'block', body, line };
        }
        if (take(';')) return { k: 'block', body: [], line, bare: true };
        if (take('if')) {
            const c = test('「if」');
            const a = stmt();
            return { k: 'if', if: c, a, b: take('else') ? stmt() : undefined, line };
        }
        if (take('while')) return { k: 'while', if: test('「while」'), body: stmt(), line };
        if (take('do')) {
            const body = stmt();
            need('while', '「do」');
            const c = test('「while」');
            need(';');
            return { k: 'while', if: c, body, first: true, line };
        }
        if (take('for')) {
            need('(', '「for」');
            const init: Stmt | undefined = is(';') ? undefined : isType() ? lets() : { k: 'do', e: expr(), line };
            need(';');
            const c = is(';') ? undefined : expr();
            need(';');
            const next = is(')') ? undefined : expr();
            need(')', '「for」');
            return { k: 'for', init, if: c, next, body: stmt(), line };
        }
        if (is('break') || is('continue')) {
            const k = all[i++].v as 'break' | 'continue';
            need(';');
            return { k, line };
        }
        if (take('return')) {
            if (is('}') || now().t === 'end') throw new Fault(line, `第 ${line} 行的「return」之后缺少返回值或「;」。`);
            const v = is(';') ? undefined : expr();
            need(';');
            return { k: 'return', v, line };
        }
        if (is('}')) throw new Fault(line, `第 ${line} 行的「}」没有与之配对的「{」。`);
        if (is('else')) throw new Fault(line, `第 ${line} 行的「else」之前没有「if」。`);
        const s: Stmt = isType() ? lets() : { k: 'do', e: expr(), line };
        need(';');
        return s;
    };

    const body: Stmt[] = [];
    const funcs: Func[] = [];
    while (now().t !== 'end') {
        const [a, b, c] = [all[i], all[i + 1], all[i + 2]];
        if (!isType(a) || b?.t !== 'id' || c?.v !== '(') {
            body.push(stmt());
            continue;
        }
        i += 3;
        const args: string[] = [];
        while (!is(')')) {
            if (isType()) i++;
            while (raw && take('*'));
            if (now().t === 'end') throw new Fault(b.line, `函数「${b.v}」缺少「)」。`);
            if (now().t === 'id') args.push(all[i++].v);
            if (take('[')) need(']');
            if (!take(',')) break;
        }
        need(')', `函数「${b.v}」`);
        if (!is('{')) throw new Fault(b.line, `函数「${b.v}」缺少「{」。`);
        const head = plain(source).slice(a.at, now().at).replace(/\s+/g, ' ').trim();
        funcs.push({ line: a.line, head, ...(a.notes && { notes: a.notes }), name: b.v, args, body: stmt() });
    }
    return { body, funcs };
}
