/* Runs the pseudocode of an answer. `explore` goes through every order its
   processes can take turns in, so that “never two at once” and “never stuck”
   are found out and not argued; `play` runs it once by the clock, for the
   questions about when; `turns` lets them go on one after another, for those
   about what a semaphore has come to. Only check.ts reads this: nothing of it
   is in the pages. */

export type Value = number | boolean | Value[];
export type Vars = Record<string, Value>;

type Op =
    | { do: 'P'; on: string }
    | { do: 'V'; on: string }
    /** Interrupts off, or on again: while they're off no one else runs. */
    | { do: 'mask'; off: boolean }
    /** Something that takes time, by what it says. */
    | { do: 'act'; name: string }
    | { do: 'set'; code: string }
    | { do: 'if'; cond: string; no: number }
    | { do: 'go'; to: number };

interface Proc {
    name: string;
    /** What it calls its own number. */
    index?: string;
    ops: Op[];
    /** Names it alone writes to. */
    own: string[];
    loops: boolean;
}
export interface Program {
    vars: Vars;
    procs: Proc[];
    consts: Vars;
}

/** The code with every gap filled as it should be. */
export const solved = (code: string) => code.replace(/\{\{(.*?)\}\}/g, (_, g: string) => g.split('|')[0].trim());

/* ── reading it ── */

const made = new Map<string, (v: Vars) => Value>();
/** What the machine does in one step: `TS(&lock)` and `swap(&lock, &key)`. */
const HARD = {
    TS: (scope: Vars) => (name: string) => {
        const old = scope[name];
        scope[name] = true;
        return old;
    },
    swap: (scope: Vars) => (a: string, b: string) => void ([scope[a], scope[b]] = [scope[b], scope[a]]),
};
/** A line of it as a function of the variables: they're read and written by name. */
function run(code: string, scope: Vars): Value {
    let f = made.get(code);
    if (!f) {
        const js = code.replace(/(?<!&)&(\w+)/g, "'$1'");
        made.set(code, (f = new Function('TS', 'swap', 'scope', `with (scope) { return (${js}); }`).bind(null) as never));
    }
    return (f as unknown as (ts: unknown, swap: unknown, v: Vars) => Value)(HARD.TS(scope), HARD.swap(scope), scope);
}

/** Cut at the commas that aren't inside brackets. */
function commas(text: string): string[] {
    const out = [''];
    let deep = 0;
    for (const c of text) {
        if ('({['.includes(c)) deep++;
        if (')}]'.includes(c)) deep--;
        if (c === ',' && !deep) out.push('');
        else out[out.length - 1] += c;
    }
    return out.map(x => x.trim()).filter(Boolean);
}

