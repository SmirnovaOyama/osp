import type { Must } from '../../../scripts/learn.ts';
import type { GanttBlock, TableBlock } from '../../data/types.ts';
import type { Block, Choice, Exercise } from '../types.ts';
import { flat } from '../../../scripts/flat.ts';
import { exercises as written } from './exercises.ts';
import { rush } from './rush.ts';

const exercises = flat(written);

/* Works out every number in the chapter's exercises again: who had what when is
   played through a millisecond at a time, and compared with the figures. */

/* ── one processor and its devices ── */

type Step = [on: string, ms: number];
type Jobs = Record<string, Step[]>;
type Bars = Record<string, [from: number, to: number, who: string][]>;

const CPU = '处理机';

/** Several programs in memory, the first the most urgent; each device has its queue. */
function together(jobs: Jobs, preempt: boolean) {
    const names = Object.keys(jobs);
    const at = Object.fromEntries(names.map(n => [n, 0]));
    const left = Object.fromEntries(names.map(n => [n, jobs[n][0][1]]));
    const done: Record<string, number> = {};
    const queues: Record<string, string[]> = {};
    const bars: Bars = {};
    let on: string | undefined;
    const put = (lane: string, t: number, who: string) => {
        const own = (bars[lane] ??= []);
        const last = own[own.length - 1];
        if (last && last[1] === t && last[2] === who) last[1]++;
        else own.push([t, t + 1, who]);
    };
    for (let t = 0; Object.keys(done).length < names.length && t < 10000; t++) {
        const ready = names.filter(n => done[n] === undefined && jobs[n][at[n]][0] === CPU);
        if (!on || preempt || !ready.includes(on)) on = ready[0];
        const busy: string[] = [];
        if (on) busy.push(on), put(CPU, t, on);
        for (const [device, queue] of Object.entries(queues)) if (queue.length) busy.push(queue[0]), put(device, t, queue[0]);
        for (const n of busy) {
            if (--left[n]) continue;
            const was = jobs[n][at[n]][0];
            if (was !== CPU) queues[was].shift();
            else on = undefined;
            const next = jobs[n][++at[n]];
            if (!next) done[n] = t + 1;
            else {
                left[n] = next[1];
                if (next[0] !== CPU) (queues[next[0]] ??= []).push(n);
            }
        }
    }
    return { bars, done, total: Math.max(...Object.values(done)) };
}

/** One program in memory: the next comes in when it has gone. */
function alone(jobs: Jobs) {
    const bars: Bars = {};
    let t = 0;
    for (const [n, steps] of Object.entries(jobs)) for (const [on, ms] of steps) (bars[on] ??= []).push([t, (t += ms), n]);
    return { bars, total: t };
}

