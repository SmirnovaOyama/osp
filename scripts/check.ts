/* Checks the questions. Run by npm run check, and before every build:
   - every one of the 162 is whole, and its answer is the key's;
   - every answer that can be worked out is worked out here, from the numbers
     in the question, and must be the option marked right, and no other;
   - the figures in the explanations add up. */

import { CHAPTERS, QUESTIONS, question } from '../src/data/index.ts';
import type { Block, Question } from '../src/data/types.ts';
import { readTex, said, texFault } from '../src/lib/tex.ts';

const KEY = (
    'DAACBDBDCD ABCCDCDBCD ACBDADACDA CDCBCBBDCA DCABDDBCAB BBDBBCBDAC BDBCDCCBBC BDCBCABDCC ' +
    'CACBBDBACB CCDABDABBC ADBAAACCDC ADDABBBAAA DCBDADADCB ABCCABAAAD BDBBCDBBAB ABAAABBBCA CC'
).replaceAll(' ', '');

const problems: string[] = [];
const must = (ok: boolean, says: string) => void (ok || problems.push(says));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/* ── each question is whole ── */

must(KEY.length === 162 && QUESTIONS.length === 162, `应有 162 题，现有 ${QUESTIONS.length}`);
QUESTIONS.forEach((q, i) => {
    must(q.n === i + 1, `第 ${i + 1} 题的题号是 ${q.n}`);
    must(q.answer === KEY[i], `第 ${q.n} 题答案 ${q.answer}，应为 ${KEY[i]}`);
    must(q.options.length === 4 && q.options.every(Boolean), `第 ${q.n} 题选项不全`);
    must(new Set(q.options).size === 4, `第 ${q.n} 题有重复的选项`);
    must(q.stem.length > 0 && q.why.length > 0 && !!q.tip && !!q.topic, `第 ${q.n} 题缺内容`);
    must(!!q.parts || !!q.each || q.why.length >= 2, `第 ${q.n} 题解析太短`);
    if (q.parts) partsAgree(q);
    for (const b of [...q.stem, ...q.why]) figure(q.n, b);
    formulas(q);
});
must(CHAPTERS.length === 9, '应有 9 章');

