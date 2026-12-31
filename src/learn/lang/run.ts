import { Fault, HOLE, parse, type Expr, type Func, type Place, type Stmt } from './parse.ts';

/* The little C, run. Code becomes small operations, and only some of them can
   be noticed by another process: reading or writing what is shared, and the
   calls a lab provides. Between two of those nobody can come in, so a process
   always rests in front of the next one. That's what lets a lab stop it there,
   let another go first, and try every order there is (explore.ts). */

export type Cell = number | string;

/** What a call is handed for an argument it may change: the place itself. */
export interface Ref {
    get: () => number;
    set: (v: number) => void;
}
export interface Cx<H> {
    who: number;
    host: H;
    world: World<H>;
    /** Another process just like this one, from here on: 0 is what the call gives it. Its number comes back. */
    fork: () => number;
    /** This process goes no further. */
    exit: () => void;
}
/** Something the lab itself can do for the code. It's done in one go. */
export interface Call<H = unknown> {
    takes: number | [least: number, most: number];
    /** Which arguments are places, counted from 0. */
    refs?: number[];
    /** Whether it can go through now. While it can't, the process waits. */
    can?: (args: never[], cx: Cx<H>) => boolean;
    run: (args: never[], cx: Cx<H>) => Cell | void;
    /** Nobody could notice it: not a step of its own. */
    quiet?: true;
}
export interface Env<H = unknown> {
    /** What all the processes see: a number, or an array of them. */
    shared?: Record<string, number | readonly number[]>;
    /** Those of them that only P and V may touch. */
    semaphores?: readonly string[];
    /** What each process has for itself from the start: its own number, say. */
    given?: readonly string[];
    calls?: Record<string, Call<H>>;
}

type OpName = 'push' | 'pop' | 'dup' | 'get' | 'put' | 'geta' | 'puta' | 'load' | 'store' | 'loada' | 'storea' | 'addr' | 'un' | 'bin' | 'go' | 'unless' | 'when' | 'call' | 'sub' | 'ret' | 'end';
interface Op {
    op: OpName;
    line: number;
    /** Which of the sources it's from. */
    of: number;
    a?: number;
    b?: number;
    v?: Cell;
    name?: string;
}
export interface Program<H = unknown> {
    ops: Op[];
    /** Where each source begins. */
    entries: number[];
    /** Where each function begins, and how many arguments it takes. */
    funcs: Map<string, { at: number; takes: number }>;
    env: Env<H>;
    /** Every place in memory, by name. */
    places: Map<string, { at: number; size?: number }>;
}
export interface Proc {
    /** The operation it's in front of. */
    at: number;
    stack: Cell[];
    frames: { back: number; vars: Cell[] }[];
    over: boolean;
}
export interface World<H = unknown> {
    mem: number[];
    procs: Proc[];
    host: H;
}
/** One step, as somebody watching would tell it. */
export interface Did {
    who: number;
    line: number;
    of: number;
    what: 'read' | 'write' | 'call';
    /** `count`, `flag[1]`, or the call's name. */
    name: string;
    value?: Cell;
    args?: Cell[];
}

/* ── from code to operations ── */

/** How many slips of the finger apart two names are: a letter too many, too few, wrong, or two the wrong way round. */
const near = (one: string, other: string) => {
    const [a, b] = [one.toLowerCase(), other.toLowerCase()];
    const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i && j ? 0 : i + j)));
    for (let i = 1; i <= a.length; i++)
        for (let j = 1; j <= b.length; j++) {
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
    return d[a.length][b.length];
};
const empty = (line: number) => new Fault(line, `第 ${line} 行还有一处空格没有填写。`);
const unknown = (line: number, what: string, name: string, known: Iterable<string>) => {
    if (name === HOLE) return empty(line);
    const [best] = [...known].map(k => [near(name, k), k] as const).sort((a, b) => a[0] - b[0]);
    // Two names of one letter are always a slip apart, and that says nothing.
    const hint = best && best[0] < name.length && best[0] <= Math.max(1, Math.floor(name.length / 3)) ? `，与它相近的名字是「${best[1]}」` : '';
    return new Fault(line, `${what}「${name}」没有定义${hint}。`);
};