/** The least time two programs can take, the second coming later: every choice at every tick is tried. */
function least(a: number[], b: number[], late: number, tick: number) {
    const parts = [a, b].map(x => x.map(ms => ms / tick));
    let states = new Map([['', [0, parts[0][0], 0, parts[1][0]]]]);
    for (let t = 0; t < 1000; t++) {
        const next = new Map<string, number[]>();
        for (const s of states.values()) {
            if (s[0] === 3 && s[2] === 3) return t * tick;
            for (const who of [-1, 0, 1]) {
                const n = [...s];
                for (const i of [0, 1]) {
                    const step = n[i * 2];
                    if (step === 3 || (i === 1 && t * tick < late) || (step !== 1 && who !== i)) continue;
                    if (--n[i * 2 + 1] === 0) n[i * 2 + 1] = parts[i][++n[i * 2]] ?? 0;
                }
                next.set(n.join(), n);
            }
        }
        states = next;
    }
    return NaN;
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const busyFor = (bars: Bars, lane: string) => sum((bars[lane] ?? []).map(([from, to]) => to - from));
const round = (x: number, places: number) => Number(x.toFixed(places));

export default function check(must: Must) {
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    const of = (topic: string): Exercise => {
        const found = exercises.filter(x => x.topic === topic);
        must(found.length === 1, `考点「${topic}」应当正好有一道题，现有 ${found.length} 道`);
        return found[0];
    };
    /** Every blank of an exercise, in order. */
    const agree = (x: Exercise, want: number[], near = 1e-9) => {
        const got = x.ask.flatMap(a => ('count' in a ? a.count.fields.map(f => f.answer) : []));
        must(got.length === want.length && got.every((n, i) => Math.abs(n - want[i]) <= near), `「${x.topic}」里写的是 ${got.join('、')}，算出来是 ${want.map(n => round(n, 4)).join('、')}`);
    };
    const pick = (x: Exercise, k = 0): Choice => x.ask.flatMap(a => ('pick' in a ? [a.pick] : []))[k];
    const chosen = (q: Choice) => [q.answer].flat().map(i => q.options[i]);
    const gantts = (blocks: Block[]): GanttBlock[] => blocks.flatMap(b => (typeof b === 'object' && 'gantt' in b ? [b.gantt] : []));
    const tables = (blocks: Block[]): TableBlock[] => blocks.flatMap(b => (typeof b === 'object' && 'table' in b ? [b.table] : []));
    /** All that's said in an exercise's answer. */
    const told = (x: Exercise) => JSON.stringify([x.ask, x.why]);
    const says = (x: Exercise, ...words: (string | number)[]) => {
        for (const w of words) must(told(x).includes(String(w)), `「${x.topic}」的讲解里没有算出来的 ${w}`);
    };
    /** A figure against what was played through; `lanes` gives its lanes other names. */
    const drawn = (x: Exercise, g: GanttBlock, r: { bars: Bars; total: number }, lanes: Record<string, string> = {}) => {
        const got = g.lanes.map(l => [l.name, l.bars]);
        const want = g.lanes.map(l => [l.name, r.bars[lanes[l.name] ?? l.name]]);
        must(same(got, want) && g.end === r.total && g.lanes.length === Object.keys(r.bars).length, `「${x.topic}」的图「${g.caption}」和算出来的不一样：${JSON.stringify(r)}`);
    };

    /* ── one device for three programs ── */
    {
        const x = of('单道与多道');
        const jobs: Jobs = Object.fromEntries(tables(x.stem)[0].rows.map(([n, a, io, b]) => [n, [[CPU, +a], ['设备', +io], [CPU, +b]]]));
        const [one, taken, kept] = [alone(jobs), together(jobs, true), together(jobs, false)];
        agree(x, [one.total, taken.total, kept.total]);
        gantts(x.why).forEach((g, i) => drawn(x, g, [one, taken, kept][i]));
        const work = busyFor(one.bars, CPU);
        must(work === 150 && taken.done.A === 80 && kept.done.A === 100, `「${x.topic}」里 A 做完的时刻或计算的总时间不对`);
        says(x, ...[one, taken, kept].map(r => `${round((work / r.total) * 100, 1)}%`));
    }

    /* ── two jobs, the second a little late ── */
    {
        const x = of('两个作业的最少时间');
        const [a, b] = tables(x.stem)[0].rows.map(r => r.slice(1).map(Number));
        const best = least(a, b, 5, 5);
        agree(x, [best]);
        // The figure must be a way of doing it that keeps to the order of steps.
        const [g] = gantts(x.why);
        const lane = (name: string) => g.lanes.find(l => l.name === name)!.bars;
        for (const [n, steps, from] of [['P1', a, 0], ['P2', b, 5]] as const) {
            const cpu = lane(CPU).filter(v => v[2] === n);
            const io = lane('I/O').filter(v => v[2] === n);
            const turns = [cpu[0], io[0], cpu[1]];
            must(cpu.length === 2 && io.length === 1 && turns.every((v, i) => v[1] - v[0] === steps[i] && v[0] >= (i ? turns[i - 1][1] : from)), `「${x.topic}」的图里 ${n} 的步骤不对`);
        }
        must(g.end === best && Math.max(...lane(CPU).map(v => v[1])) === best, `「${x.topic}」的图不是 ${best} ms 做完`);
        const first = a[0] + b[0];
        says(x, first + b[1] + b[2], first + a[1] + a[2]);
        // The first job takes the processor back as soon as it can.
        const back = together({ P1: [[CPU, a[0]], ['一', a[1]], [CPU, a[2]]], P2: [[CPU, b[0]], ['二', b[1]], [CPU, b[2]]] }, true);
        must(back.total === 280 && back.bars['二'][0][0] === 200, `「${x.topic}」里 P1 抢回处理机，应为 ${back.total} ms`);
    }

    /* ── reader, processor, printer ── */
    {
        const x = of('三台设备的协同');
        const steps = [['输入机', 100], [CPU, 20], ['打印机', 40]] as const;
        /** Batch after batch; `apart` starts one only when the last is printed. */
        const line = (batches: number, apart: boolean) => {
            const bars: Bars = {};
            const free: Record<string, number> = {};
            let last = 0;
            for (let n = 1; n <= batches; n++) {
                let t = apart ? last : 0;
                for (const [on, takes] of steps) {
                    const from = Math.max(t, free[on] ?? 0);
                    (bars[on] ??= []).push([from, (t = free[on] = from + takes), String(n)]);
                }
                last = t;
            }
            return { bars, total: last };
        };
        const [asked, better, long] = [line(2, true), line(3, false), line(1000, false)];
        drawn(x, gantts(x.stem)[0], asked);
        drawn(x, gantts(x.why)[0], better);
        agree(x, [(busyFor(asked.bars, CPU) / asked.total) * 100, better.bars[CPU][1][0], better.bars[CPU][2][0], round((busyFor(long.bars, CPU) / long.total) * 100, 1)]);
    }

    /* ── cards, tape, and the host ── */
    {
        const x = of('脱机方式的效率');
        const [read, tape, work] = [3000 / 300, 0.5, 4];
        const [on, off] = [read + work, tape + work];
        let helpers = 1;
        while (read / helpers > off) helpers++;
        agree(x, [on, off, (work / on) * 100, (work / off) * 100, helpers], 0.005);
        says(x, `${round((work / on) * 100, 2)}%`, `${round((work / off) * 100, 2)}%`, `${round(on / off, 1)} 倍`, `${round(read / helpers, 1)} min`);
    }

    /* ── a disk and a printer ── */
    {
        const x = of('两种设备与多道运行');
        const jobs: Jobs = Object.fromEntries(
            tables(x.stem)[0].rows.map(([n, a, io, b]) => {
                const [device, ms] = String(io).split(' ');
                return [n, [[CPU, +a], [device, +ms], [CPU, +b]]];
            }),
        );
        const own: Jobs = { ...jobs, C: jobs.C.map(([on, ms]) => [on === '磁盘' ? '磁盘 2' : on, ms]) };
        const [one, many, two] = [alone(jobs), together(jobs, false), together(own, false)];
        const use = (r: { bars: Bars; total: number }) => (busyFor(r.bars, CPU) / r.total) * 100;
        agree(x, [one.total, many.total, use(one), use(many), two.total]);
        const [g1, g2, g3] = gantts(x.why);
        drawn(x, g1, one);
        drawn(x, g2, many);
        drawn(x, g3, two, { '磁盘 1': '磁盘' });
    }

    /* ── how many programs keep it busy ── */
    {
        const x = of('道数与利用率');
        /** Every way the programs can be, waiting or not: busy unless all of them wait. */
        const use = (n: number) => {
            let busy = 0;
            for (let waiting = 0; waiting < (1 << n) - 1; waiting++) {
                let chance = 1;
                for (let i = 0; i < n; i++) chance *= waiting & (1 << i) ? 0.75 : 0.25;
                busy += chance;
            }
            return busy * 100;
        };
        const fit = (gb: number) => Math.floor((gb - 4) / 3);
        const [a, b, c] = [16, 28, 40].map(gb => use(fit(gb)));
        agree(x, [fit(16), a, b, c], 0.005);
        must(same(tables(x.why)[0].rows, [16, 28, 40].map(gb => [`${gb} GB`, fit(gb), `${(100 - use(fit(gb))).toFixed(2)}%`, `${use(fit(gb)).toFixed(2)}%`])), `「${x.topic}」的表和算出来的不一样`);
        says(x, `${round(b - a, 1)} 个百分点`, `${round(c - b, 1)} 个百分点`);
    }

    /* ── slices, and changing over ── */
    {
        const x = of('时间片与用户数');
        /** A full round, played through: how long, and how much of it one job had. */
        const turn = (users: number, slice: number, change: number) => {
            let t = 0;
            let mine = 0;
            for (let u = 0; u < users; u++) {
                if (u === 0) mine += slice;
                t += slice + change;
            }
            return { t, share: (mine / t) * 100, lost: ((users * change) / t) * 100 };
        };
        let users = 1;
        while (turn(users + 1, 30, 2).t <= 3000) users++;
        agree(x, [users, turn(10, 30, 2).share, turn(10, 3, 2).lost]);
        says(x, turn(users, 30, 2).t, turn(users + 1, 30, 2).t);
        const long = (ms: number) => (ms < 1000 ? `${ms} ms` : `${ms / 1000} s`);
        must(same(tables(x.why)[0].rows, [3, 30, 300, 3000].map(s => [`${s} ms`, long(turn(10, s, 2).t), `${round(turn(10, s, 2).lost, 2)}%`])), `「${x.topic}」的表和算出来的不一样`);
    }

    /* ── motors before pictures ── */
    {
        const x = of('飞行控制计算机');
        /** Motors: 1 ms every 5. A frame: 12 ms every 40, from `phase` on. */
        const fly = (preempt: boolean, phase: number) => {
            const T = 4000;
            let [motor, frame, late, ran, drew] = [0, 0, 0, 0, 0];
            let on = '';
            for (let t = 0; t < T; t++) {
                // What's still there when the next one comes is late.
                if (t % 5 === 0) (late += motor), (motor = 1);
                if (t % 40 === phase) (late += frame && 1), (frame = 12);
                if (preempt || !on) on = motor ? '电机' : frame ? '画面' : '';
                if (on === '电机') (motor = 0), ran++;
                if (on === '画面') frame--, drew++;
                if (on === '电机' || !frame) on = '';
            }
            return { late, motor: (ran / T) * 100, frame: (drew / T) * 100 };
        };
        const phases = Array.from({ length: 28 }, (_, i) => i);
        const calm = phases.map(p => fly(true, p));
        must(calm.every(r => r.late === 0), `「${x.topic}」里能抢占时仍有任务误了`);
        must(phases.every(p => fly(false, p).late > 0), `「${x.topic}」里不抢占时电机任务没有误`);
        agree(x, [calm[0].motor, calm[0].frame, 100 - calm[0].motor - calm[0].frame], 0.2);
        must(chosen(pick(x))[0].startsWith('系统立即中断画面的计算'), `「${x.topic}」的选择答案不对`);
    }

    /* ── five processes, three things at work ── */
    {
        const x = of('并发与并行');
        const rows = tables(x.why)[0].rows;
        const working = rows.filter(r => r[2] !== '无').length;
        const waiting = rows.filter(r => String(r[1]).startsWith('就绪')).length;
        agree(x, [rows.length, working, working + Math.min(1, waiting)]);
    }

    /* ── in and out of the kernel ── */
    {
        const x = of('模式切换的次数');
        const rows = tables(x.why)[0].rows.map(r => r.map(String));
        const [into, out] = ['用户态 → 内核态', '内核态 → 用户态'].map(w => rows.filter(r => r[1] === w).length);
        const swaps = rows.filter(r => r[2].includes('→')).length;
        agree(x, [into, out, swaps]);
        must(rows.every((r, i) => (i % 2 ? r[1].endsWith('用户态') : r[1].endsWith('内核态'))), `「${x.topic}」的表里进出内核没有交替`);
        const who = rows.flatMap(r => r[2].split(' → '));
        must(who[0] === '甲' && who[who.length - 1] === '甲', `「${x.topic}」应当从甲开始，到甲结束`);
    }

    /* ── the table of vectors ── */
    {
        const x = of('中断向量表');
        const asks = Array.from({ length: 40 }, (_, i) => (i + 1) * 0.5);
        agree(x, [2 ** 8 * 4, 0x21 * 4, sum(asks) / asks.length]);
        says(x, `${(0x21 * 4).toString(16).toUpperCase()}H`);
    }

    /* ── messages through a small kernel ── */
    {
        const x = of('微内核的代价');
        /** Each message goes in to the kernel and out to whom it's for; a question has an answer. */
        const switches = (helpers: number) => {
            let n = 0;
            const send = () => (n += 2);
            send();
            for (let h = 0; h < helpers; h++) send(), send();
            send();
            return n;
        };
        const takes = (n: number) => 20 + n * 2;
        const mixed = 0.8 * 2 + 0.2 * switches(1);
        agree(x, [takes(2), takes(switches(0)), takes(switches(1)), switches(3), mixed, takes(mixed)]);
        const rows = [2, switches(0), switches(1), mixed].map(n => [round(n, 1), `${round(takes(n), 1)} µs`, `${((n * 2 * 100) / takes(n)).toFixed(1)}%`]);
        must(same(tables(x.why)[0].rows.map(r => r.slice(1)), rows), `「${x.topic}」的表和算出来的不一样：${JSON.stringify(rows)}`);
    }

    /* ── copying a file ── */
    {
        const x = of('复制文件的程序');
        const copy = (bytes: number, size: number) => {
            const calls = { open: 1, creat: 1, read: 0, write: 0, close: 2, exit: 1 };
            for (let left = bytes; ; ) {
                calls.read++;
                const n = Math.min(size, left);
                if (!n) break;
                calls.write++;
                left -= n;
            }
            return { ...calls, all: sum(Object.values(calls)) };
        };
        const [big, small] = [copy(10000, 4096), copy(10000, 1)];
        agree(x, [big.read, big.write, big.all, small.all]);
        must(Math.floor(small.all / big.all / 100) === 16, `「${x.topic}」说差了一千六百多倍，算出来是 ${small.all / big.all}`);
        const code = x.ask.flatMap(a => ('cloze' in a ? [a.cloze.code] : []))[0].replace(/\{\{(.*?)\}\}/g, '$1');
        must(x.why.some(b => typeof b === 'object' && 'code' in b && b.code === code), `「${x.topic}」里填好的程序和答案里的不一样`);
        must((code.match(/\b(open|creat|read|write|close|exit)\(/g) ?? []).length === 7, `「${x.topic}」的程序里系统调用的个数不对`);
    }

    /* ── two put a node in at once ── */
    {
        const x = of('原语和原子操作');
        const next: Record<string, string | undefined> = { 旧: undefined };
        let head = '旧';
        next.甲 = head;
        (next.乙 = head), (head = '乙');
        head = '甲';
        const there: string[] = [];
        for (let n: string | undefined = head; n; n = next[n]) there.push(n);
        const lost = ['甲', '乙', '旧'].filter(n => !there.includes(n));
        must(same(lost, ['乙']) && chosen(pick(x))[0] === '乙的结点', `「${x.topic}」里丢的是 ${lost}`);
    }

    /* ── inside its own bounds ── */
    {
        const x = of('存储器管理');
        const [low, high] = [40000, 59999];
        must(same(chosen(pick(x)), pick(x).options.filter(a => +a < low || +a > high)), `「${x.topic}」里越界的地址不对`);
        agree(x, [low + 1500]);
    }

    /* ── round the terminals ── */
    says(of('分时的关键问题'), 64 * 30);

    /* ── the quick round: no bin may be guessed from its size ── */
    rush.bins.forEach((b, i) => {
        const n = rush.items.filter(x => x[1] === i).length;
        must(n >= rush.items.length / rush.bins.length / 1.5, `「${b}」只有 ${n} 张卡片`);
    });
}