export function parse(text: string, given: Vars = {}): Program {
    const src = solved(text).replace(/\/\/.*|\/\*[^]*?\*\//g, '');
    const consts: Vars = { TRUE: true, FALSE: false, ...given };
    const vars: Vars = {};
    const procs: Proc[] = [];
    let at = 0;

    const skip = () => void (at += src.slice(at).match(/^\s*/)![0].length);
    const next = (word: string) => {
        skip();
        const ok = src.startsWith(word, at) && !(/\w$/.test(word) && /^\w/.test(src.slice(at + word.length)));
        if (ok) at += word.length;
        return ok;
    };
    const fail = (what: string): never => {
        throw new Error(`伪代码读不懂，缺 ${what}：${src.slice(at, at + 24)}`);
    };
    /** What's between these brackets and the ones that close them. */
    const inside = () => {
        if (!next('(')) fail('(');
        const from = at;
        for (let deep = 1; deep; at++) {
            if (at >= src.length) fail(')');
            if (src[at] === '(') deep++;
            if (src[at] === ')') deep--;
        }
        return src.slice(from, at - 1).trim();
    };
    const statement = (ops: Op[]): void => {
        skip();
        if (next('{')) {
            while (!next('}')) {
                if (at >= src.length) fail('}');
                statement(ops);
            }
        } else if (next(';')) return;
        else if (next('while')) {
            const cond = inside();
            const top = ops.length;
            const test = { do: 'if' as const, cond, no: 0 };
            if (cond !== 'TRUE') ops.push(test);
            statement(ops);
            ops.push({ do: 'go', to: top });
            test.no = ops.length;
        } else if (next('do')) {
            const top = ops.length;
            statement(ops);
            if (!next('while')) fail('while');
            const cond = inside();
            next(';');
            if (cond !== 'TRUE') ops.push({ do: 'if', cond, no: ops.length + 2 });
            ops.push({ do: 'go', to: top });
        } else if (next('if')) {
            const test = { do: 'if' as const, cond: inside(), no: 0 };
            ops.push(test);
            statement(ops);
            if (next('else')) {
                const past = { do: 'go' as const, to: 0 };
                ops.push(past);
                test.no = ops.length;
                statement(ops);
                past.to = ops.length;
            } else test.no = ops.length;
        } else {
            const end = src.indexOf(';', at);
            if (end < 0) fail(';');
            const line = src.slice(at, end).trim();
            at = end + 1;
            const pv = line.match(/^([PV])\((.+)\)$/);
            if (pv) ops.push({ do: pv[1] as 'P' | 'V', on: pv[2] });
            else if (line === '关中断' || line === '开中断') ops.push({ do: 'mask', off: line === '关中断' });
            else if (/^swap\(/.test(line) || /^[\w[\]% +]+(\+\+|--)$/.test(line) || (/^[\w[\]% +]+=[^=]/.test(line) && !/\(\)/.test(line))) ops.push({ do: 'set', code: line });
            else ops.push({ do: 'act', name: line });
        }
    };

    for (skip(); at < src.length; skip()) {
        const said = src.slice(at).match(/^(?:semaphore|int|boolean)\s+([^;]+);/);
        if (said) {
            at += said[0].length;
            for (const one of commas(said[1])) {
                const [, name, size, value] = one.match(/^(\w+)(?:\[(\w+)\])?(?:\s*=\s*([^]+))?$/) ?? fail('变量名');
                const list = value?.startsWith('{') ? commas(value.slice(1, -1)).map(x => run(x, consts)) : null;
                vars[name] = list ?? (size ? Array.from({ length: Number(run(size, consts)) }, () => 0) : value ? run(value, consts) : 0);
            }
            continue;
        }
        const head = src.slice(at).match(/^process\s+(\S+)(?:\s+(\w+))?\s*(?=\{)/) ?? fail('process');
        at += head[0].length;
        const ops: Op[] = [];
        statement(ops);
        // What it writes to or asks about, and no one declared, is its own.
        const names = ops.flatMap(o => (o.do === 'set' ? (o.code.match(/^swap/) ? [] : o.code.match(/^\w+/)!) : o.do === 'if' ? (o.cond.match(/[A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff]*/g) ?? []) : []));
        const own = new Set(names.filter(n => !(n in vars) && !(n in consts) && n !== head[2] && n !== 'TS'));
        procs.push({ name: head[1], index: head[2], ops, own: [...own], loops: ops.some((o, i) => o.do === 'go' && o.to <= i && o.to === 0) });
    }
    return { vars, procs, consts };
}

/* ── every order there is ── */

export interface Wants {
    /** How many there are of a process: one, if it isn't said. */
    many?: Record<string, number>;
    /** Acts of which only one may be going on, by one process. */
    apart?: string[][];
    /** What an act has done once it's over. It may end in more than one way. */
    does?: Record<string, (v: Vars) => void | Vars[]>;
    /** Acts not worth telling apart: they take no turn. */
    quick?: string[];
    /** Processes that come again once they're done, as customers do. */
    again?: string[];
    /** Holds at every moment; `on(act)` is how many are at it. */
    holds?: (v: Vars, on: (act: string) => number) => boolean;
    /** Semaphores are counted no further than this. */
    most?: number;
}
interface State {
    v: Vars;
    own: Vars[];
    pc: number[];
    busy: boolean[];
    /** Whoever has turned interrupts off, or -1. */
    off: number;
}
const copy = <T extends Value | Vars>(x: T): T => (Array.isArray(x) ? (x.map(copy) as T) : typeof x === 'object' ? (Object.fromEntries(Object.entries(x).map(([k, y]) => [k, copy(y)])) as T) : x);

/** Those that run: each process as many times as there are of it. */
const crew = (p: Program, many: Record<string, number> = {}, again: string[] = []) =>
    p.procs.flatMap(one => {
        const proc: Proc = again.includes(one.name) ? { ...one, loops: true, ops: [...one.ops, { do: 'go', to: 0 }] } : one;
        return Array.from({ length: many[proc.name] ?? 1 }, (_, i) => ({ proc, i }));
    });

/** What goes wrong in some order, or null if nothing can. */
export function explore(p: Program, wants: Wants = {}): { wrong: string | null; states: number; seen: Vars[] } {
    const who = crew(p, wants.many, wants.again);
    const quick = (o: Op) => o.do === 'act' && !!wants.quick?.includes(o.name);
    /** Past the jumps, which are no step of their own. */
    const settle = (k: number, pc: number) => {
        const ops = who[k].proc.ops;
        for (let o = ops[pc]; o && (o.do === 'go' || quick(o)); o = ops[pc]) pc = o.do === 'go' ? o.to : pc + 1;
        return pc;
    };
    const first: State = {
        v: copy(p.vars),
        own: who.map(({ proc, i }) => ({ ...Object.fromEntries(proc.own.map(n => [n, 0])), ...(proc.index ? { [proc.index]: i } : null) })),
        pc: who.map((_, k) => settle(k, 0)),
        busy: who.map(() => false),
        off: -1,
    };
    const key = (s: State) => JSON.stringify([s.v, s.own, s.pc, s.busy, s.off]);
    const ids = new Map([[key(first), 0]]);
    const all = [first];
    const into: number[][] = [[]];
    /** The states a process may start an act in, or end in. */
    const starts = new Map<string, number[]>();
    const mark = (id: string, n: number) => void (starts.get(id)?.push(n) ?? starts.set(id, [n]));
    const on = (s: State) => (act: string) => who.filter(({ proc }, k) => s.busy[k] && (proc.ops[s.pc[k]] as { name?: string }).name === act).length;
    const bad = (s: State) => {
        for (const group of wants.apart ?? []) if (group.reduce((n, act) => n + on(s)(act), 0) > 1) return `同时在做：${group.filter(act => on(s)(act)).join('、')}`;
        return wants.holds && !wants.holds(s.v, on(s)) ? `不成立：${JSON.stringify(s.v)}` : null;
    };
    for (let n = 0; n < all.length; n++) {
        const s = all[n];
        const wrong = bad(s);
        if (wrong) return { wrong, states: all.length, seen: [] };
        if (all.length > 400_000) throw new Error('状态太多');
        who.forEach(({ proc }, k) => {
            const op = proc.ops[s.pc[k]];
            if (!op) return mark(`${k} 结束`, n);
            if (s.off >= 0 && s.off !== k) return;
            const scope: Vars = { ...p.consts, ...copy(s.v), ...copy(s.own[k]) };
            const after = (pc: number, scopes: Vars[] = [scope], busy = false, off = s.off) => {
                for (const x of scopes) {
                    const t: State = {
                        v: Object.fromEntries(Object.keys(s.v).map(name => [name, x[name]])),
                        own: s.own.map((o, i) => (i === k ? Object.fromEntries(Object.keys(o).map(name => [name, x[name]])) : o)),
                        pc: s.pc.map((c, i) => (i === k ? (busy ? pc : settle(k, pc)) : c)),
                        busy: s.busy.map((b, i) => (i === k ? busy : b)),
                        off,
                    };
                    const id = key(t);
                    let to = ids.get(id);
                    if (to === undefined) {
                        ids.set(id, (to = all.length));
                        all.push(t);
                        into.push([]);
                    }
                    into[to].push(n);
                }
            };
            const pc = s.pc[k];
            if (op.do === 'if') after(run(op.cond, scope) ? pc + 1 : op.no);
            else if (op.do === 'set') run(op.code, scope), after(pc + 1);
            else if (op.do === 'mask') after(pc + 1, [scope], false, op.off ? k : -1);
            else if (op.do === 'P') {
                if (Number(run(op.on, scope)) > 0) run(`${op.on}--`, scope), after(pc + 1);
            } else if (op.do === 'V') {
                if (Number(run(op.on, scope)) < (wants.most ?? 99)) run(`${op.on}++`, scope);
                after(pc + 1);
            } else if (op.do === 'act') {
                if (s.busy[k]) after(pc + 1, wants.does?.[op.name]?.(scope) ?? [scope]);
                else mark(`${k} ${op.name}`, n), after(pc, [scope], true);
            }
        });
    }
    // Whatever has happened, everything a process does it can get to again.
    for (const [k, { proc }] of who.entries())
        for (const act of proc.loops ? new Set(proc.ops.flatMap(o => (o.do === 'act' && !quick(o) ? [o.name] : []))) : ['结束']) {
            const from = starts.get(`${k} ${act}`) ?? [];
            const can = new Uint8Array(all.length);
            const queue = [...from];
            for (const n of queue) can[n] = 1;
            for (let i = 0; i < queue.length; i++) for (const m of into[queue[i]]) if (!can[m]) (can[m] = 1), queue.push(m);
            const lost = can.indexOf(0);
            if (lost >= 0) return { wrong: `卡住：${proc.name} 再也做不到「${act}」，${JSON.stringify(all[lost].v)}`, states: all.length, seen: [] };
        }
    /** How the variables may stand once everyone is done. */
    const ends = all.filter(s => who.every(({ proc }, k) => s.pc[k] >= proc.ops.length)).map(s => JSON.stringify(s.v));
    return { wrong: null, states: all.length, seen: [...new Set(ends)].map(e => JSON.parse(e) as Vars) };
}

/* ── once, by the clock ── */

export interface Span {
    who: string;
    act: string;
    from: number;
    to: number;
}
/** Each act takes the time given for it, and those that wait on a semaphore
 *  are woken in the order they came. A process that loops goes round `rounds` times. */
export function play(p: Program, { at = {}, takes, rounds = 1 }: { at?: Record<string, number>; takes: Record<string, number>; rounds?: number }): Span[] {
    const who = p.procs.map(proc => ({ proc, pc: 0, wake: at[proc.name] ?? 0, round: 1, busy: false, own: Object.fromEntries(proc.own.map(n => [n, 0])) as Vars }));
    const v = copy(p.vars);
    const waiting = new Map<string, typeof who>();
    const spans: Span[] = [];
    for (;;) {
        const w = who.filter(x => x.wake < Infinity).reduce<(typeof who)[number] | null>((a, b) => (!a || b.wake < a.wake ? b : a), null);
        if (!w) return spans;
        const now = w.wake;
        for (;;) {
            const op = w.proc.ops[w.pc];
            if (!op) {
                w.wake = Infinity;
                break;
            }
            const scope: Vars = Object.assign(Object.create(null), p.consts, v, w.own);
            const keep = () => {
                for (const n of Object.keys(v)) v[n] = scope[n];
                for (const n of Object.keys(w.own)) w.own[n] = scope[n];
            };
            if (op.do === 'go') {
                if (op.to === 0 && w.round++ >= rounds) {
                    w.wake = Infinity;
                    break;
                }
                w.pc = op.to;
            } else if (op.do === 'if') w.pc = run(op.cond, scope) ? w.pc + 1 : op.no;
            else if (op.do === 'set') run(op.code, scope), keep(), w.pc++;
            else if (op.do === 'V') {
                const first = waiting.get(op.on)?.shift();
                if (first) (first.pc += 1), (first.wake = now);
                else run(`${op.on}++`, scope), keep();
                w.pc++;
            } else if (op.do === 'P') {
                if (Number(run(op.on, scope)) > 0) run(`${op.on}--`, scope), keep(), w.pc++;
                else {
                    waiting.set(op.on, [...(waiting.get(op.on) ?? []), w]);
                    w.wake = Infinity;
                    break;
                }
            } else if (op.do === 'mask') w.pc++;
            else if (w.busy) (w.busy = false), w.pc++;
            else {
                const long = takes[op.name] ?? 0;
                if (long) spans.push({ who: w.proc.name, act: op.name, from: now, to: now + long });
                w.busy = true;
                w.wake = now + long;
                if (long) break;
            }
        }
    }
}

/* ── one after another ── */

/** Semaphores counted as a record semaphore is, below zero while some wait.
 *  Each name in `order` goes on until it has to wait, is over, or is in the
 *  middle of one of the acts in `stay`; named again, it goes on from there.
 *  `A2` is the second of the processes called A. */
export function turns(p: Program, order: string[], { many = {}, stay = [] }: { many?: Record<string, number>; stay?: string[] } = {}): { v: Vars; waiting: string[]; at: Record<string, string> } {
    const who = crew(p, many).map(({ proc, i }) => ({
        name: many[proc.name] ? `${proc.name}${i + 1}` : proc.name,
        proc,
        pc: 0,
        asleep: false,
        inside: false,
        own: { ...Object.fromEntries(proc.own.map(n => [n, 0])), ...(proc.index ? { [proc.index]: i } : null) } as Vars,
    }));
    const v = copy(p.vars);
    const queues = new Map<string, typeof who>();
    for (const name of order) {
        const w = who.find(x => x.name === name);
        if (!w) throw new Error(`没有进程 ${name}`);
        for (let steps = 0; !w.asleep; steps++) {
            if (steps > 9999) throw new Error(`${name} 停不下来`);
            const op = w.proc.ops[w.pc];
            if (!op) break;
            const scope: Vars = { ...p.consts, ...v, ...w.own };
            const keep = () => {
                for (const n of Object.keys(v)) v[n] = scope[n];
                for (const n of Object.keys(w.own)) w.own[n] = scope[n];
            };
            if (op.do === 'go') w.pc = op.to;
            else if (op.do === 'if') w.pc = run(op.cond, scope) ? w.pc + 1 : op.no;
            else if (op.do === 'P') {
                run(`${op.on}--`, scope);
                keep();
                w.pc++;
                if (Number(run(op.on, scope)) < 0) {
                    w.asleep = true;
                    queues.set(op.on, [...(queues.get(op.on) ?? []), w]);
                }
            } else if (op.do === 'V') {
                run(`${op.on}++`, scope);
                keep();
                w.pc++;
                if (Number(run(op.on, scope)) <= 0) queues.get(op.on)!.shift()!.asleep = false;
            } else if (op.do === 'act' && stay.includes(op.name) && !w.inside) {
                w.inside = true;
                break;
            } else {
                if (op.do === 'set') run(op.code, scope), keep();
                w.inside = false;
                w.pc++;
            }
        }
    }
    const act = (w: (typeof who)[number]) => (w.asleep ? '等着' : w.inside ? (w.proc.ops[w.pc] as { name: string }).name : w.pc >= w.proc.ops.length ? '结束' : '停着');
    return { v, waiting: who.filter(w => w.asleep).map(w => w.name), at: Object.fromEntries(who.map(w => [w.name, act(w)])) };
}
