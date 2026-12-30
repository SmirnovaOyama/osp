import type { Must } from '../../../../scripts/learn.ts';
import { ITEMS, LENGTH, SUM, TOLD, WHY, act, after, fits, judge, lost, open, order, run, shared, won, type End, type Pair, type Round, type Step } from './thread-share.sim.ts';

export default function check(must: Must) {
    const one = (pair: Pair) => ITEMS.filter(i => shared(pair, i)).join(' ');
    must(one('threads') === 'global heap file pid', `两个线程共享的是 ${one('threads')}`);
    must(one('fork') === 'file', `父子进程共享的是 ${one('fork')}`);
    must(after('threads', 'local').join() === '2,1' && after('fork', 'global').join() === '5,9' && after('fork', 'file').join() === '100,100' && after('fork', 'pid').join() === '1200,1201', '操作之后读出的值不对');

    for (const pair of ['threads', 'fork'] as const) {
        // Of the 64 ways to answer, one wins; and a round that's lost stays lost.
        let wins = 0;
        for (let bits = 0; bits < 64; bits++) {
            let r: Round = open(bits + 1);
            const want = order(r).map(i => shared(pair, i));
            const says = want.map((_, i) => Boolean(bits & (1 << i)));
            for (const s of says) r = judge(pair, r, s);
            const first = says.findIndex((s, i) => s !== want[i]);
            must(won(pair, r) === (first < 0) && lost(pair, r) === first >= 0, '一轮的胜负判错了');
            must(r.said.length === (first < 0 ? ITEMS.length : first + 1), '出错之后仍能继续判断');
            if (won(pair, r)) wins++;
        }
        must(wins <= 6, `${pair}：任意回答过于容易成功：${wins}`);
        for (const i of ITEMS) {
            const seen = after(pair, i)[pair === 'threads' ? 1 : 0];
            must(WHY[pair][i].includes(String(seen)), `${pair} ${i} 的说明没有写出另一方得到的 ${seen}`);
            must(!/T\d[\u4e00-\u9fff]/.test(act(pair, i) + WHY[pair][i]), `${pair} ${i} 缺少空格`);
        }
        must(SUM[pair].length > 0, '缺少结论');
    }
    must(new Set(Array.from({ length: 50 }, (_, s) => order(open(s + 1)).join())).size > 30, '六项内容的次序几乎不变');

    const plans = (plan: Step[]): Step[][] => (plan.length === LENGTH ? [plan] : (['T1', 'name', 'address'] as const).filter(s => fits(plan, s)).flatMap(s => plans([...plan, s])));
    const all = plans([]);
    must(all.length === 8, `语句的安排应当有 8 种，得到 ${all.length} 种`);
    const count: Record<End, number> = { compile: 0, null: 0, seen: 0, late: 0 };
    for (const plan of all) {
        const { states, end } = run(plan);
        const at = plan.findIndex(s => s !== 'T1');
        const want: End = plan[at] === 'name' ? 'compile' : at < 2 ? 'null' : at === 2 ? 'seen' : 'late';
        must(end === want, `${plan.join(' ')} 的结果是 ${end}，应当是 ${want}`);
        const last = states[states.length - 1];
        must((last.x === 9) === (end === 'seen' || end === 'late'), `${plan.join(' ')} 之后 x = ${last.x}`);
        must(states.length === { compile: 1, null: at + 1, seen: 5, late: 5 }[end], `${plan.join(' ')} 执行的步数不对`);
        must(last.out === { compile: undefined, null: undefined, seen: 9, late: 1 }[end], `${plan.join(' ')} 输出 ${last.out}`);
        count[end]++;
    }
    must(Object.values(count).join() === '4,2,1,1' && Object.keys(TOLD).length === 4, `各种结果的次数是 ${Object.values(count)}`);
}