/** Everything the sources say, as one program. Throws a Fault for what can't be run. */
export function compile<H>(sources: string | readonly string[], env: Env<H> = {}): Program<H> {
    const places: Program['places'] = new Map();
    let size = 0;
    for (const [name, v] of Object.entries(env.shared ?? {})) {
        places.set(name, typeof v === 'number' ? { at: size } : { at: size, size: v.length });
        size += typeof v === 'number' ? 1 : v.length;
    }
    const ops: Op[] = [];
    const entries: number[] = [];
    const funcs: Program['funcs'] = new Map();
    const list = typeof sources === 'string' ? [sources] : sources;
    const parsed = list.map(s => parse(s));
    const all: Record<string, Func> = {};
    parsed.forEach(p => p.funcs.forEach(f => (all[f.name] = f)));

    parsed.forEach((p, of) => {
        const piece = (body: Stmt[], given: readonly string[]) => {
            const scopes: Map<string, { at: number; size?: number }>[] = [new Map()];
            let slots = 0;
            const own = (name: string, n?: number) => {
                const at = slots;
                slots += n ?? 1;
                scopes[scopes.length - 1].set(name, { at, size: n });
                return at;
            };
            given.forEach(g => own(g));
            const loops: { out: Op[]; again: Op[] }[] = [];
            const emit = (op: OpName, line: number, more: Partial<Op> = {}) => {
                const o: Op = { op, line, of, ...more };
                ops.push(o);
                return o;
            };
            const find = (name: string) => {
                for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(name)) return { ...scopes[i].get(name)!, mine: true };
                const p = places.get(name);
                return p && { ...p, mine: false };
            };
            const known = () => [...scopes.flatMap(s => [...s.keys()]), ...places.keys()];
            const where = (p: Place, call?: string) => {
                const it = find(p.name);
                if (!it) {
                    if (env.calls?.[p.name] || all[p.name]) throw new Fault(p.line, `「${p.name}」是一个函数，调用它需要写出圆括号。`);
                    throw unknown(p.line, '变量', p.name, known());
                }
                if (!call && env.semaphores?.includes(p.name)) throw new Fault(p.line, `只有 P 操作和 V 操作能够访问信号量「${p.name}」。`);
                if (p.k === 'at' && it.size === undefined) throw new Fault(p.line, `「${p.name}」不是数组，不能使用下标。`);
                if (p.k === 'at' && p.j) throw new Fault(p.line, `数组「${p.name}」只有一个下标。`);
                if (p.k === 'var' && it.size !== undefined) throw new Fault(p.line, `「${p.name}」是数组，使用时需要写出下标。`);
                return it;
            };
            const read = (p: Place, line = p.line) => {
                const it = where(p);
                emit(p.k === 'at' ? (it.mine ? 'geta' : 'loada') : it.mine ? 'get' : 'load', line, { a: it.at, b: it.size, name: p.name });
            };
            const write = (p: Place, line = p.line) => {
                const it = where(p);
                emit(p.k === 'at' ? (it.mine ? 'puta' : 'storea') : it.mine ? 'put' : 'store', line, { a: it.at, b: it.size, name: p.name });
            };
            /** `want`: whether what it comes to is left on the stack. */
            const change = (to: Place, line: number, want: 'old' | 'new' | false, by: () => void) => {
                const kept = want ? own(`#${slots}`) : 0;
                const keep = () => want && (emit('put', line, { a: kept }), emit('get', line, { a: kept }));
                if (to.k === 'at') {
                    const i = own(`#${slots}`);
                    value(to.i);
                    emit('put', line, { a: i });
                    emit('get', line, { a: i });
                    emit('get', line, { a: i });
                }
                read(to, line);
                if (want === 'old') keep();
                by();
                if (want === 'new') keep();
                write(to, line);
                if (want) emit('get', line, { a: kept });
            };
            const value = (e: Expr, want = true): void => {
                const { line } = e;
                switch (e.k) {
                    case 'num':
                    case 'str':
                        if (want) emit('push', line, { v: e.v });
                        return;
                    case 'var':
                    case 'at':
                        where(e);
                        if (e.k === 'at') value(e.i);
                        read(e);
                        break;
                    case 'un':
                        value(e.a);
                        emit('un', line, { name: e.op });
                        break;
                    case 'bin':
                        value(e.a);
                        if (e.op === '&&' || e.op === '||') {
                            // The right side is looked at only if the left one doesn't settle it.
                            const short = emit(e.op === '&&' ? 'unless' : 'when', line);
                            value(e.b);
                            emit('un', line, { name: '!!' });
                            const past = emit('go', line);
                            short.a = ops.length;
                            emit('push', line, { v: e.op === '&&' ? 0 : 1 });
                            past.a = ops.length;
                            break;
                        }
                        value(e.b);
                        emit('bin', line, { name: e.op });
                        break;
                    case 'pick': {
                        value(e.if);
                        const no = emit('unless', line);
                        value(e.a);
                        const past = emit('go', line);
                        no.a = ops.length;
                        value(e.b);
                        past.a = ops.length;
                        break;
                    }
                    case 'set':
                        where(e.to);
                        if (e.op !== '=')
                            return change(e.to, line, want && 'new', () => {
                                value(e.v);
                                emit('bin', line, { name: e.op.slice(0, -1) });
                            });
                        if (e.to.k === 'at') value(e.to.i);
                        value(e.v);
                        if (want) {
                            const kept = own(`#${slots}`);
                            emit('put', line, { a: kept });
                            emit('get', line, { a: kept });
                            write(e.to, line);
                            emit('get', line, { a: kept });
                        } else write(e.to, line);
                        return;
                    case 'step':
                        where(e.to);
                        return change(e.to, line, want && (e.post ? 'old' : 'new'), () => {
                            emit('push', line, { v: e.by });
                            emit('bin', line, { name: '+' });
                        });
                    case 'call': {
                        const f = all[e.name];
                        const c = env.calls?.[e.name];
                        if (!f && !c) {
                            if (find(e.name)) throw new Fault(line, `「${e.name}」是变量，不是函数。`);
                            throw unknown(line, '函数', e.name, [...Object.keys(env.calls ?? {}), ...Object.keys(all)]);
                        }
                        const [least, most] = f ? [f.args.length, f.args.length] : typeof c!.takes === 'number' ? [c!.takes, c!.takes] : c!.takes;
                        if (e.args.length < least || e.args.length > most) throw new Fault(line, `函数「${e.name}」需要 ${least === most ? least : `${least} 至 ${most}`} 个参数，代码给出了 ${e.args.length} 个。`);
                        e.args.forEach((a, i) => {
                            if (!c?.refs?.includes(i)) return value(a);
                            if (a.k !== 'var' && a.k !== 'at') throw new Fault(line, `函数「${e.name}」的参数必须是一个变量。`);
                            const it = where(a, e.name);
                            if (a.k === 'at') value(a.i);
                            else emit('push', line, { v: 0 });
                            // A process's own places are numbered below zero.
                            emit('addr', line, { a: it.at, b: it.size ?? 1, v: it.mine ? 1 : 0, name: a.name });
                        });
                        emit(f ? 'sub' : 'call', line, { name: e.name, a: e.args.length });
                        break;
                    }
                }
                if (!want) emit('pop', line);
            };
            const inside = (work: () => void) => {
                scopes.push(new Map());
                work();
                scopes.pop();
            };
            const loop = (line: number, work: (l: { out: Op[]; again: Op[] }) => { again: number }) => {
                const l = { out: [] as Op[], again: [] as Op[] };
                loops.push(l);
                const { again } = work(l);
                loops.pop();
                l.again.forEach(o => (o.a = again));
                l.out.forEach(o => (o.a = ops.length));
                void line;
            };
            const say = (s: Stmt): void => {
                const { line } = s;
                switch (s.k) {
                    case 'do':
                        return value(s.e, false);
                    case 'block':
                        return inside(() => s.body.forEach(say));
                    case 'let':
                        return s.all.forEach(n => {
                            if (n.name === HOLE) throw empty(n.line);
                            if (scopes[scopes.length - 1].has(n.name)) throw new Fault(n.line, `变量「${n.name}」已经定义过。`);
                            const init = n.init;
                            if (Array.isArray(init) !== (n.size !== undefined) && init) throw new Fault(n.line, n.size === undefined ? `变量「${n.name}」只能存放一个数。` : `数组「${n.name}」的初值需要写在花括号中。`);
                            if (init && !Array.isArray(init)) value(init);
                            const at = own(n.name, n.size);
                            if (n.size === undefined) {
                                if (!init) emit('push', n.line, { v: 0 });
                                emit('put', n.line, { a: at });
                            } else
                                for (let i = 0; i < n.size; i++) {
                                    const x = (init as Expr[] | undefined)?.[i];
                                    if (x) value(x);
                                    else emit('push', n.line, { v: 0 });
                                    emit('put', n.line, { a: at + i });
                                }
                        });
                    case 'if': {
                        value(s.if);
                        const no = emit('unless', line);
                        inside(() => say(s.a));
                        if (s.b) {
                            const past = emit('go', line);
                            no.a = ops.length;
                            inside(() => say(s.b!));
                            past.a = ops.length;
                        } else no.a = ops.length;
                        return;
                    }
                    case 'while':
                        return loop(line, l => {
                            const top = ops.length;
                            if (s.first) {
                                inside(() => say(s.body));
                                const again = ops.length;
                                value(s.if);
                                emit('when', s.if.line, { a: top });
                                return { again };
                            }
                            value(s.if);
                            l.out.push(emit('unless', line));
                            inside(() => say(s.body));
                            emit('go', line, { a: top });
                            return { again: top };
                        });
                    case 'for':
                        return inside(() => {
                            if (s.init) say(s.init);
                            loop(line, l => {
                                const top = ops.length;
                                if (s.if) {
                                    value(s.if);
                                    l.out.push(emit('unless', line));
                                }
                                inside(() => say(s.body));
                                const again = ops.length;
                                if (s.next) value(s.next, false);
                                emit('go', line, { a: top });
                                return { again };
                            });
                        });
                    case 'break':
                    case 'continue': {
                        const l = loops[loops.length - 1];
                        if (!l) throw new Fault(line, `「${s.k}」只能出现在循环之中。`);
                        l[s.k === 'break' ? 'out' : 'again'].push(emit('go', line));
                        return;
                    }
                    case 'return':
                        if (s.v) value(s.v);
                        else emit('push', line, { v: 0 });
                        emit('ret', line);
                }
            };
            body.forEach(say);
            return Math.max(1, ...body.map(b => b.line));
        };
        entries.push(ops.length);
        const last = piece(p.body, env.given ?? []);
        ops.push({ op: 'end', line: last, of });
        for (const f of p.funcs) {
            funcs.set(f.name, { at: ops.length, takes: f.args.length });
            piece([f.body], f.args);
            ops.push({ op: 'push', v: 0, line: f.line, of }, { op: 'ret', line: f.line, of });
        }
    });
    return { ops, entries, funcs, env, places };
}

