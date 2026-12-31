import { Fault, parse, plain, TYPES, WORDS } from '../../lang/parse.ts';
import { compile, copyWorld, lineOf, ready, start, step, type Call, type Did, type Program, type World } from '../../lang/run.ts';
import { explore, replay } from '../../lang/explore.ts';

/* Two that run, and a number only one of them has. The reader writes what both
   do; every order they can run in is tried, and the shortest one that goes
   wrong is shown. Every variable has an address here, so a pointer is a number
   like any other: two threads go to the same cell with it, and a child process
   to its own copy of that cell. */

export type Mode = 'thread' | 'process';
/** How many bytes the open file has. It can only be read. */
export const LENGTH = 640;
export const FD = 3;
const MOST = 6000;
/** What's typed at the keyboard, one number for each input(). The first has more than eight bits. */
const TYPED = [
    [1200, 35, 408, 77],
    [3077, 246, 19, 530],
    [513, 90, 1200, 8],
];

export interface Level {
    start: string;
    modes: readonly Mode[];
    /** What makes the second of the two. */
    maker: string;
    calls: readonly string[];
    globals?: true;
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        start: 'int g = 0;\nvoid f() {\n  g = input();\n}\nvoid main() {\n  create(f);\n  print(g);\n}',
        modes: ['thread'],
        maker: 'create',
        calls: ['input', 'create', 'join', 'print'],
        globals: true,
        learnt: '两个线程共用全局变量，T1 可以直接读出 T2 写入的数，但是它必须等到 T2 写入之后再读取。',
        hints: ['T2 产生之后，系统可以先执行 T1，也可以先执行 T2。', 'T1 读取 `g` 之前，T2 必须已经执行完毕。'],
    },
    {
        start: 'void f(int p) {\n  p = input();\n}\nvoid main() {\n  int x = 0;\n  create(f, x);\n  join();\n  print(x);\n}',
        modes: ['thread'],
        maker: 'create',
        calls: ['input', 'create', 'join', 'print'],
        learnt: '线程共用整个地址空间。局部变量虽然归一个线程使用，却不受保护，其他线程凭借地址便能改写它。',
        hints: ['`create(f, x)` 只把 `x` 的值复制给 `p`，此后二者再无关系。', '两个线程使用同一份内存，同一个地址因此通向同一个变量。', '每个变量的右侧标有它的地址。地址也是一个数，它同样可以传递给 `f()`。'],
    },
    {
        start: 'int g = 0;\nvoid main() {\n  if (fork() == 0) {\n    g = input();\n    exit(0);\n  }\n  wait();\n  print(g);\n}',
        modes: ['process'],
        maker: 'fork',
        calls: ['input', 'fork', 'exit', 'wait', 'print', 'lseek', 'tell', 'read'],
        globals: true,
        learnt: '`fork()` 之后双方的内存各自独立，读写位置却由系统保存，双方因此共用它。',
        hints: ['`fork()` 复制了全部内存，子进程无论改写哪个变量，父进程都不能察觉。', '系统为父进程保留子进程的退出码，但是退出码至多为 255。', '文件只能读取，然而它的读写位置本身就是一个数，这个数不在任何一个进程的内存中。'],
    },
    {
        start: 'void f() {\n  lseek(3, 1200);\n}\nvoid main() {\n  start(f);\n  join();\n  if (tell(3) == 1200)\n    print("线程");\n  else print("进程");\n}',
        modes: ['thread', 'process'],
        maker: 'start',
        calls: ['start', 'join', 'exit', 'lseek', 'tell', 'close', 'print'],
        learnt: '线程与所属进程使用同一张描述符表；子进程持有这张表的副本，它关闭文件，父进程不受影响。',
        hints: ['线程和子进程都与 `main()` 共用读写位置，因此读写位置不能区分二者。', '`f()` 应当改变一项内容，这项内容由线程共用，而 `fork()` 会为子进程复制一份。', '描述符 3 只是进程的描述符表中的一项，它指向系统中的打开文件。'],
    },
];

/* ── code with addresses in it, made into code that has none ── */

export interface Cell {
    name: string;
    addr: number;
    /** main()'s own, f()'s own, or neither's. */
    of: 0 | 1 | undefined;
    ptr: boolean;
    init: number;
    line: number;
}
interface Tok {
    v: string;
    line: number;
    /** What stands before it: blanks and new lines. */
    gap: string;
    kind: 'id' | 'num' | 'op';
}
const PIECE = /(\/\/.*|\/\*[\s\S]*?\*\/|\s+)|("[^"\n]*"|'[^'\n]*')|([A-Za-z_]\w*)|(\d\w*)|(?:<<=|>>=|&&|\|\||\+\+|--|<<|>>|[-+*/%&|^=!<>]=|[\s\S])/g;
/** All of memory, where only the brackets after it are looked at. */
const STORE = 'memory';
const FROM = { global: 1000, main: 7000, f: 5000 };

