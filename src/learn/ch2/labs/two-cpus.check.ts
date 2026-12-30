import type { Must } from '../../../../scripts/learn.ts';
import { oneOf, rand } from '../../kit/rand.ts';
import { ALL, BEFORE, LEAST, LONGEST, MOST, NEED, TAIL, WORK, late, play } from './two-cpus.sim.ts';

/** The best there is, waiting on purpose allowed. */
function best(cpus: number): number {
    let least = 99;
    const seen = new Map<string, number>();
    const go = (now: number, done: ReadonlySet<number>, on: readonly (readonly [end: number, task: number])[]) => {
        if (done.size === ALL.length) {
            least = Math.min(least, now);
            return;
        }
        const key = `${[...done].sort().join()}|${on.map(([e, i]) => `${i}:${e - now}`).sort().join()}`;
        if ((seen.get(key) ?? 99) <= now || now >= least) return;
        seen.set(key, now);
        if (on.length < cpus) for (const i of ALL) if (!done.has(i) && !on.some(x => x[1] === i) && BEFORE[i].every(b => done.has(b))) go(now, done, [...on, [now + NEED[i], i]]);
        if (on.length) {
            const next = Math.min(...on.map(x => x[0]));
            go(next, new Set([...done, ...on.filter(x => x[0] === next).map(x => x[1])]), on.filter(x => x[0] !== next));
        }
    };
    go(0, new Set(), []);
    return least;
}

export default function check(must: Must) {
    must(WORK === 25 && LEAST === 13 && LONGEST.map(i => i + 1).join() === '1,4,6,8,9', `任务的用时之和为 ${WORK}，关键路径的长度为 ${LEAST}，二者至少有一项有误`);
    const bests = [1, 2, 3, 4].map(best);
    must(bests.join() === '25,14,13,13', `1 至 4 台处理机的最短总时间有误，实际为 ${bests}`);
    const first = (list: number[]) => list[0];
    const most = (of: readonly number[]) => (list: number[]) => list.reduce((a, b) => (of[b] > of[a] ? b : a));
    must(play(2, most(TAIL)).now === 14, '系统优先执行后续路径最长的任务时，两台处理机的总时间应当为 14 ms');
    // None of the easy ways gets there.
    for (const [name, pick] of [['按编号执行', first], ['长任务优先', most(NEED)], ['短任务优先', most(NEED.map(n => -n))]] as const) must(play(2, pick).now > 14, `${name}同样达到了 14 ms，任务过于容易`);
    const r = rand(3);
    let hits = 0;
    for (let n = 0; n < 2000; n++) {
        const s = play(2, list => oneOf(r, list));
        if (s.now === 14) hits++;
        else must(!!late(s), `总时间为 ${s.now} ms，程序却没有找出被推迟的任务`);
        for (let c = 0; c < MOST; c++) {
            const mine = s.turns.filter(t => t.cpu === c).sort((a, b) => a.from - b.from);
            must(mine.every((t, i) => !i || t.from >= mine[i - 1].to), '一台处理机同时执行了两项任务');
        }
        must(s.turns.every(t => BEFORE[t.task].every(b => s.turns.find(x => x.task === b)!.to <= t.from)), '某项任务在前趋完成之前就已开始');
        for (const cpus of [3, 4]) {
            const more = play(cpus, list => oneOf(r, list));
            must(more.now === LEAST && more.turns.every(t => t.cpu < 3), `${cpus} 台处理机的总时间不是 ${LEAST} ms，或者第 4 台处理机执行了任务`);
        }
    }
    must(hits / 2000 < 0.05, `随机选择达到 14 ms 的比例为 ${hits / 20}%，任务过于容易`);
}