/* ── running ── */

const ENDLESS = 20_000;

/** The world before anything has run: one process for each entry in `procs`. */
export function start<H>(p: Program<H>, procs: { from?: number; given?: Record<string, number> }[], host: H): World<H> {
    const mem = Object.values(p.env.shared ?? {}).flatMap(v => v);
    const w: World<H> = { mem: mem as number[], procs: procs.map(x => ({ at: p.entries[x.from ?? 0], stack: [], frames: [{ back: -1, vars: (p.env.given ?? []).map(g => x.given?.[g] ?? 0) }], over: false })), host };
    w.procs.forEach((_, i) => settle(p, w, i));
    return w;
}

export function copy<T>(x: T): T {
    if (Array.isArray(x)) return x.map(copy) as T;
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, copy(v)])) as T;
    return x;
}
const copyProc = (q: Proc): Proc => ({ at: q.at, stack: q.stack.slice(), frames: q.frames.map(f => ({ back: f.back, vars: f.vars.slice() })), over: q.over });
export const copyWorld = <H>(w: World<H>): World<H> => ({ mem: w.mem.slice(), procs: w.procs.map(copyProc), host: copy(w.host) });

const isSeen = <H>(p: Program<H>, o: Op) => o.op === 'load' || o.op === 'store' || o.op === 'loada' || o.op === 'storea' || (o.op === 'call' && !p.env.calls![o.name!].quiet);