function tokens(code: string): Tok[] {
    const out: Tok[] = [];
    let [line, gap] = [1, ''];
    for (const [v, blank, str, id, num] of code.matchAll(PIECE)) {
        if (blank !== undefined) {
            const lines = v.split('\n').length - 1;
            gap += lines ? '\n'.repeat(lines) : ' ';
            line += lines;
            continue;
        }
        out.push({ v, line, gap, kind: id ? 'id' : num || str ? 'num' : 'op' });
        gap = '';
    }
    return out;
}

interface Func {
    name: string;
    line: number;
    from: number;
    to: number;
    /** The cell its argument goes to. */
    takes?: number;
}
/** Where everything is. It makes something of any text, right or wrong: what's wrong is told by those who read it next. */
function survey(code: string) {
    const t = tokens(code);
    const cells: Cell[] = [];
    const funcs: Func[] = [];
    const drop = new Set<number>();
    /** Commas between two variables, and variables that begin as 0. */
    const [commas, bare, loose] = [new Set<number>(), new Set<number>(), new Set<number>()];
    const faults: Fault[] = [];
    const wrong = (line: number, says: string) => void faults.push(new Fault(line, says));
    const isType = (i: number) => t[i]?.kind === 'id' && TYPES.includes(t[i].v);
    const declare = ({ v: name, line }: Tok, of: Cell['of'], ptr: boolean, init = 0) => {
        const old = cells.findIndex(c => c.name === name && c.of === of);
        if (old >= 0) return old;
        const from = of === undefined ? FROM.global : of ? FROM.f : FROM.main;
        cells.push({ name, of, ptr, init, line, addr: from + cells.filter(c => c.of === of).length });
        return cells.length - 1;
    };
    /** A declaration that begins at `i`. */
    const lets = (i: number, of: Cell['of']) => {
        let [deep, fresh, ptr] = [0, true, false];
        const inFor = t[i - 1]?.v === '(';
        for (let j = i + 1; j < t.length; j++) {
            const { v, line, kind } = t[j];
            if (fresh) {
                if (v === '*') {
                    ptr = true;
                    drop.add(j);
                    continue;
                }
                if (kind !== 'id') return;
                let init = 0;
                if (t[j + 1]?.v === '[') wrong(line, `变量「${v}」只能存放一个数，本关不能定义数组。`);
                if (t[j + 1]?.v !== '=') bare.add(j);
                else if (of === undefined) {
                    const minus = t[j + 2]?.v === '-' ? 1 : 0;
                    init = (minus ? -1 : 1) * Number(t[j + 2 + minus]?.v);
                    if (Number.isNaN(init) || ![',', ';'].includes(t[j + 3 + minus]?.v)) wrong(line, `全局变量「${v}」的初值必须是一个常数。`);
                }
                declare(t[j], of, ptr, init || 0);
                [fresh, ptr] = [false, false];
                continue;
            }
            if (v === '(') deep++;
            else if (v === ')' && --deep < 0) return;
            else if (v === ',' && !deep) {
                if (inFor) wrong(line, '圆括号中只能定义一个变量。');
                commas.add(j);
                fresh = true;
            } else if (v === ';') return;
        }
    };
    let i = 0;
    while (i < t.length) {
        let name = i + 1;
        while (t[name]?.v === '*') name++;
        if (!isType(i) || t[name]?.kind !== 'id' || t[name + 1]?.v !== '(') {
            // Outside of both functions.
            if (isType(i)) lets(i, undefined);
            else loose.add(i);
            const line = t[i].line;
            while (i < t.length && t[i].v !== ';' && !(t[i].line > line && isType(i))) i++;
            if (t[i]?.v === ';') i++;
            continue;
        }
        const f: Func = { name: t[name].v, line: t[name].line, from: 0, to: 0 };
        const of = f.name === 'main' ? 0 : 1;
        let j = name + 2;
        for (let ptr = false; j < t.length && t[j].v !== ')' && t[j].v !== '{'; j++) {
            if (t[j].v === '*') {
                ptr = true;
                drop.add(j);
            } else if (t[j].kind === 'id' && !TYPES.includes(t[j].v)) {
                if (f.takes !== undefined) wrong(t[j].line, `函数「${f.name}」最多接受一个参数。`);
                f.takes ??= declare(t[j], of, ptr);
            }
        }
        while (j < t.length && t[j].v !== '{') j++;
        f.from = j;
        for (let deep = 0; j < t.length; j++) {
            if (t[j].v === '{') deep++;
            else if (t[j].v === '}' && !--deep) break;
            else if (isType(j)) {
                let end = j + 1;
                while (t[end]?.v === '*') end++;
                if (t[j - 1]?.v === '(' && t[end]?.v === ')') for (let k = j - 1; k <= end; k++) drop.add(k);
                else lets(j, of);
            }
        }
        f.to = Math.min(j, t.length);
        funcs.push(f);
        i = j + 1;
    }
    /** `*` and `&` that have nothing before them to be multiplied. */
    const unary = new Set<number>();
    const tests: boolean[] = [];
    let after = false;
    t.forEach((x, k) => {
        if (drop.has(k)) return;
        if ((x.v === '*' || x.v === '&') && !after) unary.add(k);
        if (x.v === '(') tests.push(['if', 'while', 'for'].includes(t[k - 1]?.v));
        after = x.v === ')' ? !tests.pop() : x.v === ']' || (x.kind === 'num') || (x.kind === 'id' && !WORDS.includes(x.v));
    });
    return { t, cells, funcs, drop, commas, bare, loose, unary, faults };
}
/** What the two are called. */
export const other = (mode: Mode) => (mode === 'thread' ? ['T1', 'T2'] : ['父进程', '子进程']) as readonly [string, string];

