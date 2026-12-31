import type { Must } from '../../../scripts/learn.ts';
import type { GanttBlock, TableBlock } from '../../data/types.ts';
import { flat } from '../../../scripts/flat.ts';
import { exercises as written } from './exercises.ts';
import type { Block, Choice, Exercise } from '../types.ts';

const exercises = flat(written);

/** 用算法重算每道计算题，和题里写的答案比；图、表、代码里的数也一起核对。 */
export default function check(must: Must) {
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    const of = (topic: string): Exercise => {
        const found = exercises.filter(x => x.topic === topic);
        must(found.length === 1, `考点「${topic}」应当正好有一道题，现有 ${found.length} 道`);
        return found[0];
    };
    /** 题里的填数，按出现的先后排成一串。 */
    const counts = (x: Exercise) => x.ask.flatMap(a => ('count' in a ? a.count.fields.map(f => f.answer) : []));
    const agree = (x: Exercise, want: number[], near = 1e-9) => {
        const got = counts(x);
        must(got.length === want.length && got.every((n, i) => Math.abs(n - want[i]) <= near), `「${x.topic}」题里写的是 ${got.join('、')}，算出来是 ${want.map(n => +n.toFixed(4)).join('、')}`);
    };
    const picks = (x: Exercise): Choice[] => x.ask.flatMap(a => ('pick' in a ? [a.pick] : []));
    const chosen = (q: Choice) => [q.answer].flat().map(i => q.options[i]);
    const gantts = (blocks: Block[]): GanttBlock[] => blocks.flatMap(b => (typeof b === 'object' && 'gantt' in b ? [b.gantt] : []));
    const tables = (blocks: Block[]): TableBlock[] => blocks.flatMap(b => (typeof b === 'object' && 'table' in b ? [b.table] : []));
    const codes = (blocks: Block[]): string[] => blocks.flatMap(b => (typeof b === 'object' && 'code' in b ? [b.code] : []));
    const clozes = (x: Exercise) => x.ask.flatMap(a => ('cloze' in a ? [a.cloze.code] : []));
    const bars = (g: GanttBlock) => g.lanes.map(l => [...l.bars].sort((a, b) => a[0] - b[0]));

    /* ── 前趋图：谁用了谁算出来的量 ── */
    {
        const x = of('前趋图');
        const lines = [...codes(x.stem)[0].matchAll(/(S\d): (\w) = (.*);/g)].map(m => ({ name: m[1], makes: m[2], uses: [...m[3].matchAll(/[a-z]/g)].map(u => u[0]) }));
        const edges = lines.flatMap((b, j) => lines.slice(0, j).flatMap(a => (b.uses.includes(a.makes) ? [`${a.name}→${b.name}`] : [])));
        must(lines.length === 4 && same(chosen(picks(x)[0]).sort(), edges.sort()), `前趋图的边应为 ${edges}`);
    }

    /* ── 关键路径：穷举所有排法 ── */
    {
        const x = of('关键路径');
        const tasks = tables(x.stem)[0].rows.map(r => ({ name: String(r[0]), time: parseInt(String(r[2])), after: String(r[3]) === '无' ? [] : String(r[3]).split('、') }));
        const by = (name: string) => tasks.find(t => t.name === name)!;
        const longest = (name: string): number => by(name).time + Math.max(0, ...by(name).after.map(longest));
        const critical = Math.max(...tasks.map(t => longest(t.name)));
        const best = (cpus: number) => {
            let top = Infinity;
            const walk = (free: number[], end: Record<string, number>) => {
                const now = Math.max(0, ...Object.values(end));
                if (now >= top) return;
                if (Object.keys(end).length === tasks.length) return void (top = now);
                for (const t of tasks) {
                    if (t.name in end || t.after.some(a => !(a in end))) continue;
                    free.forEach((f, c) => {
                        if (free.indexOf(f) !== c) return;
                        const start = Math.max(f, 0, ...t.after.map(a => end[a]));
                        walk(free.map((was, i) => (i === c ? start + t.time : was)), { ...end, [t.name]: start + t.time });
                    });
                }
            };
            walk(Array<number>(cpus).fill(0), {});
            return top;
        };
        const least = [1, 2, 3, 4].find(n => best(n) === critical)!;
        agree(x, [tasks.reduce((s, t) => s + t.time, 0), best(2), critical, least]);
        must(best(1) === 30 && best(4) === critical, '1 个或 4 个 CPU 的穷举对不上');
        const path = (list: string) => list.split('→');
        const long = picks(x)[0].options.map(o => path(o).reduce((s, n) => s + by(n).time, 0));
        must(picks(x)[0].options.every(o => path(o).every((n, i, all) => !i || by(n).after.includes(all[i - 1]))) && long[picks(x)[0].answer as number] === critical && long.filter(n => n === critical).length === 1, `四条路的长是 ${long}`);
        for (const [i, cpus] of [3, 2].entries()) {
            const g = gantts(x.why)[i];
            const all = g.lanes.flatMap(l => l.bars);
            const end = (name: string) => all.find(b => b[2] === name)![1];
            must(g.lanes.length === cpus && g.end === best(cpus) && all.length === tasks.length, `${cpus} 个 CPU 的图应在 ${best(cpus)} s 结束`);
            must(tasks.every(t => all.some(([a, b, who]) => who === t.name && b - a === t.time && t.after.every(n => end(n) <= a))), `${cpus} 个 CPU 的图里有任务的用时或先后不对`);
        }
    }

    /* ── 三台设备的流水 ── */
    {
        const x = of('顺序与并发执行');
        const jobs = tables(x.stem)[0].rows.map(r => r.slice(1).map(Number));
        const free = [0, 0, 0];
        const lanes: [number, number, string][][] = [[], [], []];
        jobs.forEach((steps, j) => {
            let ready = 0;
            steps.forEach((t, d) => {
                const start = Math.max(ready, free[d]);
                lanes[d].push([start, start + t, String(j + 1)]);
                free[d] = ready = start + t;
            });
        });
        const one = jobs.flat().reduce((a, b) => a + b);
        const busy = jobs.reduce((s, j) => s + j[1], 0);
        agree(x, [one, free[2], (busy / one) * 100, (busy / free[2]) * 100], 0.05);
        must(same(bars(gantts(x.why)[0]), lanes) && gantts(x.why)[0].end === free[2], `流水图应为 ${JSON.stringify(lanes)}`);
        // 两步之间没有路，就能并发。
        const name = (d: number, j: number) => `${'ICP'[d]}_{${j + 1}}`;
        const next = (d: number, j: number): [number, number][] => ([[d + 1, j], [d, j + 1]] as [number, number][]).filter(([a, b]) => a < 3 && b < 3);
        const reach = (d: number, j: number): string[] => next(d, j).flatMap(([a, b]) => [name(a, b), ...reach(a, b)]);
        const apart = [0, 1, 2].flatMap(d => [0, 1, 2].map(j => [d, j])).filter(([d, j]) => !(d === 1 && j === 1) && !reach(d, j).includes(name(1, 1)) && !reach(1, 1).includes(name(d, j)));
        must(same(chosen(picks(x)[0]).sort(), apart.map(([d, j]) => name(d, j)).sort()), `能和 C2 并发的应为 ${apart.map(([d, j]) => name(d, j))}`);
    }

    /* ── N 的各种交错 ── */
    {
        const x = of('不可再现性');
        const orders: string[] = [];
        const walk = (a: number, b: number, so: string) => {
            if (a === 2 && b === 2) return void orders.push(so);
            if (a < 2) walk(a + 1, b, so + '加');
            if (b < 2) walk(a, b + 1, so + '印清'[b]);
        };
        walk(0, 0, '');
        const rows = orders.map(so => {
            let n = 5;
            let printed = 0;
            let since = 0;
            let lost = 0;
            for (const c of so) {
                if (c === '加') (n++, since++);
                else if (c === '印') (printed = n), (since = 0);
                else (lost = since), (n = 0);
            }
            return [so, printed, n, `${lost} 次`];
        });
        agree(x, [rows.length, new Set(rows.map(r => r[1])).size, rows.filter(r => r[3] !== '0 次').length]);
        const t = tables(x.why)[0];
        must(same([...t.rows].sort(), [...rows].sort()), `六种次序应为 ${JSON.stringify(rows)}`);
        must(same(t.mark, t.rows.flatMap((r, i) => (r[3] === '0 次' ? [] : [i]))), '标出的行应当是白加了的那几种');
        must(new Set(rows.map(r => `${r[1]},${r[2]}`)).size === 6, '六种次序的结果应当各不相同');
        must(rows.every(r => r[3] !== '0 次' || Number(r[1]) - 5 + Number(r[2]) === 2), '没有白加时，打印的份数与剩余的份数之和应当正好增加 2');
    }

    /* ── 每种状态最多几个 ── */
    {
        const x = of('各状态的进程数');
        const all = (n: number, cpus: number) => {
            const out: [run: number, ready: number, blocked: number][] = [];
            for (let blocked = 0; blocked <= n; blocked++)
                for (let run = 0; run <= Math.min(cpus, n - blocked); run++) if (run === cpus || run === n - blocked) out.push([run, n - blocked - run, blocked]);
            return out;
        };
        const most = [0, 1, 2].map(k => Math.max(...all(12, 1).map(s => s[k])));
        const five = all(12, 4).filter(s => s[2] === 5);
        const ten = all(12, 4).filter(s => s[2] === 10);
        must(five.length === 1 && ten.length === 1, '给定阻塞的个数后，另外两种状态应当只有一种可能');
        agree(x, [...most, five[0][0], five[0][1], 4 - ten[0][0]]);
        const rows = tables(x.why)[0].rows.map(r => r.slice(1).map(Number));
        must(rows.every((r, i) => all(12, i < 2 ? 1 : 4).some(s => same(s, r))), '表里有一行不可能出现');
    }

    /* ── 带挂起的状态机 ── */
    {
        const x = of('带挂起的状态变迁');
        const GO: Record<string, Record<string, string>> = {
            激活: { 静止就绪: '活动就绪', 静止阻塞: '活动阻塞' },
            选中: { 活动就绪: '执行' },
            请求: { 执行: '活动阻塞' },
            挂起: { 执行: '静止就绪', 活动就绪: '静止就绪', 活动阻塞: '静止阻塞' },
            读完: { 活动阻塞: '活动就绪', 静止阻塞: '静止就绪' },
            退出: { 执行: '终止' },
        };
        const lines = clozes(x)[0].split('\n');
        const rows = tables(x.why)[1].rows;
        must(lines.length === 10 && rows.length === 10, '应当有 10 件事');
        let now = '创建';
        lines.forEach((line, i) => {
            const [thing, gap] = line.split(' → ');
            const said = gap.slice(2, -2);
            const trail = [now];
            if (i === 0) trail.push((now = '静止就绪'));
            else
                for (const what of thing.match(/激活|选中|请求|挂起|读完|退出/g) ?? []) {
                    must(!!GO[what][now], `第 ${i + 1} 件事：${now} 的进程不能${what}`);
                    trail.push((now = GO[what][now]));
                }
            must(now === said, `第 ${i + 1} 件事之后应为${now}，题里是${said}`);
            must(rows[i][1] === trail.join('→'), `第 ${i + 1} 件事的变化应为 ${trail.join('→')}，表里是 ${rows[i][1]}`);
        });
    }

    /* ── 时间片轮转加一块磁盘 ── */
    {
        const x = of('从运行图看状态');
        // 每个进程依次要用的时间：CPU、磁盘、CPU……
        const want: Record<string, number[]> = { A: [4, 5, 2], B: [2, 4, 3], C: [7] };
        const at: Record<string, number> = { A: 0, B: 0, C: 0 };
        const left: Record<string, number> = Object.fromEntries(Object.entries(want).map(([p, w]) => [p, w[0]]));
        const ready = Object.keys(want);
        const cpu: [number, number, string][] = [];
        const disk: [number, number, string][] = [];
        const moves = { 上: 0, 回: 0, 睡: 0, 醒: 0, 终: 0 };
        const readyAt: [time: number, who: string[]][] = [];
        let run: { who: string; from: number } | null = null;
        let io: { who: string; from: number } | null = null;
        const waiting: string[] = [];
        for (let t = 0; t <= 40 && moves.终 < 3; t++) {
            // 先看磁盘有没有读完，再看 CPU 上的该不该下来。
            if (io && t === io.from + want[io.who][at[io.who]]) {
                disk.push([io.from, t, io.who]);
                left[io.who] = want[io.who][++at[io.who]];
                ready.push(io.who);
                moves.醒++;
                io = null;
            }
            if (run) {
                const { who, from } = run as { who: string; from: number };
                if (left[who] === 0 || t === from + 3) {
                    cpu.push([from, t, who]);
                    run = null;
                    if (left[who] > 0) (ready.push(who), moves.回++);
                    else if (at[who] + 1 < want[who].length) (at[who]++, waiting.push(who), moves.睡++);
                    else moves.终++;
                }
            }
            if (!io && waiting.length) io = { who: waiting.shift()!, from: t };
            if (!run && ready.length) (run = { who: ready.shift()!, from: t }), moves.上++;
            readyAt.push([t, [...ready]]);
            if (run) left[run.who]--;
        }
        const g = gantts(x.stem)[0];
        must(same(bars(g), [cpu, disk]), `运行图应为 ${JSON.stringify([cpu, disk])}`);
        agree(x, [moves.上, moves.回, moves.睡, moves.醒]);
        must(moves.上 === moves.回 + moves.睡 + moves.终 && moves.睡 === moves.醒, '上下 CPU 的次数对不上');
        const then = readyAt.find(r => r[0] === 14)![1].sort();
        must(chosen(picks(x)[0])[0] === then.join(' 和 '), `14.5 ms 时就绪的是 ${then}`);
    }

    /* ── PCB 的链接队列 ── */
    {
        const x = of('PCB 的链接队列');
        const next = [0, ...tables(x.stem)[0].rows[0].slice(1).map(Number)];
        const head = { 执行: 4, 就绪: 7, 阻塞: 2, 空闲: 9 };
        const along = (from: number) => {
            const out: number[] = [];
            for (let p = from; p && out.length < 20; p = next[p]) out.push(p);
            return out;
        };
        const links = () => next.slice(1);
        const row = () => [String(head.执行), along(head.就绪).join('→'), along(head.阻塞).join('→'), along(head.空闲).join('→')];
        const seen = [row()];
        const words = [links()];
        const sizes = [along(head.就绪).length, along(head.阻塞).length, along(head.空闲).length];
        must(new Set([head.执行, ...along(head.就绪), ...along(head.阻塞), ...along(head.空闲)]).size === 9, '9 个 PCB 应当各在一处');
        // 执行的去阻塞队列末尾，就绪队首上来执行。
        next[along(head.阻塞).at(-1)!] = head.执行;
        next[head.执行] = 0;
        head.执行 = head.就绪;
        head.就绪 = next[head.执行];
        next[head.执行] = 0;
        const second = [head.执行, head.就绪, next[8]];
        seen.push(row());
        words.push(links());
        // 空闲队首拿来建新进程，排到就绪末尾。
        const made = head.空闲;
        head.空闲 = next[made];
        next[along(head.就绪).at(-1)!] = made;
        next[made] = 0;
        seen.push(row());
        words.push(links());
        agree(x, [...sizes, ...second, head.空闲, next[5], next[9]]);
        const [first, link] = tables(x.why);
        must(same(first.rows.map(r => r.slice(1)), [0, 1, 2, 3].map(q => seen.map(s => s[q]))), `队列应为 ${JSON.stringify(seen)}`);
        must(same(link.rows.map(r => r.slice(1)), words), `链接字应为 ${JSON.stringify(words)}`);
    }

    /* ── fork：每个进程各带一份内存 ── */
    {
        const x = of('fork 与地址空间');
        interface Proc {
            /** 每次 fork 返回的是不是 0。 */
            zero: boolean[];
        }
        const fork = (procs: Proc[], who: (p: Proc) => boolean) => procs.flatMap(p => (who(p) ? [{ zero: [...p.zero, false] }, { zero: [...p.zero, true] }] : [p]));
        let procs: Proc[] = [{ zero: [] }];
        procs = fork(procs, () => true);
        procs = fork(procs, () => true);
        procs = fork(procs, p => p.zero.at(-1)!);
        // 子进程复制一份 x，父进程等它结束再改自己的。
        const parent = { x: 5 };
        const child = { ...parent };
        child.x += 10;
        parent.x -= 1;
        agree(x, [procs.length, procs.length - 1, child.x, parent.x]);
        must([0, 0, 0].reduce(all => fork(all, () => true), [{ zero: [] }] as Proc[]).length === 8, '三个 fork 都执行应当是 8 个进程');
    }

    /* ── 建一百个线程和一百个进程 ── */
    {
        const [make, turn] = [40, 6];
        agree(of('进程与线程的比较'), [(100 * (make + 4 * turn)) / 1000, (100 * (make * 30 + 4 * turn * 5)) / 1000]);
    }

    /* ── 单线程和多线程的服务器：先列式，再一个请求一个请求地模拟 ── */
    {
        const x = of('服务器用多线程');
        const rate = (threads: number, reads: (i: number) => boolean) => {
            const free = Array<number>(threads).fill(0);
            let [cpu, disk, last] = [0, 0, 0];
            for (let i = 0; i < 6000; i++) {
                const k = free.indexOf(Math.min(...free));
                cpu = Math.max(cpu, free[k]) + 15;
                free[k] = cpu;
                if (reads(i)) free[k] = disk = Math.max(disk, cpu) + 30;
                last = Math.max(last, free[k]);
            }
            return 6000000 / last;
        };
        const cases = [1 / 3, 2 / 3].flatMap(share => [1000 / (15 + 30 * share), 1000 / Math.max(15, 30 * share)]);
        agree(x, cases, 0.05);
        const tried = [rate(1, i => i % 3 === 0), rate(8, i => i % 3 === 0), rate(1, i => i % 3 !== 0), rate(8, i => i % 3 !== 0)];
        must(
            tried.every((r, i) => Math.abs(r - cases[i]) < 0.2),
            `模拟出来是 ${tried.map(r => r.toFixed(1))}，列式算出来是 ${cases.map(r => r.toFixed(1))}`,
        );
    }

    /* ── 时间片发给进程，还是发给线程 ── */
    {
        const x = of('两种线程的时间片');
        const has = [1, 4, 5];
        const got = has.map(n => Array<number>(n).fill(0));
        for (let s = 0; s < 300; s++) {
            const p = s % 3;
            got[p][Math.floor(s / 3) % has[p]] += 10;
        }
        must(got.every(p => new Set(p).size === 1), '同一进程的线程应当分到一样多');
        const all = has.flatMap((n, p) => Array<number>(n).fill(p));
        const sum = [0, 0, 0];
        for (let s = 0; s < 300; s++) sum[all[s % all.length]] += 10;
        agree(x, [...got.map(p => p[0]), ...sum]);
        const ms = (list: number[]) => list.map(n => `${n} ms`);
        must(same(tables(x.why)[0].rows.map(r => r.slice(1)), [ms(got.map(p => p.reduce((a, b) => a + b))), ms(got.map(p => p[0])), ms(sum), ms(sum.map((n, p) => n / has[p]))]), '时间片的表对不上');
    }

    /* ── 三种模型：给每个想跑的线程找一个 KST 和一个 CPU ── */
    {
        const x = of('三种多线程模型');
        const running = (ults: number, ksts: number, cpus: number, stuck: number) => {
            // 被卡住的线程各占着一个 KST。
            let [k, c, n] = [ksts - stuck, cpus, 0];
            for (let u = stuck; u < ults && k > 0 && c > 0; u++) (k--, c--, n++);
            return n;
        };
        const kinds = [1, 6, 3];
        const [free, stuck] = [0, 1].map(s => kinds.map(k => running(6, k, 4, s)));
        agree(x, [...free, ...stuck]);
        must(same(tables(x.why)[0].rows.map(r => r.slice(1)), [kinds, free, stuck]), '三种模型的表对不上');
    }

    /* ── 填空题的代码，和答案里给出的全文一致 ── */
    for (const topic of ['阻塞与唤醒原语', '父子进程用管道', '用消息做打印服务']) {
        const x = of(topic);
        const bare = (code: string) => code.replace(/\{\{(.*?)\}\}/g, '$1').replace(/\s+/g, ' ');
        must(bare(clozes(x)[0]) === bare(codes(x.why)[0]), `「${topic}」填好以后和答案里的代码不一样`);
    }
}
