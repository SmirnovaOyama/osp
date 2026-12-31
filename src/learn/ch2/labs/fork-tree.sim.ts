import { Fault, plain } from '../../lang/parse.ts';
import { compile, lineOf, start, step, type Call } from '../../lang/run.ts';

/* A program that forks, run the way a system runs it: each process there is
   goes on to its next call, all of them once in every beat, and a child sets
   out from where its parent was. What comes of it is a tree, and each level
   asks for one of a certain shape. */

/** As many processes as the system has room for: the one after that is refused, as a real one refuses it. */
export const MOST = 16;
const LONGEST = 40;

interface Host {
    parents: number[];
    /** The line of the call that made each. */
    by: number[];
    reaped: boolean[];
    refused: boolean;
}
export interface Beat {
    /** Whose child each is, counted from 0. The first is nobody's. */
    parents: number[];
    /** How many went through each line in this beat, and through which of its forks. */
    lines: [line: number, many: number, forks: number[]][];
}
export interface Grown {
    beats: Beat[];
    parents: number[];
    by: number[];
    refused: boolean;
    /** It went on for as long as anybody would watch. */
    endless: boolean;
    fault?: { line: number; says: string };
}

const calls = (at: () => number): Record<string, Call<Host>> => ({
    fork: {
        takes: 0,
        run: (_, cx) => {
            const { host } = cx;
            if (host.parents.length >= MOST) {
                host.refused = true;
                return -1;
            }
            const child = cx.fork();
            host.parents[child] = cx.who;
            host.by[child] = at();
            host.reaped[child] = false;
            return child + 1;
        },
    },
    exit: { takes: [0, 1], run: (_, cx) => cx.exit() },
    wait: {
        takes: [0, 1],
        can: (_, { host, who, world }) => {
            const kids = host.parents.flatMap((p, i) => (p === who && !host.reaped[i] ? [i] : []));
            return !kids.length || kids.some(i => world.procs[i].over);
        },
        run: (_, { host, who, world }) => {
            const gone = host.parents.findIndex((p, i) => p === who && !host.reaped[i] && world.procs[i].over);
            if (gone < 0) return -1;
            host.reaped[gone] = true;
            return gone + 1;
        },
    },
    getpid: { takes: 0, quiet: true, run: (_, { who }) => who + 1 },
    printf: { takes: [1, 5], quiet: true, run: () => undefined },
});

export function grow(code: string): Grown {
    let line = 0;
    const out: Grown = { beats: [{ parents: [-1], lines: [] }], parents: [-1], by: [0], refused: false, endless: false };
    try {
        const p = compile<Host>(code, { calls: calls(() => line) });
        const w = start(p, [{}], { parents: [-1], by: [0], reaped: [false], refused: false });
        const { host } = w;
        while (w.procs.some(q => !q.over)) {
            if (out.beats.length > LONGEST) {
                out.endless = true;
                break;
            }
            const went = new Map<number, [many: number, forks: Set<number>]>();
            const there = w.procs.length;
            for (let who = 0; who < there; who++) {
                const at = w.procs[who].at;
                line = lineOf(p, w.procs[who]).line;
                if (!step(p, w, who)) continue;
                const [many, forks] = went.get(line) ?? [0, new Set<number>()];
                // As they stand in the line from left to right: that's how they come one after another.
                if (p.ops[at].name === 'fork') forks.add(p.ops.slice(0, at).filter(o => o.name === 'fork' && o.line === p.ops[at].line).length);
                went.set(line, [many + 1, forks]);
            }
            out.beats.push({ parents: host.parents.slice(), lines: [...went].map(([n, [many, forks]]) => [n, many, [...forks]]) });
            if (!went.size) break;
        }
        out.parents = host.parents;
        out.by = host.by;
        out.refused = host.refused;
    } catch (e) {
        if (!(e instanceof Fault)) throw e;
        out.fault = { line: e.line, says: e.message };
    }
    return out;
}

/* ── a tree laid over another ── */

const kidsOf = (parents: readonly number[], i: number) => parents.flatMap((p, k) => (p === i ? [k] : []));

/** Which place of `want` each process takes, so that as many as can be take one. Whoever is left over takes none. */
export function fit(parents: readonly number[], want: readonly number[]): Map<number, number> {
    const best = (a: number, t: number): Map<number, number> => {
        const [mine, theirs] = [kidsOf(parents, a), kidsOf(want, t)];
        const pairs = mine.map(k => theirs.map(u => best(k, u)));
        let top: Map<number, number>[] = [];
        let most = -1;
        const deal = (i: number, used: number, sum: number, taken: Map<number, number>[]) => {
            if (i === mine.length) {
                if (sum > most) [most, top] = [sum, taken];
                return;
            }
            theirs.forEach((_, j) => {
                if (!(used & (1 << j))) deal(i + 1, used | (1 << j), sum + pairs[i][j].size, [...taken, pairs[i][j]]);
            });
            if (mine.length > theirs.length || !theirs.length) deal(i + 1, used, sum, taken);
        };
        deal(0, 0, 0, []);
        return new Map([[a, t], ...top.flatMap(m => [...m])]);
    };
    return best(0, 0);
}