interface Host {
    mode: Mode;
    typed: readonly number[];
    next: number;
    /** The first number each of them was given. */
    got: [number | null, number | null];
    born: boolean;
    out: { who: number; v: number | string; early: boolean }[];
    at: number;
    /** Whether descriptor 3 is open: for the process of T1, and for the child's. */
    open: [boolean, boolean];
    left: number;
    /** T2 ended the whole process. */
    quit?: true;
    crash?: { who: number; line: number; addr: number | string; gone: boolean };
}
interface Ready {
    p: Program<Host>;
    cells: Cell[];
    /** The two begin here. */
    from: (sc: Scene) => World<Host>;
}
interface Scene {
    mode: Mode;
    typed: readonly number[];
}

function prepare(level: number, code: string): Ready {
    const L = LEVELS[level];
    const s = survey(code);
    const { t, cells, funcs, unary } = s;
    const N = cells.length;
    const two = L.maker !== 'fork';
    const names = two ? ['f', 'main'] : ['main'];
    const inside = (k: number) => funcs.find(f => k > f.from && k < f.to);
    const cellOf = (name: string, of: Cell['of']) => {
        const own = cells.findIndex(c => c.name === name && c.of === of);
        return own >= 0 ? own : cells.findIndex(c => c.name === name && c.of === undefined);
    };
    const passed = (k: number) => t[k].v === 'f' && t[k - 1]?.v === '(' && t[k - 2]?.v === L.maker;

    const real = (k: number) => {
        while (s.drop.has(k)) k++;
        return k;
    };
    /* Read as it stands, only without its stars, so that what's wrong is said in
       the reader's own words. What a star before a bracket or a number leads to
       can be written to, and there it's an element of an array. */
    const text = t.map((x, k) => (s.drop.has(k) || (unary.has(k) && x.v === '*') ? '' : passed(k) ? '0' : x.v));
    for (const k of [...unary].reverse()) {
        const from = real(k + 1);
        if (t[k].v !== '*' || (t[from]?.v !== '(' && t[from]?.kind !== 'num')) continue;
        let to = from;
        if (t[from].v === '(') for (let deep = 0; to < t.length; to++) if ((deep += +(t[to].v === '(') - +(t[to].v === ')')) === 0) break;
        if (to === t.length) continue;
        text[k] = `${STORE}[`;
        text[to] += ']';
    }
    const shadow = t.map((x, k) => x.gap + text[k]).join('');
    parse(shadow);
    if (s.faults.length) throw s.faults[0];
    for (const name of names) if (!funcs.some(f => f.name === name)) throw new Fault(1, `程序中没有函数 ${name}()。`);
    for (const f of funcs) if (!names.includes(f.name) || funcs.find(x => x.name === f.name) !== f) throw new Fault(f.line, `本关的程序只由 ${names.map(n => `${n}()`).join(' 和 ')} 组成。`);
    for (const k of s.loose) throw new Fault(t[k].line, '函数之外只能定义变量。');
    const outer = cells.find(c => c.of === undefined);
    if (outer && !L.globals) throw new Fault(outer.line, `\`${outer.name}\` 是全局变量，而本关的程序不能定义全局变量。`);
    t.forEach((x, k) => {
        const fn = inside(k);
        if (!fn || x.kind !== 'id' || s.drop.has(k) || WORDS.includes(x.v)) return;
        const of = fn.name === 'main' ? 0 : 1;
        if (t[k + 1]?.v === '(') {
            if (names.includes(x.v)) throw new Fault(x.line, x.v === 'f' ? `\`main()\` 直接调用 \`f()\` 时，执行它的仍是 ${other(L.modes[0])[0]}，程序没有产生 ${other(L.modes[0])[1]}。` : '程序不能调用 main()。');
            return;
        }
        if (cellOf(x.v, of) < 0 && cells.some(c => c.name === x.v)) throw new Fault(x.line, `\`${x.v}\` 是 \`${of ? 'main' : 'f'}()\` 的局部变量，\`${fn.name}()\` 不能使用这一名称。`);
    });
    const calls = library(L, cells, funcs.find(f => f.name === 'f')?.takes, () => p);
    compile(shadow, { shared: { [STORE]: [0], ...Object.fromEntries(cells.filter(c => c.of === undefined).map(c => [c.name, 0])) }, calls });

    /* Every variable becomes a cell of one array, and every star asks where its address is. */
    const place = (k: number) => `_[_b() + ${k}]`;
    const write = (f: Func): string => {
        const of = f.name === 'main' ? 0 : 1;
        const many = (i: number, end: (k: number) => boolean): [string, number] => {
            let out = '';
            while (i < f.to && !end(i)) {
                const [piece, to] = one(i);
                out += piece;
                i = to;
            }
            return [out, i];
        };
        const close = (i: number): [string, number] => {
            let deep = 0;
            const [text, to] = many(i + 1, k => {
                if (t[k].v === '(') deep++;
                return t[k].v === ')' && !deep--;
            });
            return [`(${text}${t[to]?.gap ?? ''})`, to + 1];
        };
        /** What a star or an `&` stands before. */
        const operand = (at: number): [string, number] => {
            const i = real(at);
            const x = t[i];
            if (unary.has(i)) return one(i);
            if (x?.v === '(') return close(i);
            if (x?.kind !== 'id') return [x?.v ?? '', i + 1];
            const k = cellOf(x.v, of);
            if (k < 0) {
                const [args, to] = t[i + 1]?.v === '(' ? close(i + 1) : ['', i + 1];
                return [x.v + args, to];
            }
            const step = ['++', '--'].includes(t[i + 1]?.v);
            return [place(k) + (step ? t[i + 1].v : ''), i + (step ? 2 : 1)];
        };
        const one = (i: number): [string, number] => {
            const x = t[i];
            if (s.drop.has(i)) return [x.gap, i + 1];
            if (unary.has(i) && x.v === '*') {
                const next = t[real(i + 1)];
                const k = next?.kind === 'id' ? cellOf(next.v, of) : -1;
                if (k >= 0 && !cells[k].ptr) throw new Fault(x.line, `\`${next.v}\` 存放的是整数，不是地址，因此程序不能使用 \`*${next.v}\`。`);
                const [text, to] = operand(i + 1);
                return [`${x.gap}_[_a(${text})]`, to];
            }
            if (unary.has(i)) {
                const next = t[i + 1];
                if (next?.v === '*') return [`${x.gap}${operand(i + 2)[0]}`, operand(i + 2)[1]];
                const k = next?.kind === 'id' ? cellOf(next.v, of) : -1;
                if (k < 0) throw new Fault(x.line, '「&」之后必须是一个变量。');
                return [`${x.gap}${cells[k].addr}`, i + 2];
            }
            if (s.commas.has(i)) return [`${x.gap};`, i + 1];
            if (x.kind !== 'id') return [x.gap + x.v, i + 1];
            if (TYPES.includes(x.v)) return [x.gap, i + 1];
            if (passed(i)) return [`${x.gap}0`, i + 1];
            if (x.v === 'return' && !of) {
                // Whoever comes back from main() ends the process.
                let to = i;
                let lines = '';
                while (t[to] && t[to].v !== ';') lines += t[to++].gap;
                return [`${lines} _end()`, to];
            }
            const k = t[i + 1]?.v === '(' ? -1 : cellOf(x.v, of);
            return [x.gap + (k < 0 ? x.v : place(k) + (s.bare.has(i) ? ' = 0' : '')), i + 1];
        };
        const body = many(f.from + 1, () => false)[0];
        return `${'\n'.repeat(t[f.from].line - 1)}${of ? '_go();' : ''}${body}${t[f.to].gap}${of ? '' : ' _end();'}`;
    };
    const p: Program<Host> = compile(
        names.length > 1 ? [write(funcs.find(f => f.name === 'main')!), write(funcs.find(f => f.name === 'f')!)] : write(funcs[0]),
        { shared: { _: Array<number>(2 * N + 1).fill(0) }, calls },
    );
    const from = ({ mode, typed }: Scene) => {
        const host: Host = { mode, typed, next: 0, got: [null, null], born: false, out: [], at: 0, open: [true, true], left: 0 };
        const w = start(p, two ? [{ from: 0 }, { from: 1 }] : [{}], host);
        cells.forEach((c, i) => (w.mem[i] = c.init));
        if (two) w.procs[1].over = true;
        return w;
    };
    return { p, cells, from };
}

