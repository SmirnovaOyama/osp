import { between, oneOf, rand, shuffled } from '../../kit/rand.ts';

/* A small C, enough of it to fork, run the way a system runs it: a fork copies
   the caller whole, its x and all it has still to do, and both go on from
   there. No count and no output is written down anywhere; each comes of running. */

/** What a branch asks of the number fork gave back. */
export type Test = '== 0' | '> 0' | '< 0';
export type Stmt =
    | { do: 'let' | 'print' | 'break' | 'wait' | 'blank' }
    | { do: 'fork'; keep?: boolean }
    | { do: 'set'; op: '+' | '-' | '*'; by: number }
    | { do: 'if'; test: Test; then: Stmt[]; or?: Stmt[] }
    | { do: 'for'; times: number; body: Stmt[] };
type Code = readonly Stmt[];

const fork = (): Stmt => ({ do: 'fork' });
const keep = (): Stmt => ({ do: 'fork', keep: true });
const when = (test: Test, then: Stmt[], or?: Stmt[]): Stmt => ({ do: 'if', test, then, or });

/** The program as it's written, and the line each statement stands on. */
export function written(code: Code, x = 0): { lines: string[]; at: Map<Stmt, number> } {
    const lines: string[] = [];
    const at = new Map<Stmt, number>();
    const put = (list: Code, deep: number) => {
        const line = (text: string) => lines.push('    '.repeat(deep) + text);
        for (const s of list) {
            at.set(s, lines.length);
            if (s.do === 'let') line(`int x = ${x};`);
            else if (s.do === 'print') line('printf("%d", x);');
            else if (s.do === 'break') line('break;');
            else if (s.do === 'wait') line('wait(NULL);');
            else if (s.do === 'blank') line('________');
            else if (s.do === 'fork') line(s.keep ? 'pid = fork();' : 'fork();');
            else if (s.do === 'set') line(`x = x ${s.op} ${s.by};`);
            else if (s.do === 'for') {
                line(`for (i = 0; i < ${s.times}; i++) {`);
                put(s.body, deep + 1);
                line('}');
            } else if (s.do === 'if' && s.then[0].do === 'break') line(`if (pid ${s.test}) break;`);
            else if (s.do === 'if') {
                const many = s.then.length > 1 || s.then[0].do === 'if';
                line(`if (pid ${s.test})${many ? ' {' : ''}`);
                put(s.then, deep + 1);
                if (many) line('}');
                if (s.or) {
                    line('else');
                    put(s.or, deep + 1);
                }
            }
        }
    };
    put(code, 0);
    return { lines, at };
}

/** Which fork made a process: its line and, in a loop, the round. */
export interface Site {
    line: number;
    i?: number;
}
/** A loop under way, with the round that comes next. */
type Round = { loop: Extract<Stmt, { do: 'for' }>; i: number };
export interface Proc {
    id: number;
    parent: number;
    by?: Site;
    /** The line it carried out last. */
    line: number;
    pid: number;
    x: number;
    out?: number;
    reaped?: boolean;
    todo: readonly (Stmt | Round)[];
}

/** Opens loops until a statement stands first. */
function ready(todo: Proc['todo']): Proc['todo'] {
    const [first, ...rest] = todo;
    if (!first) return todo;
    if ('loop' in first) return ready(first.i < first.loop.times ? [...first.loop.body, { loop: first.loop, i: first.i + 1 }, ...rest] : rest);
    return first.do === 'for' ? ready([{ loop: first, i: 0 }, ...rest]) : todo;
}

/** How all of them stand after each beat, in which everyone able to carries out one statement. */
export function run(code: Code, x = 0, pid = 1): Proc[][] {
    const { at } = written(code, x);
    const beats: Proc[][] = [[{ id: 1, parent: 0, line: 0, pid, x, todo: ready(code) }]];
    for (;;) {
        const now = beats[beats.length - 1].map(p => ({ ...p }));
        let moved = false;
        for (const p of [...now]) {
            const [s, ...rest] = p.todo as readonly Stmt[];
            if (!s) continue;
            if (s.do === 'wait') {
                const kids = now.filter(k => k.parent === p.id && !k.reaped);
                const gone = kids.find(k => !k.todo.length);
                if (kids.length && !gone) continue;
                if (gone) gone.reaped = true;
            }
            moved = true;
            p.line = at.get(s)!;
            p.todo = rest;
            if (s.do === 'fork') {
                const round = (p.todo as readonly (Stmt | Round)[]).find((t): t is Round => 'loop' in t);
                const kid: Proc = { ...p, id: now.length + 1, parent: p.id, pid: s.keep ? 0 : p.pid, by: { line: p.line, i: round && round.i - 1 }, todo: ready(p.todo) };
                now.push(kid);
                if (s.keep) p.pid = kid.id;
            } else if (s.do === 'if') {
                const yes = s.test === '== 0' ? p.pid === 0 : s.test === '> 0' ? p.pid > 0 : p.pid < 0;
                p.todo = [...(yes ? s.then : (s.or ?? [])), ...rest];
            } else if (s.do === 'break') p.todo = p.todo.slice(p.todo.findIndex(t => 'loop' in t) + 1);
            else if (s.do === 'set') p.x = s.op === '+' ? p.x + s.by : s.op === '-' ? p.x - s.by : p.x * s.by;
            else if (s.do === 'print') p.out = p.x;
            p.todo = ready(p.todo);
        }
        if (!moved) return beats;
        beats.push(now);
    }
}

