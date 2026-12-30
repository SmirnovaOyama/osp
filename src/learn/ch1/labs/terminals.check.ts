import type { Must } from '../../../../scripts/learn.ts';
import { between, rand } from '../../kit/rand.ts';
import { ahead, columns, lap, passed, useful, wait } from './terminals.sim.ts';

export default function check(must: Must) {
    must(lap({ n: 64, q: 30, s: 0 }) === 1920, `CPU 在 64 个终端各停留 30 ms，轮转一周的时间是 ${lap({ n: 64, q: 30, s: 0 })} ms`);
    const slices = Array.from({ length: 100 }, (_, i) => i + 1);
    const free = slices.filter(q => lap({ n: 100, q, s: 0 }) <= 2000);
    must(free.length === 20 && free[19] === 20, `终端有 100 个且没有切换开销时，使等待不超过 2 秒的时间片是 ${free}`);
    const both = slices.filter(q => lap({ n: 100, q, s: 2 }) <= 2000 && useful({ n: 100, q, s: 2 }) >= 0.9);
    must(both.join() === '18' && lap({ n: 100, q: 18, s: 2 }) === 2000, `使等待不超过 2 秒且有效时间达到九成的时间片是 ${both}`);
    must(columns(64) === 8 && columns(100) === 10, `方阵的列数是 ${columns(64)}、${columns(100)}`);

    const r = rand(7);
    for (let i = 0; i < 400; i++) {
        const x = { n: between(r, 10, 100), q: between(r, 1, 100), s: r() < 0.5 ? 0 : 2 };
        const [cpu, me] = [between(r, 0, x.n - 1), between(r, 0, x.n - 1)];
        // Walked one terminal at a time instead of worked out.
        let [at, t] = [cpu, 0];
        do {
            at = at === x.n - 1 ? 0 : at + 1;
            t += x.q + x.s;
        } while (at !== me);
        const w = wait(x, cpu, me);
        must(w === t && w <= lap(x), `${JSON.stringify(x)}，CPU 从 ${cpu} 到 ${me}，公式得到的等待时间是 ${w} ms，逐个终端累计的时间是 ${t} ms`);
        must(passed(x, cpu, me, 0) === 0 && passed(x, cpu, me, w) === ahead(x.n, cpu, me) && passed(x, cpu, me, w - 0.5) === ahead(x.n, cpu, me) - 1, `${JSON.stringify(x)}，CPU 经过的终端数与时间不一致`);
    }
}