/** What the code can call. Everything the two can or can't do to one another is here. */
function library(L: Level, cells: readonly Cell[], takes: number | undefined, program: () => Program<Host>): Record<string, Call<Host>> {
    const N = cells.length;
    const lineAt = (w: World<Host>, who: number) => program().ops[w.procs[who].at - 1].line;
    const mine = (h: Host, who: number) => (h.mode === 'thread' ? 0 : (who as 0 | 1));
    const stop = (w: World<Host>, who: number) => {
        const h = w.host;
        w.procs.forEach((q, i) => {
            if (h.mode === 'process' && i !== who) return;
            Object.assign(q, { over: true, stack: [], frames: [{ back: -1, vars: [] }] });
        });
    };
    const isOver = (w: World<Host>) => !w.host.born || w.procs[1].over;
    /** The child has all the memory its parent had, at the same addresses. */
    const copied = (w: World<Host>) => {
        for (let i = 0; i < N; i++) w.mem[N + i] = w.mem[i];
        w.host.open[1] = w.host.open[0];
    };
    const once = (w: World<Host>, who: number) => {
        if (w.host.born || who) throw new Fault(lineAt(w, who), `程序再次执行了 \`${L.maker}()\`，而本关只有${w.host.mode === 'thread' ? ' T1 和 T2' : '父进程和子进程'}。`);
        w.host.born = true;
    };
    const make: Call<Host> = {
        takes: L.maker === 'create' ? [1, 2] : 1,
        run: ([, v]: number[], { world, host, who }) => {
            once(world, who);
            if (host.mode === 'process') copied(world);
            if (takes !== undefined) world.mem[(host.mode === 'process' ? N : 0) + takes] = v ?? 0;
            world.procs[1].over = false;
            return 1201;
        },
    };
    const await_: Call<Host> = { takes: 0, can: (_, { world, who }) => !!who || isOver(world), run: (_, { host, who }) => (who || !host.born ? -1 : L.maker === 'fork' ? host.left : 0) };
    const move = (h: Host, who: number, fd: number, to: number) => (fd !== FD || !h.open[mine(h, who)] || to < 0 ? -1 : (h.at = to));
    const all: Record<string, Call<Host>> = {
        create: make,
        start: make,
        fork: {
            takes: 0,
            run: (_, cx) => {
                once(cx.world, cx.who);
                copied(cx.world);
                cx.fork();
                return 1201;
            },
        },
        join: await_,
        wait: await_,
        exit: {
            takes: [0, 1],
            run: ([n]: number[], { world, host, who }) => {
                if (who) host.left = (n ?? 0) & 255;
                if (who && host.mode === 'thread') host.quit = true;
                stop(world, who);
            },
        },
        input: {
            takes: 0,
            run: (_, { host, who }) => {
                const v = host.typed[host.next] ?? 0;
                host.next = Math.min(host.next + 1, host.typed.length);
                host.got[who as 0 | 1] ??= v;
                return v;
            },
        },
        print: { takes: 1, run: ([v]: (number | string)[], { world, host, who }) => void host.out.push({ who, v, early: !isOver(world) || !host.born }) },
        lseek: { takes: 2, run: ([fd, to]: number[], { host, who }) => move(host, who, fd, to) },
        tell: { takes: 1, run: ([fd]: number[], { host, who }) => move(host, who, fd, host.at) },
        read: {
            takes: 2,
            run: ([fd, n]: number[], { host, who }) => {
                const from = host.at;
                const to = move(host, who, fd, Math.max(from, Math.min(LENGTH, from + Math.max(0, n))));
                return to < 0 ? -1 : to - from;
            },
        },
        close: {
            takes: 1,
            run: ([fd]: number[], { host, who }) => {
                const k = mine(host, who);
                if (fd !== FD || !host.open[k]) return -1;
                host.open[k] = false;
                return 0;
            },
        },
    };
    return {
        ...Object.fromEntries(L.calls.map(c => [c, all[c]])),
        _go: { takes: 0, run: () => undefined },
        _end: { takes: 0, run: (_, { world, who }) => stop(world, who) },
        /** Where this one's memory begins. */
        _b: { takes: 0, quiet: true, run: (_, { host, who }) => (host.mode === 'process' && who ? N : 0) },
        /** The cell at an address, if there's one for this process just now. */
        _a: {
            takes: 1,
            quiet: true,
            run: ([addr]: number[], { world, host, who }) => {
                const k = cells.findIndex(c => c.addr === addr);
                const gone = k >= 0 && cells[k].of === 1 && host.mode === 'thread' && isOver(world);
                if (k >= 0 && !gone && !(cells[k].of === 1 && host.mode === 'process' && !who)) return k + (host.mode === 'process' && who ? N : 0);
                host.crash = { who, line: lineAt(world, who), addr, gone };
                stop(world, who);
                return 2 * N;
            },
        },
    };
}

