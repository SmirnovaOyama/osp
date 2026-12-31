import type { Must } from '../../../../scripts/learn.ts';
import keys from './two-cpus.key.ts';
import { ALL, arrowOf, before, fits, judge, late, LEVELS, longest, moved, NAMES, pack, slowest, START, unpack, work, type Arrow, type Order } from './two-cpus.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const ends = (level: number, order: string, arrow = '') => {
        const o = judge(level, unpack(order), arrowOf(LEVELS[level], arrow));
        return [o.runs.map(r => r.end).join('/'), o.won, o.says];
    };
    const [one, two, three] = LEVELS;

    /* the answers shown to whoever asks */
    is('答案', keys.map(({ lay }: { lay: Record<string, string | undefined> }, i) => ends(i, lay[i] ?? '', lay[i]).slice(0, 2)), [['14', true], ['12/15', true], ['12/12', true]]);

    /* every list there is, each by another way of working it out: ms after ms, with a table of who has which CPU */
    const slowly = (need: readonly number[], waits: readonly (readonly number[])[], order: Order, cpus: number) => {
        const left = [...need];
        const on: number[] = [];
        const begun = new Set<number>();
        for (let t = 0; t < 99; t++) {
            for (const i of order) if (on.length < cpus && !begun.has(i) && waits[i].every(b => !left[b])) on.push(i), begun.add(i);
            if (!on.length) return begun.size === 9 ? t : Infinity;
            for (const i of [...on]) if (!--left[i]) on.splice(on.indexOf(i), 1);
        }
        return Infinity;
    };
    const lists: Order[] = [];
    const grow = (row: readonly number[]): void => void (row.length === 9 ? lists.push(row) : ALL.forEach(i => row.includes(i) || grow([...row, i])));
    grow([]);

    /* A quick one for all of the lists: by bits, as they come. */
    const quick = (need: readonly number[], waits: readonly number[], order: Order, cpus: number) => {
        let [t, done, begun, busy] = [0, 0, 0, 0];
        const till = Array<number>(9).fill(0);
        while (begun < 511 || busy) {
            for (const i of order) if (busy < cpus && !((begun >> i) & 1) && (waits[i] & done) === waits[i]) (begun |= 1 << i), (till[i] = t + need[i]), busy++;
            t++;
            for (const i of ALL) if (till[i] === t) (done |= 1 << i), busy--;
        }
        return t;
    };
    const bits = (arrows: readonly Arrow[]) => before(arrows).map(w => w.reduce((n, b) => n | (1 << b), 0));

    /* what a list picked at random comes to */
    const count = (keys: readonly string[]) => Object.fromEntries([...new Set(keys)].sort().map(k => [k, keys.filter(x => x === k).length]));
    const [w1, w2] = [bits(one.arrows), bits(two.arrows)];
    const first = lists.map(o => quick(one.need, w1, o, 2));
    is('第一关的全部次序', count(first.map(String)), { 14: 5040, 15: 79632, 16: 200592, 17: 77616 });
    const pairs = lists.map(o => `${quick(two.need, w2, o, 3)}/${quick(two.need, w2, o, 4)}`);
    is('第二关的可行次序', pairs.filter(p => p === '12/15').length, lists.length / 20);
    is('第二关的反常只有一种', [...new Set(pairs)].filter(p => Number(p.split('/')[1]) > Number(p.split('/')[0])), ['12/15']);
    is('三台以上处理机执行第一关的任务', [...new Set(lists.filter((_, i) => i % 97 === 0).flatMap(o => [3, 4].map(n => quick(one.need, w1, o, n))))], [longest(one.need, one.arrows).ms]);

    /* the start, and one move from it */
    const near = (level: number) => {
        const all = new Set(ALL.flatMap(i => ALL.map(to => pack(moved(unpack(START), i, to)))));
        return [all.size - 1, [...all].filter(o => judge(level, unpack(o)).won)];
    };
    is('第一关的起点与一次移动', [ends(0, START)[1], near(0)], [false, [64, ['ABDCEFGHI', 'ABDECFGHI', 'DABCEFGHI', 'ADBCEFGHI']]]);
    is('第二关的起点与一次移动', [ends(1, START)[0], near(1)], ['15/15', [64, ['BCDEFGHIA']]]);

    /* each way of failing has its own end */
    is('第一关的起点', ends(0, START).slice(0, 2), ['16', false]);
    is('推迟 G 的次序', ends(1, START), ['15/15', false, '两次执行都需要 15 ms。处理机无论有三台还是四台，任务 G 都到 6 ms 才开始。']);
    is('提前 G 的次序', ends(1, 'FGABCDEHI'), ['12/12', false, '两次执行都需要 12 ms。任务 G 都在 3 ms 及时开始，第四台处理机没有推迟它。']);
    is('推迟 A 的次序', ends(1, 'BCDEFHIAG').slice(0, 2), ['12/15', true]);
    is('推迟 F 的次序', ends(1, 'HIABCDEFG').slice(0, 2), ['18/15', false]);
    is('没有箭头', ends(2, START).slice(0, 2), ['18/15', false]);
    is('F 指向 A', ends(2, START, 'FA').slice(0, 2), ['13/13', false]);
    is('B 指向 C', ends(2, START, 'BC').slice(0, 2), ['18/12', false]);
    is('G 指向 H', ends(2, START, 'GH').slice(1), [false, '任务 F、G、H 必须依次执行，这条路径本身就需要 14 ms，任何次序都不能使它缩短。']);
    is('G 指向 F', ends(2, START, 'GF').slice(1), [false, '任务 F、G 互相等待，其中任何一项都不能开始，它们的后继也永远不能执行。']);

    /* the one arrow: all of them, the slowest list against every fourth list and all lists for the few that hold */
    const drawn = ALL.flatMap(a => ALL.filter(b => fits(three, a, b)).map((b): Arrow => [a, b]));
    const good = drawn.filter(a => judge(2, ALL, a).won);
    is('第三关的全部箭头', [drawn.length, good.map(pack)], [67, ['HA', 'IA']]);
    for (const a of good) for (const n of three.cpus) must(lists.every(o => quick(three.need, bits([...three.arrows, a]), o, n) === 12), `箭头 ${pack(a)} 之下，${n} 台处理机并非总是 12 ms`);
    for (const a of [undefined, ...drawn]) {
        const arrows = a ? [...three.arrows, a] : three.arrows;
        const o = judge(2, ALL, a);
        const stuck = o.says.includes('互相等待');
        must(o.end <= three.axis && o.order.length === 9 && o.says.length <= 57, `箭头 ${a ? pack(a) : '无'}：${o.end} ms，${o.says.length} 字`);
        if (stuck) continue;
        for (const n of three.cpus) {
            const worst = slowest(three.need, arrows, n);
            is(`箭头 ${a ? pack(a) : '无'}、${n} 台处理机的最慢次序`, work(three.need, arrows, worst.order, n).end, worst.end);
            const w = bits(arrows);
            for (let i = 0; i < lists.length; i += 401) if (quick(three.need, w, lists[i], n) > worst.end) is(`箭头 ${a ? pack(a) : '无'} 之下更慢的次序`, pack(lists[i]), worst.end);
        }
    }

    /* what's said, over many lists */
    for (let i = 0; i < lists.length; i += 53)
        for (const level of [0, 1]) {
            const l = LEVELS[level];
            const o = judge(level, lists[i]);
            const waits = before(l.arrows);
            must(o.says.length <= 57 && o.end <= l.axis, `第 ${level + 1} 关 ${pack(lists[i])} 的说明有 ${o.says.length} 字，用时 ${o.end} ms`);
            for (const r of o.runs) {
                if (r.end !== slowly(l.need, waits, lists[i], r.cpus)) is(`${pack(lists[i])} 的用时`, r.end, slowly(l.need, waits, lists[i], r.cpus));
                const x = late(r, l.arrows);
                if (r.end > l.aim) must(!!x && x.by.length >= r.cpus, `${pack(lists[i])}：${r.cpus} 台处理机用了 ${r.end} ms，程序却没有找到被推迟的任务`);
            }
            const g = o.runs.map(r => r.turns.find(t => t.task === 6)!.from);
            if (level === 1 && !o.won && o.runs[0].end === o.runs[1].end) must(g[0] === g[1] && (o.end === 12) === (g[0] === 3), `${pack(lists[i])}：G 的开始时刻与说明不符`);
        }
    must(LEVELS.every(l => [l.learnt, ...l.hints].every(x => x.length <= 57)), '有一条提示或者结语超过 57 字');

    is('错误的存档', [pack(unpack('AAB')), pack(unpack('IHGFEDCBA')), arrowOf(three, 'AB'), arrowOf(three, 'A'), arrowOf(three, 'HA')], [NAMES, 'IHGFEDCBA', undefined, undefined, [7, 0]]);
    is('移动', [pack(moved(ALL, 0, 8)), pack(moved(ALL, 8, 0)), pack(moved(ALL, 2, 4))], ['BCDEFGHIA', 'IABCDEFGH', 'ABDECFGHI']);
}
