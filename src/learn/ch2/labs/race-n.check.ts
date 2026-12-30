import type { Must } from '../../../../scripts/learn.ts';
import { CODE, WAYS, ends, orders, problem, run, way, type Cut } from './race-n.sim.ts';

export default function check(must: Must) {
    // What B prints and what's left, for n = 5; the lesson's three, and a fourth when the adding is taken apart.
    const all = (cut: Cut) => new Set(orders(cut).map(o => run(cut, o, 5).slice(-1)[0]).map(m => `${m.out},${m.n}`));
    must([...all('whole')].sort().join(' ') === '5,0 5,1 6,0', `程序逐句执行时，产生的结果有误：${[...all('whole')]}`);
    must([...all('split')].sort().join(' ') === '5,0 5,1 5,6 6,0', `指令交错执行时，产生的结果有误：${[...all('split')]}`);
    must(orders('whole').length === 3 && orders('split').length === 10, '执行次序的种数有误');
    // The clearing is lost just when it falls between the fetching and the putting back.
    for (const o of orders('split')) {
        const a = o.flatMap((w, i) => (w === 'A' ? [i] : []));
        const clear = o.lastIndexOf('B');
        must((way('split', o) === 'around') === (a[0] < clear && clear < a[2]), `程序误判了清零操作是否失去作用：${o.join('')}`);
    }
    for (const cut of ['whole', 'split'] as const) {
        for (const o of orders(cut)) {
            const { out, n } = run(cut, o, 7).slice(-1)[0];
            must(ends(way(cut, o), 7).join() === `${out},${n}`, `次序 ${o.join('')} 的执行结果与说明不一致`);
        }
    }
    const seen = new Set<string>();
    const guesses: Record<string, number> = {};
    for (let seed = 1; seed <= 400; seed++) {
        const p = problem(seed);
        const last = run(p.cut, p.order, p.n).slice(-1)[0];
        must(p.order.length === CODE[p.cut].A.length + CODE[p.cut].B.length, '题目给出的执行次序长度有误');
        must([p.n, p.n + 1].includes(last.out!) && [0, 1, p.n + 1].includes(last.n), `选项中没有正确答案：${last.out}，${last.n}`);
        seen.add(way(p.cut, p.order));
        const key = `${last.out! - p.n},${last.n > 1 ? 'n' : last.n}`;
        guesses[key] = (guesses[key] ?? 0) + 1;
    }
    must(seen.size === WAYS.length && Math.max(...Object.values(guesses)) < 140, `读者始终选择同一种结果也容易猜中：${JSON.stringify(guesses)}`);
}