/* ── every order there is, and one of them to look at ── */

export interface Frame {
    mode: Mode;
    /** The line each is at, if it is there at all. */
    lines: [number | undefined, number | undefined];
    born: boolean;
    over: [boolean, boolean];
    /** What's in the cells of each: threads have the same ones. */
    mem: [readonly number[], readonly number[]];
    /** Who did something just now, and to what: a cell, or something of the system's. */
    who?: number;
    hit?: number | 'file' | 'out' | 'key' | 'fd';
    typed: readonly number[];
    next: number;
    out: { who: number; v: number | string }[];
    at: number;
    open: [boolean, boolean];
    /** The descriptor it asked was closed: all it got is -1. */
    shut?: boolean;
    /** The child's exit code. */
    left: number;
}
export interface Run {
    frames: Frame[];
    cells: Cell[];
    won: boolean;
    says: string;
    line?: number;
}

const HITS: Record<string, Frame['hit']> = { print: 'out', input: 'key', lseek: 'file', tell: 'file', read: 'file', close: 'fd' };
const cellIn = (d: Did) => (d.what === 'call' ? undefined : Number(/\d+/.exec(d.name)![0]));

function shoot({ p, cells }: Ready, first: World<Host>, path: readonly number[]): { frames: Frame[]; dids: Did[]; last: World<Host> } {
    const N = cells.length;
    const frame = (w: World<Host>, did?: Did): Frame => {
        const { host } = w;
        const k = did && cellIn(did);
        const line = (who: number) => {
            const q = w.procs[who];
            if (!q || (who && !host.born)) return undefined;
            return did?.who === who ? did.line : q.over ? undefined : lineOf(p, q).line;
        };
        const mine = w.mem.slice(0, N);
        const shut = !!did && HITS[did.name] === 'file' && !host.open[host.mode === 'thread' ? 0 : (did.who as 0 | 1)];
        return {
            mode: host.mode,
            lines: [line(0), line(1)],
            born: host.born,
            over: [w.procs[0].over, host.born && w.procs[1].over],
            mem: [mine, host.mode === 'process' && host.born ? w.mem.slice(N, 2 * N) : mine],
            who: did?.who,
            hit: k === undefined ? did && (shut ? 'fd' : HITS[did.name]) : k % N,
            shut,
            left: host.left,
            typed: host.typed,
            next: host.next,
            out: host.out.map(({ who, v }) => ({ who, v })),
            at: host.at,
            open: [host.open[0], host.open[host.mode === 'thread' ? 0 : 1]],
        };
    };
    const { shown, world } = replay(p, first, path);
    const frames = [frame(first)];
    let before = first;
    for (const { did, world: w } of shown) {
        const k = cellIn(did);
        const own = did.what === 'read' && cells[k! % N]?.of === did.who;
        // One that ends takes the other with it only if they are threads.
        const alone = did.name === '_end' && !(did.who === 0 && w.host.mode === 'thread' && before.host.born && !before.procs[1].over);
        if (!own && !alone && did.name !== '_go') frames.push(frame(w, did));
        before = w;
    }
    // Nobody watches a loop go round for ever: its beginning and its end will do.
    return { frames: frames.length > 44 ? [...frames.slice(0, 26), ...frames.slice(-18)] : frames, dids: shown.map(s => s.did), last: world };
}