/** Every formula can be set, and none is left as plain letters. */
function formulas(q: Question) {
    const walk = (x: unknown): void => {
        if (typeof x === 'string') {
            const words = x.replace(/`[^`]+`/g, '');
            for (const [, f] of words.matchAll(/\$\$?([^$]+)\$\$?/g)) must(!texFault(f), `第 ${q.n} 题的公式：${texFault(f)}`);
            must(!/[\^_]\{|\$/.test(words.replace(/\$\$?[^$]+\$\$?/g, '')), `第 ${q.n} 题：公式没写进 $…$：${x.slice(0, 40)}`);
        } else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) if (k !== 'code' && k !== 'codes') walk(v);
    };
    walk([q.stem, q.options, q.why, q.parts, q.each, q.tip]);
}

/** With I, II, III marked right or wrong, the option holding just the right ones is the answer. */
function partsAgree(q: Question) {
    const marks = q.parts!.map(p => p[0]);
    if (!marks.every(m => /^[IV]+$/.test(m))) return;
    const inIt = (t: string) => (t.match(/[IV]+/g) ?? []).join();
    if (!q.options.every(o => /^[仅IV、，,和\s]+$/.test(o))) return;
    // A question asking for the wrong ones takes those not true.
    const holding = (yes: boolean) => q.parts!.filter(p => p[1] === yes).map(p => p[0]).join();
    const right = q.options['ABCD'.indexOf(q.answer)];
    must(inIt(right) === holding(true) || (/错误|不正确|不属于|不会|不能|不可能/.test(q.stem.join('')) && inIt(right) === holding(false)), `第 ${q.n} 题：逐项判断和答案「${right}」对不上（${holding(true)}）`);
}

function figure(n: number, b: Block) {
    if (typeof b === 'string') return;
    if ('table' in b) for (const r of b.table.rows) must(r.length === b.table.head.length, `第 ${n} 题表格有一行列数不对`);
    if ('frames' in b) {
        const { refs, frames, fault } = b.frames;
        must(frames.length === refs.length && fault.length === refs.length, `第 ${n} 题页框图长度不对`);
        frames.forEach((f, i) => must(f.includes(refs[i]), `第 ${n} 题页框图第 ${i + 1} 步没有所访问的页`));
    }
    if ('gantt' in b)
        for (const l of b.gantt.lanes) {
            let t = 0;
            for (const [from, to] of [...l.bars].sort((x, y) => x[0] - y[0])) {
                must(from >= t && to > from && to <= b.gantt.end, `第 ${n} 题甘特图 ${l.name} 有重叠或越界`);
                t = to;
            }
        }
}

/* ── worked out ── */

let worked = 0;
/** What was worked out must be what the right option says, and no other one. */
function gives(n: number, result: string | number | number[]) {
    worked++;
    const q = question(n)!;
    const bare = (s: string) => s.replace(/\$([^$]+)\$/g, (_, f: string) => said(readTex(f))).replace(/[\s{}]|µs|ms/g, '').replace(/，|、/g, ',');
    const want = bare(String(result));
    const fits = q.options.map((o, i) => (bare(o) === want ? 'ABCD'[i] : '')).join('');
    must(fits === q.answer, `第 ${n} 题算出 ${want}，对应选项 ${fits || '无'}，答案是 ${q.answer}（${q.options.join(' / ')}）`);
}

/** Every order the processes can safely finish in. */
function safeOrders(free: number[], held: number[][], need: number[][]): string[] {
    const out: string[] = [];
    const walk = (free: number[], order: number[]) => {
        if (order.length === held.length) return void out.push(order.join());
        held.forEach((h, i) => {
            if (order.includes(i) || need[i].some((x, r) => x > free[r])) return;
            walk(free.map((x, r) => x + h[r]), [...order, i]);
        });
    };
    walk(free, []);
    return out;
}
const minus = (a: number[][], b: number[][]) => a.map((r, i) => r.map((x, k) => x - b[i][k]));
const names = (order: string, from: number) => order.split(',').map(i => `P${Number(i) + from}`).join('，');
/** Of the orders the options offer, the one that's safe. */
const offered = (n: number, orders: string[], from: number) => {
    const all = orders.map(o => names(o, from).replace(/，/g, ''));
    return question(n)!.options.filter(o => all.includes((o.match(/P\d/g) ?? []).join(''))).join('|');
};

/** The fewest of one resource that n processes needing these can't deadlock with. */
const enough = (needs: number[]) => needs.reduce((a, b) => a + b - 1, 0) + 1;
/** Deadlock by trying: some way to hand out `units` leaves nobody able to finish. */
function canLock(units: number, needs: number[]) {
    const walk = (i: number, left: number): boolean =>
        i === needs.length ? left === 0 : Array.from({ length: Math.min(needs[i] - 1, left) + 1 }, (_, k) => k).some(k => walk(i + 1, left - k));
    return walk(0, units);
}

for (let k = 1; ; k++)
    if (canLock(8, Array(k).fill(3))) {
        gives(42, k);
        break;
    }
const q45 = safeOrders([0, 2, 1], [[2, 0, 0], [1, 2, 0], [0, 1, 1], [0, 0, 1]], [[0, 0, 1], [1, 3, 2], [1, 3, 1], [2, 0, 0]]);
gives(45, q45.length ? offered(45, q45, 1) : '不存在');
const held46 = [[3, 2, 3], [4, 0, 3], [4, 0, 5], [2, 0, 4], [3, 1, 4]];
gives(46, offered(46, safeOrders([18, 6, 22].map((t, r) => t - held46.reduce((s, h) => s + h[r], 0)), held46, minus([[5, 5, 10], [5, 3, 6], [4, 0, 11], [4, 2, 5], [4, 2, 4]], held46)), 0));

/** Jobs taking turns at the CPU and their own I/O: the least time over every
 *  order the CPU can be given in, with no time wasted by choice of turn. */
function twoJobs(a: number[], b: number[], late: number) {
    let best = Infinity;
    // Each job is CPU, I/O, CPU; I/O is a device each. Try every order of the CPU's four turns.
    const walk = (cpu: number, next: number[], ready: number[]) => {
        if (next[0] > 2 && next[1] > 2) return void (best = Math.min(best, cpu));
        [a, b].forEach((job, j) => {
            if (next[j] > 2) return;
            const start = Math.max(cpu, ready[j]);
            const end = start + job[next[j]];
            const io = job[next[j] + 1] ?? 0;
            walk(end, next.map((x, i) => (i === j ? x + 2 : x)), ready.map((x, i) => (i === j ? end + io : x)));
        });
    };
    walk(0, [0, 0], [0, late]);
    return best;
}
gives(47, twoJobs([60, 80, 20], [120, 40, 40], 5));
must(!canLock(enough([3, 4, 5]), [3, 4, 5]) && canLock(enough([3, 4, 5]) - 1, [3, 4, 5]), '第 50 题的死锁枚举对不上');
gives(50, enough([3, 4, 5]));
{
    const jobs = [['J1', 0, 3], ['J2', 1, 3], ['J3', 1, 2], ['J4', 3, 1]] as [string, number, number][];
    const here = jobs.filter(j => j[1] <= 2);
    const first = [...here].sort((a, b) => a[1] - b[1])[0][0];
    const shortest = [...here].sort((a, b) => a[2] - b[2])[0][0];
    gives(53, `${first}、${shortest}`);
}
{
    // Three jobs through three machines in turn.
    const free = [0, 0, 0];
    for (let j = 0; j < 3; j++) {
        let t = 0;
        [2, 3, 4].forEach((d, m) => (t = free[m] = Math.max(free[m], t) + d));
    }
    gives(55, free[2]);
}
{
    let t = 0;
    let sum = 0;
    for (const [wait, cpu] of [[30, 12, 10], [15, 24, 30], [18, 36, 20]].sort((a, b) => b[2] - a[2])) {
        t += 1 + cpu;
        sum += wait + t;
    }
    gives(58, sum / 3);
}
{
    const held = [[2], [1], [0]];
    const orders = safeOrders([4 - 3], held, minus([[4], [3], [1]], held));
    gives(59, orders.length ? '安全' : '不存在安全序列，系统处于不安全状态');
}
{
    // Q1 in turns of 10, then the shortest in Q2.
    const left = [30, 20];
    const end = [0, 0];
    let t = 0;
    for (const i of [0, 1]) (left[i] -= 10), (t += 10);
    for (const i of [0, 1].sort((a, b) => left[a] - left[b])) end[i] = t += left[i];
    gives(60, (end[0] - 30 + end[1] - 20) / 2);
}
{
    const held = [[2, 3], [2, 1], [1, 2]];
    const orders = safeOrders([6 - 5, 6 - 6], held, minus([[4, 4], [3, 1], [3, 4]], held));
    const found = offered(63, orders, 1);
    must(found === question(63)!.options[1], `第 63 题安全序列：${orders.join(' ')}`);
    worked++;
}
for (const n of [2, 3, 6]) must(enough(Array(n).fill(2)) === n + 1 && canLock(n, Array(n).fill(2)) && !canLock(n + 1, Array(n).fill(2)), '第 66 题枚举对不上');
worked++;

/** Preemptive by priority: how often the CPU is given out, and when each ends. */
function priority(jobs: { at: number; rank: number; cpu: number }[]) {
    const left = jobs.map(j => j.cpu);
    const end = jobs.map(() => 0);
    let on = -1;
    let given = 0;
    for (let t = 0; left.some(x => x > 0); t++) {
        const ready = jobs.map((_, i) => i).filter(i => jobs[i].at <= t && left[i] > 0);
        const best = ready.sort((a, b) => jobs[b].rank - jobs[a].rank)[0];
        if (best === undefined) continue;
        if (best !== on) given++;
        on = best;
        if (--left[best] === 0) (end[best] = t + 1), (on = -1);
    }
    return { given, turn: end.reduce((s, e, i) => s + e - jobs[i].at, 0) / jobs.length };
}
gives(67, priority([[0, 15, 100], [10, 20, 60], [10, 10, 20], [15, 6, 10]].map(([at, p, cpu]) => ({ at, rank: -p, cpu }))).given);
gives(68, safeOrders([1, 3, 2], [[2, 0, 1], [0, 2, 0], [1, 0, 1]], [[0, 2, 1], [1, 2, 3], [0, 1, 3]]).length);
gives(69, priority([[0, 1, 60], [20, 10, 42], [30, 100, 13]].map(([at, rank, cpu]) => ({ at, rank, cpu }))).turn);
gives(70, 10 * 5 * (25 / 5));

/** Every value two threads' load, change, store can leave. */
function races(start: number, change: [number, number]) {
    const ends: number[] = [];
    const walk = (x: number, regs: number[], pc: number[]) => {
        if (pc[0] === 3 && pc[1] === 3) return void ends.push(x);
        for (const i of [0, 1]) {
            if (pc[i] === 3) continue;
            const r = [...regs];
            let v = x;
            if (pc[i] === 0) r[i] = x;
            else if (pc[i] === 1) r[i] += change[i];
            else v = r[i];
            walk(v, r, pc.map((p, k) => (k === i ? p + 1 : p)));
        }
    };
    walk(start, [0, 0], [0, 0]);
    return ends;
}
must(same([...new Set(races(1, [1, -1]))].sort(), [0, 1, 2]), '第 73 题枚举对不上');
worked++;
gives(77, races(0, [1, 1]).filter(x => x === 2).length);

{
    let holes: [number, number][] = [[0, 55]];
    const took: Record<string, [number, number]> = {};
    const take = (id: string, size: number) => {
        const hole = holes.filter(h => h[1] >= size).sort((a, b) => a[1] - b[1])[0];
        took[id] = [hole[0], size];
        holes = holes.flatMap(h => (h !== hole ? [h] : h[1] > size ? [[h[0] + size, h[1] - size] as [number, number]] : []));
    };
    take('a', 15);
    take('b', 30);
    holes.push(took.a);
    take('c', 8);
    take('d', 6);
    gives(84, `${Math.max(...holes.map(h => h[1]))}MB`);
}
{
    const holes = [[20, 40], [500, 80], [1000, 100], [200, 200], [60, 140]].sort((a, b) => a[0] - b[0]);
    const joined: number[][] = [];
    for (const [at, size] of holes) {
        const last = joined[joined.length - 1];
        if (last && last[0] + last[1] === at) last[1] += size;
        else joined.push([at, size]);
    }
    const first = joined.sort((a, b) => a[1] - b[1])[0];
    gives(85, `${joined.length}、${first[0]}KB、${first[1]}KB`);
}
const hex = (n: number, to: number) => n.toString(16).toUpperCase().padStart(to, '0') + 'H';
gives(88, `${hex(0x20501225 >>> 22, 3)}、${hex((0x20501225 >>> 12) & 0x3ff, 3)}`);
gives(91, `${(16 * 2 ** 30) / 4096 / 8 / 1024}KB`);
gives(95, 2 ** 16 / (2 ** 10 / 2));
{
    const before = [1, 3, 4, 5, 6, 0, 3, 2, 3, 2].slice(-6);
    worked++;
    const right = (question(105)!.options[0].match(/\d/g) ?? []).map(Number).sort();
    must(same(right, [...new Set(before)].sort()), '第 105 题工作集对不上');
}
/** LRU by its definition: out goes the page used longest ago. */
function lru(refs: number[], size: number) {
    let held: number[] = [];
    let swaps = 0;
    for (const r of refs) {
        if (!held.includes(r) && held.length === size) (held = held.slice(1)), swaps++;
        held = [...held.filter(x => x !== r), r];
    }
    return { oldest: held[0], swaps };
}
gives(106, lru([2, 0, 2, 9, 3, 4, 2, 8, 2, 4, 8, 4, 5], 4).oldest);
gives(108, lru([0, 1, 2, 7, 0, 5, 3, 5, 0, 2, 7, 6], 4).swaps);
{
    // (used, changed) as (0,0), (0,1), then with used cleared: the first best goes.
    const frames = [{ f: 0x60, used: 1, dirty: 0 }, { f: 0x80, used: 1, dirty: 1 }];
    const out = frames.sort((a, b) => a.used * 2 + a.dirty - (b.used * 2 + b.dirty))[0];
    gives(110, hex((out.f << 12) | 0xa01, 5));
}
{
    const [T, M, C] = [100, 50, 50];
    let [readEnd, moveEnd, workEnd] = [0, 0, 0];
    // One buffer: a read waits for the buffer to be emptied, a move for the work area.
    for (let i = 0; i < 10; i++) {
        readEnd = moveEnd + T;
        moveEnd = Math.max(readEnd, workEnd) + M;
        workEnd = moveEnd + C;
    }
    const single = workEnd;
    // Two buffers: reads go on, waiting only for the buffer two before.
    const moves: number[] = [];
    [readEnd, workEnd] = [0, 0];
    for (let i = 0; i < 10; i++) {
        readEnd = Math.max(readEnd, moves[i - 2] ?? 0) + T;
        moves[i] = Math.max(readEnd, workEnd) + M;
        workEnd = moves[i] + C;
    }
    gives(117, `${single}、${workEnd}`);
}
const per = 256 / 4;
gives(133, `${((4 + 2 * per + per * per) * 256) / 1024}KB`);
gives(135, (10 * 2 ** 30) / 4096 / 8 / 4096);
gives(140, `${Math.ceil(1026 / 1024) * 1024}B`);
gives(142, 4 * 5);
{
    const reads = (at: number) => {
        const block = Math.floor(at / 1024);
        return block < 10 ? 1 : block < 10 + 256 ? 2 : 3;
    };
    gives(144, `${reads(1234)},${reads(307400)}`);
}
{
    const byte = Math.floor(409612 / 8);
    gives(145, `${32 + Math.floor(byte / 1024)}、${byte % 1024}`);
}
gives(150, `2^${4 * 8}`);
must(question(150)!.options[1] === '$2^{32}$', '第 150 题选项写法变了');
gives(158, `${Math.round((6 + 60_000 / 10_000 / 2 + 4 / 20_000 * 1000 + 0.2) * 100) / 100}`);

const moved = (path: number[]) => path.slice(1).reduce((s, t, i) => s + Math.abs(t - path[i]), 0);
/** Up to the edge, then back down to the lowest asked for. */
const up = (from: number, asked: number[]) => asked.filter(t => t >= from).sort((a, b) => a - b);
const down = (from: number, asked: number[]) => asked.filter(t => t < from).sort((a, b) => b - a);
const q159 = [58, ...up(58, [130, 42, 180, 15, 199]), ...down(58, [130, 42, 180, 15, 199])];
gives(159, moved(q159));
const sstf = (from: number, asked: number[]) => {
    const path = [from];
    const left = [...asked];
    while (left.length) {
        const at = path[path.length - 1];
        const next = left.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a));
        left.splice(left.indexOf(next), 1);
        path.push(next);
    }
    return path;
};
const q161 = sstf(184, [184, 187, 176, 182, 199]);
gives(161, moved(q161));
const asked162 = [300, 120, 110, 10, 160, 210, 399];
const q162 = [200, ...down(200, asked162), 0, ...asked162.filter(t => t > 200).sort((a, b) => b - a)];
gives(162, moved(q162));

/* The disk figures are the paths just worked out. */
for (const [n, path] of [[159, q159], [161, q161], [162, q162]] as [number, number[]][])
    for (const b of question(n)!.why)
        if (typeof b !== 'string' && 'disk' in b) {
            const dedupe = (p: number[]) => p.filter((t, i) => t !== p[i - 1]);
            must(same(dedupe(b.disk.path), dedupe(path)), `第 ${n} 题的磁头图是 ${b.disk.path}，算出 ${path}`);
        }

if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
}
console.log(`162 题完整，答案与答案表一致；${worked} 道计算题由程序重新算过，全部吻合。`);
