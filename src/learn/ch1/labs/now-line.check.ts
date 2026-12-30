import type { Must } from '../../../../scripts/learn.ts';
import { rand, between, oneOf } from '../../kit/rand.ts';
import { COSTS, NAMES, SLICES, WORK, caught, plan, running, share, shortest, together } from './now-line.sim.ts';

const ONE = [0, 0, 0, 0];

export default function check(must: Must) {
    const p = plan(ONE, 15, 0);
    must(p.slices.map(s => `${NAMES[s.i]}${s.from}-${s.to}`).join() === 'A0-15,B15-30,C30-45,D45-60', `一个 CPU 上的执行次序是 ${JSON.stringify(p.slices)}`);
    must(shortest(p) === 32 && caught(p, 14, 46).length === 4 && caught(p, 15, 46).length === 3, `最短的时间段是 ${shortest(p)} ms`);
    must(shortest(plan(ONE, 1, 0)) === 4, '时间片为 1 ms 时，四道程序在 4 ms 内都应当执行过');
    must(share(plan(ONE, 1, 0)) === 0.25, '不计切换开销时，无论时间片多短，每道程序都应当获得 1/4');

    for (const slice of SLICES)
        for (const cost of COSTS) {
            const q = plan(ONE, slice, cost);
            must(Math.abs(share(q) - slice / (4 * (slice + cost))) < 1e-9 && share(q) <= 0.25, `时间片为 ${slice} ms、切换开销为 ${cost} ms 时，每道程序获得 ${share(q)}`);
            for (let t = 0; t < q.end; t++) must(running(q, t).length + q.swaps.filter(s => s.from <= t && t < s.to).length === 1, `一个 CPU 在 ${t} ms 时同时进行两项活动`);
            // The same by trying every stretch there is.
            let least = Infinity;
            for (let a = 0; a < q.end; a++) for (let b = a + 1; b <= q.end && b - a < least; b++) if (caught(q, a, b).length === 4) least = b - a;
            must(least === shortest(q), `算法求得的最短时间段是 ${shortest(q)}，逐一检验的结果是 ${least}`);
        }

    const r = rand(7);
    for (let n = 0; n < 200; n++) {
        const on = NAMES.map(() => between(r, 0, 1));
        const q = plan(on, oneOf(r, SLICES), oneOf(r, COSTS));
        must(NAMES.every((_, i) => q.slices.filter(s => s.i === i).reduce((sum, s) => sum + s.to - s.from, 0) === WORK && q.slices.every(s => s.cpu === on[s.i])), `有一道程序没有执行完毕：${on}`);
        const a = between(r, 0, q.end);
        const b = between(r, a, q.end);
        let both = 0;
        for (let t = a; t < b; t++) {
            const now = running(q, t);
            must(new Set(now.map(s => s.cpu)).size === now.length, `一个 CPU 同时执行两道程序：${on}`);
            if (now.length === 2) both++;
        }
        must(both === together(q, a, b), `算法求得的并行时间是 ${together(q, a, b)}，逐一计数的结果是 ${both}`);
        if (new Set(on).size === 1) must(together(q, 0, q.end) === 0, '四道程序都在同一个 CPU 上，不应当有两道程序同时执行');
    }
}