/** One order in which it goes well: T1 goes first for as long as it can, so that it's seen to wait. */
function lazy(p: Program<Host>, first: World<Host>): number[] {
    const w = copyWorld(first);
    const path: number[] = [];
    const seen = new Set<string>();
    while (path.length < 400) {
        const key = JSON.stringify([w.mem, w.host, w.procs[0]]);
        const who = ready(p, w, 0) && !seen.has(key) ? 0 : w.procs[1] && ready(p, w, 1) ? 1 : 0;
        seen.add(key);
        if (!step(p, w, who)) break;
        path.push(who);
    }
    return path;
}

/** On from where nothing can end any more, some way into the loop, and the line it begins in. */
function turns(p: Program<Host>, first: World<Host>, path: readonly number[]): { path: number[]; line: number } {
    const w = replay(p, first, path).world;
    const more: { who: number; line: number }[] = [];
    while (more.length < 200) {
        // Whoever can still end does so first: what's left is the loop.
        const who = w.procs[1] && ready(p, w, 1) && (more.length < 60 || !ready(p, w, 0)) ? 1 : 0;
        const did = step(p, w, who);
        if (!did) break;
        more.push({ who, line: did.line });
    }
    const line = Math.min(...more.slice(-40).map(d => d.line));
    const from = more.findIndex(d => d.line === line);
    return { path: [...path, ...more.slice(0, from + 6).map(d => d.who)], line };
}

