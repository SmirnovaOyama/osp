import type { Must } from '../../../../scripts/learn.ts';
import { PROGRAMS, places, play, worked } from './run-three.sim.ts';

export default function check(must: Must) {
    const cpu = PROGRAMS.reduce((s, p) => s + p.bursts.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0), 0);
    const whole = PROGRAMS.flatMap(p => p.bursts).reduce((a, b) => a + b, 0);
    must(cpu === 150 && whole === 310, `三道程序共计算 ${cpu} ms，以单道方式执行完毕需要 ${whole} ms`);
    for (const order of [[0, 1, 2], [2, 1, 0], [1, 0, 2]]) {
        const p = play(PROGRAMS, order, false);
        must(p.over && p.t === whole && p.t - worked(p.runs, p.t) === 160, `单道方式下，执行次序不应当影响总时间，实际得到 ${p.t}`);
    }
    const ends: { t: number; picks: number[] }[] = [];
    const walk = (picks: number[]) => {
        const p = play(PROGRAMS, picks, true);
        const on = p.runs.filter(r => !r.io).sort((a, b) => a.from - b.from);
        must(on.every((r, i) => !i || r.from >= on[i - 1].to), `两道程序同时占用 CPU：${picks}`);
        must(PROGRAMS.every((_, i) => p.runs.filter(r => r.i === i).every((r, k, mine) => !k || r.from >= mine[k - 1].to)), `一道程序同时处于两个位置：${picks}`);
        if (p.over) {
            must(places(PROGRAMS, p, p.t).every(x => x === 'done') && worked(p.runs, p.t) === cpu, `程序没有全部完成：${picks}`);
            return void ends.push({ t: p.t, picks });
        }
        must(p.ready.length > 0, `没有程序可以使用 CPU：${picks}`);
        p.ready.forEach(i => walk([...picks, i]));
    };
    walk([]);
    const best = ends.filter(e => e.t === cpu);
    must(best.length === 1 && best[0].picks.map(i => PROGRAMS[i].name).join('') === 'CABCACB', `使 CPU 始终没有空闲的次序应当只有 C A B C A C B，实际得到 ${best.map(b => b.picks).join('；')}`);
    const under = ends.filter(e => e.t < 180).length;
    must(under > 1 && under < ends.length && Math.max(...ends.map(e => e.t)) === 200, `总时间低于 180 ms 的次序有 ${under} 种，全部次序共 ${ends.length} 种`);
}