const UN: Record<string, (a: number) => number> = { '!': a => (a ? 0 : 1), '!!': a => (a ? 1 : 0), '-': a => -a | 0, '~': a => ~a };
const BIN: Record<string, (a: number, b: number) => number> = {
    '+': (a, b) => (a + b) | 0,
    '-': (a, b) => (a - b) | 0,
    '*': (a, b) => Math.imul(a, b),
    '/': (a, b) => Math.trunc(a / b),
    '%': (a, b) => a % b,
    '==': (a, b) => +(a === b),
    '!=': (a, b) => +(a !== b),
    '<': (a, b) => +(a < b),
    '<=': (a, b) => +(a <= b),
    '>': (a, b) => +(a > b),
    '>=': (a, b) => +(a >= b),
    '<<': (a, b) => a << b,
    '>>': (a, b) => a >> b,
    '&': (a, b) => a & b,
    '|': (a, b) => a | b,
    '^': (a, b) => a ^ b,
};

const inRange = (o: Op, i: number) => {
    if (!Number.isInteger(i) || i < 0 || i >= o.b!) throw new Fault(o.line, `第 ${o.line} 行访问了 \`${o.name}[${i}]\`，而 \`${o.name}\` 的编号只能取 0 至 ${o.b! - 1}。`);
    return o.a! + i;
};