/** Only the beats at which somebody new is there. */
export const births = (beats: Proc[][]) => beats.filter((b, i) => !i || b.length > beats[i - 1].length);
/** The forks that made somebody, in the order they stand in the program. */
export function sites(all: readonly Proc[]): Site[] {
    const found = new Map(all.flatMap(p => (p.by ? [[siteKey(p.by), p.by] as const] : [])));
    return [...found.values()].sort((a, b) => a.line - b.line || a.i! - b.i!);
}
export const siteKey = (s: Site) => `${s.line}.${s.i ?? ''}`;

/** Where each stands in the tree: across from 0 to 1, and how many above it. */
export function tree(all: readonly Proc[]): Map<number, { x: number; deep: number }> {
    const spot = new Map<number, { x: number; deep: number }>();
    let leaves = 0;
    const put = (id: number, deep: number): number => {
        const kids = all.filter(p => p.parent === id).map(k => put(k.id, deep + 1));
        const x = kids.length ? (kids[0] + kids[kids.length - 1]) / 2 : leaves++ + 0.5;
        spot.set(id, { x, deep });
        return x;
    };
    put(1, 0);
    for (const s of spot.values()) s.x /= leaves;
    return spot;
}

/* ── how many ── */

const SHAPES: ((t: Test, n: number) => Stmt[])[] = [
    (_, n) => Array.from({ length: n }, fork),
    (_, n) => [{ do: 'for', times: n, body: [fork()] }],
    t => [keep(), when(t, [fork()])],
    t => [keep(), when(t, [fork()]), fork()],
    t => [fork(), keep(), when(t, [fork()])],
    t => [keep(), when(t, [fork(), fork()])],
    t => [keep(), when(t, [keep(), when(t, [fork()])])],
    t => [{ do: 'for', times: 2, body: [keep()] }, when(t, [fork()])],
];
export const LEAST = 2;
export const MOST = 8;
/** The `n`th program to be counted. Any three on end are built differently. */
export function counted(seed: number, n: number): { shape: number; code: Stmt[] } {
    const shape = shuffled(SHAPES.map((_, i) => i), rand(seed))[n % SHAPES.length];
    const r = rand(seed + 101 * (n + 1));
    return { shape, code: SHAPES[shape](oneOf(r, ['== 0', '> 0']), between(r, 2, 3)) };
}
export const SHAPE_COUNT = SHAPES.length;

/* ── the loop with a line missing ── */

export type Fix = 'wait' | 'parent' | 'failed' | 'child';
const LINE: Record<Fix, () => Stmt> = {
    wait: () => ({ do: 'wait' }),
    parent: () => when('> 0', [{ do: 'break' }]),
    failed: () => when('< 0', [{ do: 'break' }]),
    child: () => when('== 0', [{ do: 'break' }]),
};
export const FIXES = Object.keys(LINE) as Fix[];
export const fixed = (f?: Fix): Stmt[] => [{ do: 'for', times: 3, body: [keep(), f ? LINE[f]() : { do: 'blank' }] }];
export const fixText = (f: Fix) => written([LINE[f]()]).lines[0];
/** One parent, three children, and nobody under them. */
export const isStar = (all: readonly Proc[]) => all.length === 4 && all.every(p => p.id === 1 || p.parent === 1);

/* ── what's printed ── */

export interface Printed {
    code: Stmt[];
    x: number;
    /** What the parent prints, and the child. */
    out: [number, number];
    /** What each would print if there were one x for both and the other went first. */
    leak: [number, number];
}
export function printed(seed: number): Printed {
    const r = rand(seed * 7919);
    const set = (): Stmt => {
        const op = oneOf(r, ['+', '*', '-'] as const);
        return { do: 'set', op, by: op === '-' ? between(r, 1, 3) : op === '*' ? between(r, 2, 3) : between(r, 2, 5) };
    };
    for (;;) {
        const x = between(r, 4, 9);
        const [one, two] = [set(), set()];
        const test = oneOf(r, ['== 0', '> 0'] as const);
        const rest: Stmt[] = r() < 0.5 ? [when(test, [one], [two]), { do: 'print' }] : [when(test, [one]), two, { do: 'print' }];
        const code: Stmt[] = [{ do: 'let' }, keep(), ...rest];
        const [parent, child] = run(code, x).slice(-1)[0];
        const alone = (pid: number, from: number) => run(rest, from, pid).slice(-1)[0][0].out!;
        const out: Printed['out'] = [parent.out!, child.out!];
        const leak: Printed['leak'] = [alone(1, out[1]), alone(0, out[0])];
        if (out[0] !== out[1] && leak[0] !== out[0] && leak[1] !== out[1] && leak.concat(out).every(v => v > 0) && Math.max(...out) < 50) return { code, x, out, leak };
    }
}