const answer = (mode: Mode) => (mode === 'thread' ? '线程' : '进程');

function tell(level: number, sc: Scene, nth: number, cells: readonly Cell[], w: World<Host>, dids: readonly Did[]): string {
    const L = LEVELS[level];
    const N = cells.length;
    const { host } = w;
    const [a, b] = level === 3 ? ['`main()` ', '`f()` '] : sc.mode === 'thread' ? ['T1 ', 'T2 '] : other(sc.mode);
    if (host.crash) {
        const { who, line, addr, gone } = host.crash;
        const why = gone ? 'T2 已经终止，它的内存已被收回' : addr === 0 ? '0 不是有效的地址' : '该地址不属于任何变量';
        return `第 ${line} 行访问地址 ${addr}，而${why.startsWith('T') || why.startsWith('0') ? ' ' : ''}${why}。${sc.mode === 'thread' ? '系统终止了整个进程，两个线程都停止执行。' : `系统终止了${who ? '子' : '父'}进程。`}`;
    }
    const theirs = host.out.find(o => o.who);
    if (theirs) return level === 3 ? '输出结论的是 `f()`，而本关由 `main()` 输出结论。' : `输出 ${theirs.v} 的是${sc.mode === 'thread' ? ' ' : ''}${b.trim()}，${a}仍然没有得到这个数。`;
    if (host.out.length > 1) return `${a}输出了 ${host.out.length} 次，而本关只要求它输出一次。`;
    const [said] = host.out;
    if (!host.born) return `程序没有执行 \`${L.maker}()\`，${level === 3 ? '`f()` 始终没有执行' : `${b}没有产生`}。`;
    if (!said) return host.quit ? `${b}执行 \`exit()\`，整个进程随之终止，${a}没有机会输出。` : `${a}执行完毕，却没有输出任何内容。`;
    const { v } = said;
    if (said.early) return level === 3 ? `${a}输出「${v}」时，${b}尚未执行完毕。` : `系统先执行了${sc.mode === 'thread' ? ' T1。T1 ' : '父进程。父进程'}输出 ${v} 时，${b}尚未执行完毕。`;
    if (level === 3) {
        const kind = sc.mode === 'thread' ? '线程' : '子进程';
        if (v !== '线程' && v !== '进程') return `程序输出 ${v}，而结论应当是「线程」或者「进程」。`;
        const moved = dids.some(d => d.who === 1 && d.name === 'lseek') && dids.some(d => d.who === 0 && d.name === 'tell');
        if (moved && sc.mode === 'process' && host.open[1]) return '子进程移动的也是同一个读写位置，因此程序把子进程误认为线程。';
        return `这一次产生的是${kind}，程序却输出「${v}」。`;
    }
    const t = host.got[1];
    if (t === null) return `${b}没有执行 \`input()\`，因此没有取得任何数。`;
    if (host.got[0] !== null && v === host.got[0]) return `${a}执行 \`input()\`，得到的是另一个数 ${v}，而${sc.mode === 'thread' ? ' ' : ''}${b}取得的是 ${t}。`;
    const wrote = dids.filter(d => d.who === 1 && d.what === 'write' && d.value === t).map(d => cells[cellIn(d)! % N]);
    if (sc.mode === 'process') {
        if (v === (t & 255) && dids.some(d => d.who === 0 && d.name === 'wait')) return `退出码至多为 255，${t} 超过了这一上限，父进程因此得到 ${v}。`;
        if (v === LENGTH && dids.some(d => d.name === 'read')) return `文件只有 ${LENGTH} 字节，\`read()\` 到达末尾便停止，因此父进程得到 ${v}。`;
        const read = new Set(dids.filter(d => d.who === 0 && d.what === 'read').map(d => cellIn(d)));
        const same = wrote.find(c => read.has(cells.indexOf(c)));
        if (same) return `子进程只把自己的 \`${same.name}\` 改为 ${t}。父进程的 \`${same.name}\` 位于另一份内存，它的值仍然是 ${w.mem[cells.indexOf(same)]}。`;
    } else {
        const own = wrote.filter(c => c.of === 1).pop();
        if (own && !wrote.some(c => c.of !== 1)) return `T2 把 ${t} 写入自己的 \`${own.name}\`，T1 的变量没有改变，因此 T1 输出 ${v}。`;
    }
    // It was read in time to be printed, but not late enough to be the number.
    const sent = dids.findIndex(d => d.who === 1 && (d.name === 'lseek' || (d.what === 'write' && d.value === t)));
    const from = dids[sent]?.name === 'lseek' ? 'tell' : dids[sent]?.name;
    const read = dids.map(d => d.who === 0 && d.what !== 'write' && d.name === from && d.value === v).lastIndexOf(true);
    if (read >= 0 && read < sent) return `${b}尚未存入 ${t}，${a}便已读出原有的值 ${v}，随后把它输出。`;
    if (nth) return `从键盘键入的数换成 ${t} 之后，${a}输出 ${v}。`;
    return `${b}取得的数是 ${t}，${a}却输出 ${v}。`;
}

