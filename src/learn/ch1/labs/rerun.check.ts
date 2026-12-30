import type { Must } from '../../../../scripts/learn.ts';
import { WORK, nextSeed, race, xAfter } from './rerun.sim.ts';

export default function check(must: Must) {
    must(xAfter([0, 1]) === 4 && xAfter([1, 0]) === 3, `先加后乘的结果是 ${xAfter([0, 1])}，先乘后加的结果是 ${xAfter([1, 0])}`);

    const RUNS = 3000;
    const wins = [0, 0, 0];
    let three = 0;
    let late = 0;
    for (let seed = 1; seed <= RUNS; seed++) {
        const r = race(3, seed);
        wins[r.order[0]]++;
        must(new Set(r.ends).size === 3 && Math.max(...r.ends) === r.end, `两个进程同时完成：${r.ends}`);
        must(r.frames.every(f => f.state.filter(s => s === 'cpu').length <= 1), `两个进程同时占用一个 CPU：种子 ${seed}`);
        must(r.stops.every((s, i) => r.ends[i] >= WORK + s[0].ms + s[1].ms), `进程在等待结束之前就已完成：种子 ${seed}`);
        must(JSON.stringify(r) === JSON.stringify(race(3, seed)), '同一个种子产生了两种不同的结果');
        const free = race(2, seed);
        if (xAfter(free.order) === 3) three++;
        const tied = race(2, seed, true);
        must(xAfter(tied.order) === 4 && tied.ends[1] > tied.ends[0], `启用同步之后，x 的值是 ${xAfter(tied.order)}`);
        must(tied.held > 0 === (xAfter(free.order) === 3), `乙只有先执行到乘法，才需要等待甲：种子 ${seed}`);
        if (tied.held) late++;
    }
    must(wins.every(w => Math.abs(w / RUNS - 1 / 3) < 0.04), `三个进程最先完成的次数相差过大：${wins}`);
    must(Math.abs(three / RUNS - 0.5) < 0.05 && late === three, `系统关闭同步时，x 有 ${three} 次等于 3`);
    for (let seed = 1; seed < 200; seed++) for (const x of [3, 4]) must(xAfter(race(2, nextSeed(seed, [x, x, x])).order) !== x, `x 连续三次等于 ${x}，下一次仍然等于 ${x}`);
}