/** One operation. What others could notice of it comes back. */
function exec<H>(p: Program<H>, w: World<H>, who: number): Did | undefined {
    const q = w.procs[who];
    const o = p.ops[q.at++];
    const { stack } = q;
    const { vars } = q.frames[q.frames.length - 1];
    const pop = () => stack.pop() as number;
    const did = (what: Did['what'], name: string, value?: Cell, args?: Cell[]): Did => ({ who, line: o.line, of: o.of, what, name, value, args });
    switch (o.op) {
        case 'push':
            stack.push(o.v!);
            return;
        case 'pop':
            stack.pop();
            return;
        case 'dup':
            stack.push(stack[stack.length - 1]);
            return;
        case 'get':
            stack.push(vars[o.a!] ?? 0);
            return;
        case 'put':
            vars[o.a!] = stack.pop()!;
            // A hole in the list would not come back from being written down.
            for (let i = 0; i < o.a!; i++) vars[i] ??= 0;
            return;
        case 'geta':
            stack.push(vars[inRange(o, pop())] ?? 0);
            return;
        case 'puta': {
            const v = pop();
            vars[inRange(o, pop())] = v;
            return;
        }
        case 'load':
            stack.push(w.mem[o.a!]);
            return did('read', o.name!, w.mem[o.a!]);
        case 'store':
            w.mem[o.a!] = pop();
            return did('write', o.name!, w.mem[o.a!]);
        case 'loada': {
            const i = pop();
            const v = w.mem[inRange(o, i)];
            stack.push(v);
            return did('read', `${o.name}[${i}]`, v);
        }
        case 'storea': {
            const v = pop();
            const i = pop();
            w.mem[inRange(o, i)] = v;
            return did('write', `${o.name}[${i}]`, v);
        }
        case 'addr': {
            const at = inRange(o, pop());
            stack.push(o.v ? -1 - at : at);
            return;
        }
        case 'un':
            stack.push(UN[o.name!](pop()));
            return;
        case 'bin': {
            const b = pop();
            const a = pop();
            if (b === 0 && (o.name === '/' || o.name === '%')) throw new Fault(o.line, `第 ${o.line} 行的除数为 0。`);
            stack.push(BIN[o.name!](a, b));
            return;
        }
        case 'go':
            q.at = o.a!;
            return;
        case 'unless':
            if (!pop()) q.at = o.a!;
            return;
        case 'when':
            if (pop()) q.at = o.a!;
            return;
        case 'sub': {
            const f = p.funcs.get(o.name!)!;
            if (q.frames.length > 60) throw new Fault(o.line, `函数「${o.name}」不断调用自身，栈已经用尽。`);
            q.frames.push({ back: q.at, vars: stack.splice(stack.length - o.a!, o.a!) });
            q.at = f.at;
            return;
        }
        case 'ret': {
            const { back } = q.frames.pop()!;
            if (back < 0) {
                q.over = true;
                q.at--;
                q.frames.push({ back, vars: [] });
            } else q.at = back;
            return;
        }
        case 'end':
            q.at--;
            q.over = true;
            q.stack = [];
            q.frames = [{ back: -1, vars: [] }];
            return;
        case 'call': {
            const c = p.env.calls![o.name!];
            const raw = stack.splice(stack.length - o.a!, o.a!);
            const args = handed(w, who, raw, c, vars);
            const out = c.run(args as never[], context(p, w, who));
            if (!q.over) stack.push(out ?? 0);
            return c.quiet ? undefined : did('call', o.name!, out ?? undefined, raw.map((r, i) => (c.refs?.includes(i) ? nameAt(p, Number(r)) : r)));
        }
    }
}

/** What a place in memory is called: `flag[1]`. */
export function nameAt(p: Pick<Program, 'places'>, at: number): string {
    for (const [name, x] of p.places) if (at >= x.at && at < x.at + (x.size ?? 1)) return x.size === undefined ? name : `${name}[${at - x.at}]`;
    return '';
}
/** What a shared place holds now: by name, and by number if it's an array. */
export const peek = (p: Pick<Program, 'places'>, w: Pick<World, 'mem'>, name: string, i = 0) => w.mem[p.places.get(name)!.at + i];