/** The last level can also be solved with an address, and then that's what has been found out. */
const BY_MEMORY = '线程写入的是 `main()` 自己的内存；子进程写入的是同一地址上的副本，父进程的内存不受影响。';

/** How things stand before the code runs. */
export function rest(level: number, code: string): Pick<Run, 'frames' | 'cells'> {
    const { cells } = survey(plain(code));
    const mem = cells.map(c => c.init);
    const mode = LEVELS[level].modes[0];
    return { cells, frames: [{ mode, lines: [undefined, undefined], born: false, over: [false, false], mem: [mem, mem], typed: level === 3 ? [] : TYPED[0], next: 0, out: [], at: 0, open: [true, true], left: 0 }] };
}

export function judge(level: number, typed: string): Run {
    const L = LEVELS[level];
    const code = plain(typed);
    const scenes: Scene[] = level === 3 ? L.modes.map(mode => ({ mode, typed: [] })) : TYPED.map(numbers => ({ mode: L.modes[0], typed: numbers }));
    const { cells, frames: [idle] } = rest(level, typed);
    const frames: Frame[] = [];
    try {
        const r = prepare(level, code);
        const right = ({ host }: World<Host>, sc: Scene) => host.out.length === 1 && !host.out[0].who && host.out[0].v === (level === 3 ? answer(sc.mode) : host.got[1]);
        for (const [nth, sc] of scenes.entries()) {
            const first = r.from(sc);
            const found = explore(r.p, first, {
                most: MOST,
                bad: ({ host }) => (host.crash || host.out.length > 1 || host.out.some(o => o.who) ? 'bad' : undefined),
                end: w => (right(w, sc) ? undefined : 'end'),
            });
            if (found.ok) {
                // The other numbers are only tried, not shown; the other way of starting f() is.
                if (!nth || level === 3) frames.push(...shoot(r, first, lazy(r.p, first)).frames);
                continue;
            }
            if (found.why === 'huge') return { frames: [{ ...idle, typed: sc.typed }], cells, won: false, says: '程序可能经过的状态过多，无法逐一检验。程序中的循环需要有明确的出口。' };
            const turning = found.why === 'spin' ? turns(r.p, first, found.path) : undefined;
            const shown = shoot(r, first, turning?.path ?? found.path);
            if (level !== 3) frames.length = 0;
            frames.push(...shown.frames);
            const line = turning?.line ?? (found.why === 'stuck' ? lineOf(r.p, found.world.procs.find(q => !q.over)!).line : undefined);
            return { frames, cells, won: false, line, says: line ? `第 ${line} 行的循环没有出口，程序始终没有结束。` : tell(level, sc, nth, cells, shown.last, shown.dids) };
        }
    } catch (e) {
        if (!(e instanceof Fault)) throw e;
        return { frames: [idle], cells, won: false, says: e.message, line: e.line };
    }
    return { frames, cells, won: true, says: level === 3 && !/\bclose\b/.test(code) ? BY_MEMORY : L.learnt };
}
