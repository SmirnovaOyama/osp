import type { Must } from '../../../scripts/learn.ts';
import { explore, replay } from './explore.ts';
import { judge, type Phase } from './judge.ts';
import { Fault, parse } from './parse.ts';
import { callFunction, compile, copyWorld, peek, PV, runAlone, start, step, type Call, type Env, type Ref } from './run.ts';

/* The little language, checked: node scripts/learn.ts kit */

export default function check(must: Must): void {
    const is = (what: string, got: unknown, want: unknown) => {
        const [g, w] = [JSON.stringify(got), JSON.stringify(want)];
        must(g === w, `${what}：得到 ${g}，应当是 ${w}`);
    };
    const fault = (code: string, env: Env = {}) => {
        try {
            compile(code, env);
            return '';
        } catch (e) {
            return e instanceof Fault ? `${e.line}：${e.message}` : String(e);
        }
    };
    const f = (code: string, name: string, ...args: number[]) => callFunction(compile(code), name, args, {});

    /* sums, choices, loops */
    is('gcd', f('int gcd(int a, int b) {\n while (b) { int t = a % b; a = b; b = t; }\n return a;\n}', 'gcd', 48, 36), 12);
    is('fib', f('int fib(int n) { if (n < 2) return n; return fib(n - 1) + fib(n - 2); }', 'fib', 12), 144);
    is('array', f('int f(int n) { int a[5] = {5, 3, 9}; int s = 0; for (int i = 0; i < 5; i++) s += a[i] * (i + 1); a[n]++; return s * 10 + a[n]; }', 'f', 2), 390);
    is('do', f('int f(int n) { int i = 0; do { i++; if (i == 3) continue; if (i > 5) break; } while (i < n); return i; }', 'f', 99), 6);
    is('order', [f('int f(int a) { return 1 + 2 * 3 << 1 | 1; }', 'f', 0), f('int f(int a) { return a > 1 && a < 5 || a == 9; }', 'f', 9), f('int f(int a) { return -a + ~a; }', 'f', 4), f('int f(int a) { return a ? 7 : 8; }', 'f', 0)], [15, 1, -9, 8]);
    is('bits', f('int f(int p) { return (p & 0xFFF) + ((p >> 12) << 4); }', 'f', 0x3abc), 0xabc + 48);
    is('steps', [f('int f(int a) { int b = a++; return b * 100 + a; }', 'f', 4), f('int f(int a) { int b = ++a; return b * 100 + a; }', 'f', 4), f('int f(int a) { int b[2]; b[a = 1] = 3; return b[1] + a; }', 'f', 0), f('int f(int a) { int b; int c; b = c = a; return b + c; }', 'f', 4)], [405, 505, 4, 8]);
    is('short', f('int f(int i) { int a[3] = {1, 2, 3}; while (i < 3 && a[i] != 9) i++; return i; }', 'f', 0), 3);
    is('chinese keys', f('int f（int a）｛ return a ＋ 1；｝', 'f', 4), 5);

    /* what's wrong, said */
    is('no ;', fault('int a = 1\na = 2;'), '1：第 1 行的「1」之后缺少「;」。');
    is('no )', fault('int a;\nwhile (a < 3 {\n a++;\n}'), '2：第 2 行的「while」缺少「)」，此处却是「{」。');
    is('no value', fault('int f() {\n return\n}'), '2：第 2 行的「return」之后缺少返回值或「;」。');
    is('no }', fault('int a;\nwhile (a < 3) {\n a++;\n'), '2：第 2 行的「{」没有与之配对的「}」。');
    is('unknown', fault('conut = 1;', { shared: { count: 0 } }), '1：变量「conut」没有定义，与它相近的名字是「count」。');
    is('nothing like it', fault('x = n;', { shared: { x: 0 } }), '1：变量「n」没有定义。');
    is('unknown call', fault('p(S);', { shared: { S: 1 }, calls: PV as Env['calls'] }), '1：函数「p」没有定义，与它相近的名字是「P」。');
    is('arguments', fault('P();', { shared: { S: 1 }, calls: PV as Env['calls'] }), '1：函数「P」需要 1 个参数，代码给出了 0 个。');
    is('semaphore', fault('S = 3;', { shared: { S: 1 }, semaphores: ['S'], calls: PV as Env['calls'] }), '1：只有 P 操作和 V 操作能够访问信号量「S」。');
    is('break', fault('break;'), '1：「break」只能出现在循环之中。');
    is('else', fault('else a = 1;'), '1：第 1 行的「else」之前没有「if」。');
    is('empty', fault(''), '');
    const run = (code: string) => {
        try {
            const p = compile(code);
            runAlone(p, start(p, [{}], {}), 0, 5000);
            return '';
        } catch (e) {
            return e instanceof Fault ? `${e.line}：${e.message}` : String(e);
        }
    };
    is('endless', run('int a;\nwhile (1) a++;'), '2：第 2 行的循环始终没有结束。');
    is('range', run('int a[3];\na[3] = 1;'), '2：第 2 行访问了 `a[3]`，而 `a` 的编号只能取 0 至 2。');
    is('zero', run('int a = 0;\nint b = 4 / a;'), '2：第 2 行的除数为 0。');
    is('for ever down', run('int f(int a) { return f(a + 1); }\nf(1);'), '1：函数「f」不断调用自身，栈已经用尽。');

    /* two processes and one counter */
    const both = (a: string, b: string, env: Env<never>) => compile([a, b], env);
    const counter = compile<object>(['count++;', 'count--;'], { shared: { count: 5 } });
    const from = start(counter, [{ from: 0 }, { from: 1 }], {});
    const ends = new Set<number>();
    explore(counter, from, { end: w => void ends.add(peek(counter, w, 'count')) });
    is('counter ends', [...ends].sort(), [4, 5, 6]);
    const wrong = explore(counter, from, { end: w => (peek(counter, w, 'count') === 5 ? undefined : '错误') });
    is('counter found', !wrong.ok && [wrong.why, replay(counter, from, wrong.path).shown.map(s => `${s.did.who}${s.did.what}${s.did.value}`)], ['end', ['0read5', '1read5', '1write4', '0write6']]);

    /* rooms that only one may be in */
    type Room = { in: number };
    const room: Record<string, Call<Room>> = { ...(PV as unknown as Record<string, Call<Room>>), enter: { takes: 0, run: (_, { host }) => void host.in++ }, leave: { takes: 0, run: (_, { host }) => void host.in-- } };
    const alone = (code: string[], shared: Env['shared'], semaphores: string[] = []) => {
        const p = compile<Room>(code, { shared, semaphores, calls: room });
        const r = explore(p, start(p, code.map((_, i) => ({ from: i })), { in: 0 }), { bad: w => (w.host.in > 1 ? '两个进程同时进入' : undefined), endless: true });
        return r.ok ? 'ok' : r.why;
    };
    const peterson = (i: number) => `while (1) {\n flag[${i}] = 1;\n turn = ${1 - i};\n while (flag[${1 - i}] && turn == ${1 - i}) ;\n enter();\n leave();\n flag[${i}] = 0;\n}`;
    const lazy = (i: number) => `while (1) {\n turn = ${1 - i};\n flag[${i}] = 1;\n while (flag[${1 - i}] && turn == ${1 - i}) ;\n enter();\n leave();\n flag[${i}] = 0;\n}`;
    const lock = 'while (1) {\n while (lock) ;\n lock = 1;\n enter();\n leave();\n lock = 0;\n}';
    const sem = 'while (1) {\n P(S);\n enter();\n leave();\n V(S);\n}';
    is('peterson', alone([peterson(0), peterson(1)], { flag: [0, 0], turn: 0 }), 'ok');
    is('peterson, turned round', alone([lazy(0), lazy(1)], { flag: [0, 0], turn: 0 }), 'bad');
    is('a lock', alone([lock, lock], { lock: 0 }), 'bad');
    is('a semaphore', [alone([sem, sem, sem], { S: 1 }, ['S']), alone([sem, sem], { S: 2 }, ['S']), alone([sem, sem], { S: 0 }, ['S'])], ['ok', 'bad', 'ok']);
    const cross = both('P(A);\nP(B);\nV(B);\nV(A);', 'P(B);\nP(A);\nV(A);\nV(B);', { shared: { A: 1, B: 1 }, calls: PV as Env<never>['calls'] });
    const dead = explore(cross, start(cross, [{ from: 0 }, { from: 1 }], {} as never));
    is('deadlock', !dead.ok && [dead.why, dead.path], ['stuck', [0, 1]]);
    const polite = 'int i = 0;\nwhile (i < 1) {\n flag[me] = 1;\n if (flag[1 - me]) { flag[me] = 0; continue; }\n i = 1;\n flag[me] = 0;\n}';
    const nice = compile<object>(polite, { shared: { flag: [0, 0] }, given: ['me'] });
    is('polite', explore(nice, start(nice, [{ given: { me: 0 } }, { given: { me: 1 } }], {})).ok, true);
    const spin = compile<object>(['while (go == 0) ;', 'go = 0;'], { shared: { go: 0 } });
    const round = explore(spin, start(spin, [{ from: 0 }, { from: 1 }], {}));
    is('for ever', !round.ok && round.why, 'spin');

    /* fork */
    const forks = (code: string) => {
        const p = compile<{ kids: number[] }>(code, {
            calls: {
                fork: {
                    takes: 0,
                    run: (_, cx) => {
                        const child = cx.fork();
                        cx.host.kids[child] = cx.who;
                        return child;
                    },
                },
                exit: { takes: [0, 1], run: (_, cx) => cx.exit() },
            },
        });
        const w = start(p, [{}], { kids: [-1] });
        for (let i = 0; i < w.procs.length; i++) runAlone(p, w, i);
        return w.host.kids;
    };
    is('fork', forks('fork(); fork(); fork();').length, 8);
    is('fork chain', forks('for (int i = 0; i < 3; i++) if (fork() != 0) break;'), [-1, 0, 1, 2]);
    is('fork star', forks('for (int i = 0; i < 3; i++) if (fork() == 0) break;'), [-1, 0, 0, 0]);
    is('fork star by exit', forks('int i;\nfor (i = 0; i < 3; i++) {\n  if (!fork()) exit(0);\n}'), [-1, 0, 0, 0]);
    is('worlds are apart', (() => { const p = compile<object>('a = 1;', { shared: { a: 0 } }); const w = start(p, [{}], {}); const c = copyWorld(w); step(p, c, 0); return [w.mem, c.mem]; })(), [[0], [1]]);
    is('parse', parse('// nothing\n/* at\n all */\nint x;').body[0].line, 4);

    /* the largest of these */
    const pool = ['int i = 0;\nwhile (1) {\n P(empty);\n P(mutex);\n enter();\n leave();\n V(mutex);\n V(full);\n}', 'while (1) {\n P(full);\n P(mutex);\n enter();\n leave();\n V(mutex);\n V(empty);\n}'];
    is('buffer', alone([pool[0], pool[0], pool[1], pool[1]], { empty: 2, full: 0, mutex: 1 }, ['empty', 'full', 'mutex']), 'ok');

    /* what can go on for ever */
    type Hall = { at: Phase[] };
    const turn = (at: Phase): Call<Hall> => ({ takes: 0, run: (_, { host, who }) => void (host.at[who] = at) });
    const hall: Record<string, Call<Hall>> = {
        ...(PV as unknown as Record<string, Call<Hall>>),
        rest: turn('idle'),
        ask: turn('waits'),
        enter: turn('inside'),
        leave: turn('leaves'),
        TS: { takes: 1, refs: [0], run: ([l]: Ref[]) => { const was = l.get(); l.set(1); return was; } } as Call<never> as unknown as Call<Hall>,
        both: { takes: 2, refs: [0, 1], can: ([a, b]: Ref[]) => a.get() > 0 && b.get() > 0, run: ([a, b]: Ref[]) => { a.set(0); b.set(0); } } as Call<never> as unknown as Call<Hall>,
    };
    /** Which of the four rules it breaks: 忙则等待, 空闲让进, 有限等待 (with others passing by), 让权等待. */
    const broken = (codes: readonly (readonly [string, string])[], shared: Env['shared'], semaphores: string[] = [], fits?: (inside: number[]) => boolean) => {
        const p = compile<Hall>(codes.map(([a, b]) => `while (1) {\nrest();\nask();\n${a}\nenter();\nleave();\n${b}\n}`), { shared, semaphores, calls: hall });
        const from = start(p, codes.map((_, i) => ({ from: i })), { at: codes.map((): Phase => 'idle') });
        const j = judge(p, from, { phase: (w, who) => w.host.at[who], fits });
        for (const w of [j.shut, j.starves, j.spins]) {
            if (!w?.loop.length) continue;
            const there = replay(p, from, w.path).world;
            const again = replay(p, there, w.loop).world;
            must(JSON.stringify([there.mem, there.procs, there.host]) === JSON.stringify([again.mem, again.procs, again.host]), '反复执行的一段没有回到原处');
        }
        return [j.crowd && '忙', j.shut && '空', j.starves?.passed && '限', j.spins && '让'].filter(Boolean).join('');
    };
    const two = (f: (i: number, o: number) => [string, string]) => [f(0, 1), f(1, 0)];
    is('no lock', broken(two(() => ['', '']), {}), '忙');
    is('turns', broken(two((i, o) => [`while (turn != ${i}) ;`, `turn = ${o};`]), { turn: 0 }), '空让');
    is('look, then flag', broken(two((i, o) => [`while (flag[${o}]) ;\nflag[${i}] = 1;`, `flag[${i}] = 0;`]), { flag: [0, 0] }), '忙限让');
    is('flag, then look', broken(two((i, o) => [`flag[${i}] = 1;\nwhile (flag[${o}]) ;`, `flag[${i}] = 0;`]), { flag: [0, 0] }), '空让');
    is('after you', broken(two((i, o) => [`flag[${i}] = 1;\nwhile (flag[${o}]) {\n flag[${i}] = 0;\n flag[${i}] = 1;\n}`, `flag[${i}] = 0;`]), { flag: [0, 0] }), '限让');
    is('peterson keeps three', broken(two((i, o) => [`flag[${i}] = 1;\nturn = ${o};\nwhile (flag[${o}] && turn == ${o}) ;`, `flag[${i}] = 0;`]), { flag: [0, 0], turn: 0 }), '让');
    is('TS', broken(two(() => ['while (TS(lock)) ;', 'lock = 0;']), { lock: 0 }), '限让');
    is('semaphore keeps all', [2, 3].map(n => broken(Array.from({ length: n }, () => ['P(S);', 'V(S);'] as const), { S: 1 }, ['S'])), ['', '']);
    is('semaphore of 0', broken(two(() => ['P(S);', 'V(S);']), { S: 0 }, ['S']), '空');
    const reader = ['P(mutex);\nif (n == 0) P(rw);\nn++;\nV(mutex);', 'P(mutex);\nn--;\nif (n == 0) V(rw);\nV(mutex);'] as const;
    const writer = ['P(rw);', 'V(rw);'] as const;
    const books = (list: (readonly [string, string])[], readers: number) => broken(list, { mutex: 1, rw: 1, gate: 1, n: 0 }, ['mutex', 'rw', 'gate'], inside => inside.length < 2 || inside.every(q => q < readers));
    is('readers first', books([reader, reader, writer], 2), '限');
    const queued = ([a, b]: readonly [string, string]) => [`P(gate);\n${a}\nV(gate);`, b] as const;
    is('readers and writers in turn', books([queued(reader), queued(reader), [`P(gate);\n${writer[0]}`, `${writer[1]}\nV(gate);`]], 2), '');
    const forks4 = (take: (l: number, r: number) => string) => broken([0, 1, 2, 3].map(i => [take(i, (i + 1) % 4), `V(c[${i}]);\nV(c[${(i + 1) % 4}]);`] as const), { c: [1, 1, 1, 1] }, ['c'], () => true);
    is('philosophers', [forks4((l, r) => `P(c[${l}]);\nP(c[${r}]);`), forks4((l, r) => (l % 2 ? `P(c[${r}]);\nP(c[${l}]);` : `P(c[${l}]);\nP(c[${r}]);`)), forks4((l, r) => `both(c[${l}], c[${r}]);`)], ['空', '', '限']);
}