const handed = <H>(w: World<H>, who: number, raw: Cell[], c: Call<H>, vars = w.procs[who].frames[w.procs[who].frames.length - 1].vars): (Cell | Ref)[] =>
    raw.map((r, i) => {
        if (!c.refs?.includes(i)) return r;
        const at = Number(r);
        return at < 0 ? { get: () => Number(vars[-1 - at] ?? 0), set: (v: number) => void (vars[-1 - at] = v) } : { get: () => w.mem[at], set: (v: number) => void (w.mem[at] = v) };
    });

const context = <H>(p: Program<H>, w: World<H>, who: number): Cx<H> => ({
    who,
    host: w.host,
    world: w,
    fork: () => {
        const child = copyProc(w.procs[who]);
        child.stack.push(0);
        w.procs.push(child);
        const i = w.procs.length - 1;
        settle(p, w, i);
        return i;
    },
    exit: () => {
        const q = w.procs[who];
        q.over = true;
        q.stack = [];
        q.frames = [{ back: -1, vars: [] }];
    },
});

/** On to the next operation that others could notice, or to the end. */
function settle<H>(p: Program<H>, w: World<H>, who: number) {
    const q = w.procs[who];
    for (let n = 0; !q.over && !isSeen(p, p.ops[q.at]); n++) {
        if (n > ENDLESS) throw new Fault(p.ops[q.at].line, `第 ${p.ops[q.at].line} 行的循环始终没有结束。`);
        exec(p, w, who);
    }
}

/** Whether this process could take its next step now. */
export function ready<H>(p: Program<H>, w: World<H>, who: number): boolean {
    const q = w.procs[who];
    if (q.over) return false;
    const o = p.ops[q.at];
    const c = o.op === 'call' ? p.env.calls![o.name!] : undefined;
    if (!c?.can) return true;
    return c.can(handed(w, who, q.stack.slice(q.stack.length - o.a!), c) as never[], context(p, w, who));
}
/** The line a process is at, and which source it's in. */
export const lineOf = (p: Pick<Program, 'ops'>, q: Proc) => ({ line: p.ops[q.at].line, of: p.ops[q.at].of });
/** What it would do next, by name, before it does it. */
export const nextOf = (p: Pick<Program, 'ops'>, q: Proc): { op: 'read' | 'write' | 'call'; name: string } => {
    const o = p.ops[q.at];
    return { op: o.op === 'call' ? 'call' : o.op.startsWith('load') ? 'read' : 'write', name: o.name ?? '' };
};

/** One step of one process, in place. Undefined if it has to wait, or is over. */
export function step<H>(p: Program<H>, w: World<H>, who: number): Did | undefined {
    if (!ready(p, w, who)) return undefined;
    const did = exec(p, w, who);
    settle(p, w, who);
    return did;
}

/** A process by itself, to its end. */
export function runAlone<H>(p: Program<H>, w: World<H>, who = 0, most = 200_000): Did[] {
    const all: Did[] = [];
    while (!w.procs[who].over) {
        const did = step(p, w, who);
        if (!did) throw new Fault(p.ops[w.procs[who].at].line, `程序停在第 ${p.ops[w.procs[who].at].line} 行，再也无法继续。`);
        all.push(did);
        if (all.length > most) throw new Fault(p.ops[w.procs[who].at].line, `程序执行了 ${most} 步仍未结束，第 ${p.ops[w.procs[who].at].line} 行所在的循环可能没有出口。`);
    }
    return all;
}

/** One function of the code, called with these arguments: what it returns. */
export function callFunction<H>(p: Program<H>, name: string, args: readonly number[], host: H, mem?: readonly number[], most = 200_000): Cell {
    const f = p.funcs.get(name);
    if (!f) throw new Fault(1, `代码中没有函数「${name}」。`);
    const w: World<H> = { mem: mem ? mem.slice() : (Object.values(p.env.shared ?? {}).flatMap(v => v) as number[]), procs: [{ at: f.at, stack: [], frames: [{ back: -1, vars: args.slice() }], over: false }], host };
    settle(p, w, 0);
    runAlone(p, w, 0, most);
    return w.procs[0].stack.pop() ?? 0;
}

/* ── what most labs hand over ── */

/** P and V, by both of their names: a process waits at P until there's one to take. */
export const PV: Record<'P' | 'V' | 'wait' | 'signal', Call<never>> = (() => {
    const P: Call<never> = { takes: 1, refs: [0], can: ([s]: Ref[]) => s.get() > 0, run: ([s]: Ref[]) => s.set(s.get() - 1) };
    const V: Call<never> = { takes: 1, refs: [0], run: ([s]: Ref[]) => s.set(s.get() + 1) };
    return { P, V, wait: P, signal: V };
})();
