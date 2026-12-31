import type { Must } from '../../../../scripts/learn.ts';
import { between, rand } from '../../kit/rand.ts';
import answers from './now-line.key.ts';
import { axis, box, go, judge, kinds, LEVELS, MOST, NAMES, read, total, type Machine } from './now-line.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const m = (cpus: number, slice: number, cost: number): Machine => ({ cpus, slice, cost });
    const [one, two, three, four] = LEVELS;

    /* the answers shown to whoever asks. The lab doesn't keep what's concluded, so that's told in the reasons, for the first machine that comes. */
    const concluded = [m(1, 5, 1), m(2, 1, 1), m(1, 1, 1), m(2, 2, 2)];
    const asked = answers.map((k, i) => read(k.lay[String(i)], LEVELS[i]));
    is('答案', asked.map((work, i) => judge(LEVELS[i], work, box(LEVELS[i], work, 1), concluded[i]).won), [true, true, true, true]);
    is('解析所说的完成时刻', asked.map((work, i) => go(work, concluded[i]).done), [[5, 11, 17, 23], [59, 59, 61, 3], [57, 59, 61, 7], [41, 47, 44, 46]]);
    is('解析：第一关的完成时刻直接显出 CPU 的数目与开销', one.machines.every(x => {
        const done = go(asked[0], x).done;
        return done.filter(t => t === 5).length === x.cpus && done[x.cpus] === 10 + x.cost;
    }), true);
    const same = (work: number[], a: number, b: number) => [1, 2, 3].every(cpus => [0, 1, 2].every(cost => go(work, m(cpus, a, cost)).done.join() === go(work, m(cpus, b, cost)).done.join()));
    is('解析：程序短于时间片时不能区分的机器', [same([5, 5, 5, 5], 5, 10), same([9, 9, 9, 1], 9, 10)], [true, true]);
    is('解析：第二关不止一个 CPU 时，程序 D 只等待一个时间片与一次切换', two.machines.every(x => x.cpus === 1 || go(asked[1], x).done[3] - 1 === x.slice + x.cost), true);
    is('解析：第二关与第三关的程序分清 90 种机器', [kinds(two, asked[1]).length, kinds(three, asked[2]).length], [90, 90]);
    is('解析：第三关的程序 D 等待三个 2 ms 的机器', three.machines.filter(x => {
        const [a, b, c, d] = go(asked[2], x).done;
        return b - a === 2 && c - b === 2 && d - 1 === 6;
    }), [m(1, 1, 1), m(1, 2, 0)]);
    is('解析：第三关的执行与全程', [total(asked[1]), total(asked[2]), go(asked[2], concluded[2]).end], [61, 31, 61]);
    is('解析：第三关最短的程序排在前三位时，三个 CPU 立即执行它', [0, 1, 2].every(i => three.machines.every(x => x.cpus < 3 || go([0, 1, 2, 3].map(n => (n === i ? 1 : 10)), x).done[i] === 1)), true);
    const rival = go(asked[3], four.rival!).done;
    is('解析：第四关时间片较长时，乙机更早完成各道程序', four.machines.every(x => x.slice <= 2 || go(asked[3], x).done.every((t, i) => t < rival[i])), true);
    is('解析：第四关轮转一遍需要 8 ms，五遍以后各剩的长度', [four.rival!, concluded[3]].map(x => {
        const { turns } = go(asked[3], x);
        return [turns.filter(t => t.who === 0)[1].from, asked[3].map((ms, i) => ms - turns.filter(t => t.who === i && t.to <= 40).reduce((n, t) => n + t.to - t.from, 0))];
    }), [[8, [1, 3, 1, 2]], [8, [1, 3, 1, 2]]]);
    is('解析：第四关程序等长时，乙机同时完成 A 与 B', four.machines.every(x => [10, 13, 20].every(ms => go([ms, ms, ms, ms], x).done[0] === go([ms, ms, ms, ms], x).done[1])), true);

    /* the machine itself */
    is('一个 CPU 轮流执行', go([4, 3, 0, 1], m(1, 2, 1)).turns.map(t => [NAMES[t.who], t.from, t.to]), [['A', 0, 2], ['B', 3, 5], ['D', 6, 7], ['A', 8, 10], ['B', 11, 12]]);
    is('两个 CPU 轮流执行', go([20, 20, 20, 20], m(2, 2, 2)).done, [74, 74, 78, 78]);
    is('一道程序不付出切换的开销', go([20, 0, 0, 0], m(1, 1, 2)).done, [20, 0, 0, 0]);
    is('机器的种数', LEVELS.map(l => l.machines.length), [9, 90, 90, 10]);

    /* ms after ms, with nothing worked out beforehand */
    const slowly = (work: readonly number[], { cpus, slice, cost }: Machine) => {
        const left = [...work];
        const done = work.map(() => 0);
        const queue = work.flatMap((ms, i) => (ms ? [i] : []));
        const cpu = Array.from({ length: cpus }, () => ({ on: -1, last: -1, pay: 0, had: 0 }));
        for (let t = 0; t < 1000; t++) {
            for (const c of cpu)
                if (c.on >= 0 && (!left[c.on] || c.had === slice)) {
                    if (left[c.on]) queue.push(c.on);
                    else done[c.on] = t;
                    c.last = c.on;
                    c.on = -1;
                }
            for (const c of cpu)
                if (c.on < 0 && queue.length) {
                    c.on = queue.shift()!;
                    c.had = 0;
                    c.pay = c.last >= 0 && c.last !== c.on ? cost : 0;
                }
            if (cpu.every(c => c.on < 0)) return done;
            for (const c of cpu) {
                if (c.on < 0) continue;
                if (c.pay) c.pay--;
                else {
                    left[c.on]--;
                    c.had++;
                }
            }
        }
        return [];
    };
    const r = rand(11);
    const some = (least: number) => NAMES.map(() => between(r, least, MOST));
    for (let n = 0; n < 1500; n++) {
        const work = some(0);
        const by = m(between(r, 1, 3), between(r, 1, 10), between(r, 0, 2));
        const ran = go(work, by);
        const again = slowly(work, by);
        if (ran.done.join() !== again.join()) is(`${work} 在 ${JSON.stringify(by)} 上的完成时刻`, ran.done, again);
        const got = work.map((_, i) => ran.turns.filter(t => t.who === i).reduce((s, t) => s + t.to - t.from, 0));
        if (got.join() !== work.join()) is(`${work} 获得的时间`, got, work);
        if (ran.turns.some(t => ran.turns.some(o => o !== t && o.cpu === t.cpu && o.since < t.to && t.since < o.to))) must(false, `${work} 有两道程序同时占用一个 CPU`);
        if (axis(ran.end) < ran.end) must(false, `${ran.end} ms 超出时间轴`);
    }

    /* what's said of the experiments that tell too little */
    const says = (l: (typeof LEVELS)[number], work: number[], guess: Machine) => {
        const v = judge(l, work, box(l, work, 1), guess);
        return [v.won, v.says];
    };
    is('只有一道程序', [box(one, [20, 0, 0, 0], 1).length, box(two, [20, 0, 0, 0], 1).length, ...says(one, [20, 0, 0, 0], m(1, 5, 0))], [9, 90, false, '另一台机器（2 个 CPU，开销 2 ms）的完成时刻相同，实验不能区分两者。唯一的程序不必轮流执行。']);
    is('只有两道程序', says(one, [20, 20, 0, 0], m(2, 5, 0)), [false, '另一台机器（3 个 CPU，开销 2 ms）的完成时刻相同，实验不能区分两者。程序各占一个 CPU，不必轮流。']);
    is('推断与完成时刻不符', says(one, [20, 20, 0, 0], m(1, 5, 0)), [false, '按照读者的推断，程序 A 应当在 35 ms 完成，而机器在 20 ms 完成了它。']);
    is('程序短于时间片', says(two, [5, 4, 3, 2], m(3, 5, 0)), [false, '另一台机器（时间片 10 ms）的完成时刻相同，实验不能区分两者。每道程序都在一个时间片之内完成。']);
    is('四道等长的程序', [kinds(one, [20, 20, 20, 20]).length, ...says(two, [20, 20, 20, 20], m(2, 2, 0))], [9, false, '另一台机器（时间片 9 ms）的完成时刻相同，实验不能区分两者。程序在两台机器上等待的时间相等。']);
    is('合计超出限度', says(three, [20, 20, 20, 1], box(three, [20, 20, 20, 1], 1)[0]), [false, '读者的推断正确，机器只有这一种可能。然而四道程序合计执行了 61 ms，超出限度 30 ms。']);
    is('乙机较快', says(four, [20, 20, 20, 20], m(2, 2, 2)), [false, '程序 B 在甲机上于 76 ms 完成，在乙机上于 74 ms 完成。旁观者由此分辨出两台机器。']);

    /* every machine told from every other */
    const tells = (l: (typeof LEVELS)[number], work: readonly number[]) => {
        const seen = new Set<string>();
        return l.machines.every(x => {
            const key = go(work, x).done.join();
            return !seen.has(key) && seen.add(key);
        });
    };
    is('正确的实验', [tells(one, [20, 20, 20, 20]), tells(two, [20, 20, 20, 1]), tells(two, [10, 10, 10, 1])], [true, true, true]);
    is('上一关的程序进入下一关', [tells(two, [20, 20, 20, 20]), total([20, 20, 20, 1]) > three.budget!], [false, true]);
    const short: string[] = [];
    for (let a = 1; a <= MOST; a++) for (let b = 1; b <= MOST; b++) for (let c = 1; c <= MOST; c++) for (let d = 1; d <= Math.min(MOST, 31 - a - b - c); d++) if (tells(three, [a, b, c, d])) short.push([a, b, c, d].join());
    is('合计不超过 31 ms 的全部解法', short, ['10,10,10,1']);
    let lucky = 0;
    for (let n = 0; n < 4000; n++) if (tells(two, some(0))) lucky++;
    must(lucky > 0 && lucky < 4000 * 0.05, `随机选取的程序有 ${lucky / 40}% 分清了全部机器`);

    /* two CPUs taken for one */
    const alike = new Map<string, number>();
    let all = 0;
    const l = four.least;
    for (let a = l; a <= MOST; a++)
        for (let b = l; b <= MOST; b++)
            for (let c = l; c <= MOST; c++)
                for (let d = l; d <= MOST; d++) {
                    all++;
                    const work = [a, b, c, d];
                    const want = go(work, four.rival!).done.join();
                    for (const x of four.machines) if (go(work, x).done.join() === want) alike.set(String(x.slice), (alike.get(String(x.slice)) ?? 0) + 1);
                }
    is('完成时刻相同的组合', [all, [...alike]], [14641, [['2', 240]]]);
    is('第四关的一种解法', says(four, [13, 14, 11, 13], m(2, 2, 2)), [true, four.learnt]);

    /* whatever is asked and concluded, something short enough is said, and only a machine that's alone wins */
    let words = 0;
    for (let n = 0; n < 3000; n++) {
        const lv = LEVELS[n % 4];
        const work = some(lv.least);
        if (!total(work)) continue;
        const fits = box(lv, work, n);
        const guess = n % 3 ? fits[between(r, 0, fits.length - 1)] : lv.machines[between(r, 0, lv.machines.length - 1)];
        const v = judge(lv, work, fits, lv.rival ? lv.machines[between(r, 0, 9)] : guess);
        words = Math.max(words, v.says.length);
        if (!lv.rival && v.won && (fits.length > 1 || !tells(lv, work) || total(work) > (lv.budget ?? 99))) must(false, `${work} 没有分清全部机器，却判为完成`);
        if (v.inside && go(work, v.inside).done.join() !== go(work, fits[0]).done.join()) must(false, `${work} 的机盖之内是另一组完成时刻`);
    }
    must(words <= 57 && LEVELS.every(x => [x.learnt, ...x.hints].every(s => s.length <= 57)), `最长的说明有 ${words} 字，过关的说明有 ${LEVELS.map(x => x.learnt.length)} 字`);
    is('存档', [read('20,0,x,99', one), read('', four), read('3,12,15,40', four)], [[20, 0, 0, 20], [10, 10, 10, 10], [10, 12, 15, 20]]);
}