export interface Place {
    /** The process that stands here, if any ever does. */
    who?: number;
    /** Whether the shape has this place. */
    wanted: boolean;
    parent: number;
    /** Across from 0 to 1, and how many stand above it. */
    x: number;
    deep: number;
}
/** The two as one drawing: places that both have, those only the shape has, and those that are too many. */
export function lay(parents: readonly number[], want: readonly number[] = []): { places: Place[]; wide: number; deep: number } {
    const at = want.length ? fit(parents, want) : new Map<number, number>();
    const places: Place[] = parents.map((parent, who) => ({ who, wanted: !want.length || at.has(who), parent, x: 0, deep: 0 }));
    const holder = new Map([...at].map(([who, t]) => [t, who]));
    want.forEach((up, t) => {
        if (holder.has(t)) return;
        holder.set(t, places.length);
        places.push({ wanted: true, parent: holder.get(up)!, x: 0, deep: 0 });
    });
    let wide = 0;
    let deepest = 0;
    const put = (i: number, deep: number): number => {
        const kids = places.flatMap((p, k) => (p.parent === i ? [k] : [])).map(k => put(k, deep + 1));
        const x = kids.length ? (kids[0] + kids[kids.length - 1]) / 2 : wide++ + 0.5;
        Object.assign(places[i], { x, deep });
        deepest = Math.max(deepest, deep);
        return x;
    };
    put(0, 0);
    places.forEach(p => (p.x /= wide));
    return { places, wide, deep: deepest };
}

/* ── the levels ── */

export interface Level {
    start: string;
    /** The tree it has to be, or how many there have to be. */
    want?: readonly number[];
    many: number;
    /** How many times fork() may be written. */
    forks?: number;
    /** Words that mayn't be in it. */
    without?: readonly string[];
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        start: 'fork();\n',
        many: 8,
        forks: 3,
        learnt: '子进程从 `fork()` 之后继续执行，余下的 `fork()` 因此由全部进程共同执行，进程数逐行翻倍。',
        hints: ['子进程复制了父进程的程序和数据，它从 `fork()` 之后继续执行。', '一行 `fork();` 由几个进程执行，便产生几个新的进程。'],
    },
    {
        start: 'for (int i = 0; i < 4; i++) {\n  fork();\n}',
        want: [-1, 0, 0, 0, 0],
        many: 5,
        learnt: '`fork()` 使父进程得到子进程的标识符，使子进程得到 0。同一段程序依据这个数区分父子。',
        hints: ['子进程也复制了变量 `i`，因此它同样执行余下的各轮。', '父进程和子进程执行同一段程序，只有 `fork()` 的结果不同。', '`break` 使进程不再重复，`exit(0)` 使进程终止。'],
    },
    {
        start: 'for (int i = 0; i < 4; i++) {\n  fork();\n}',
        want: [-1, 0, 1, 2, 3],
        many: 5,
        learnt: '每个进程创建一个子进程之后便停止创建，新的进程接替它继续创建，进程因此依次相连。',
        hints: ['在这一种形状中，每一轮只由一个进程执行。', '上一关由父进程继续创建，这一关由最新的子进程继续创建。'],
    },
    {
        start: 'fork();\nfork();\nfork();',
        many: 5,
        forks: 3,
        without: ['if', 'for', 'while', 'do'],
        learnt: '`&&` 和 `||` 依据左侧的值决定是否执行右侧。父子进程得到的值不同，执行的 `fork()` 也就不同。',
        hints: ['三个 `fork()` 可以由 `&&` 和 `||` 连接在同一行。', '左侧为 0 时，`&&` 不执行右侧；左侧不为 0 时，`||` 不执行右侧。', '`fork() && fork()` 使进程数变为 3，其中两个进程得到的值为 0。'],
    },
];

const bare = (code: string) => plain(code).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
export const written = (code: string, word: string) => (bare(code).match(new RegExp(`\\b${word}\\b`, 'g')) ?? []).length;

const name = (i: number) => `P${i + 1}`;
/** What came of it, and whether it's what was asked for. */
export function judge(level: Level, code: string, g: Grown): { won: boolean; says: string } {
    const no = (says: string) => ({ won: false, says });
    if (g.fault) return no(g.fault.says);
    const n = g.parents.length;
    if (g.refused) return no(`进程数达到系统的上限 ${MOST}，系统不再创建进程。${level.want && n > level.many ? `P2 也执行了第 ${g.by[g.parents.indexOf(1)]} 行的 \`fork()\`。` : ''}`);
    if (g.endless) return no('程序的循环没有出口，进程始终没有终止。');
    if (level.want) {
        const chain = level.want[2] === 1;
        const extra = chain ? g.parents.findIndex((_, i) => kidsOf(g.parents, i).length > 1) : g.parents.findIndex((p, i) => i > 0 && p > 0);
        if (extra >= 0 && chain) return no(`${name(extra)} 执行了 ${kidsOf(g.parents, extra).length} 次 \`fork()\`，因此它有 ${kidsOf(g.parents, extra).length} 个子进程。`);
        if (extra >= 0) return no(`${name(g.parents[extra])} 也执行了第 ${g.by[extra]} 行的 \`fork()\`，因此它有了自己的子进程 ${name(extra)}。`);
        if (n !== level.many) return no(chain ? `依次相连的进程有 ${n} 个，而不是 ${level.many} 个。` : `P1 有 ${n - 1} 个子进程，而不是 ${level.many - 1} 个。`);
    } else if (n !== level.many) return no(`系统中共有 ${n} 个进程，而不是 ${level.many} 个。`);
    const times = written(code, 'fork');
    if (level.forks && times > level.forks) return no(`进程数正确，但是程序写出了 ${times} 个 \`fork()\`。`);
    const used = level.without?.find(w => written(code, w));
    if (used) return no(`进程数正确，但是程序使用了 \`${used}\`。`);
    return { won: true, says: level.learnt };
}
