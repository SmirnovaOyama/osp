import type { Must } from '../../../../scripts/learn.ts';
import { oneOf, rand } from '../../kit/rand.ts';
import { KINDS, SPAN, goals, grows, lengthAt, need, serve, told, type Results } from './web-server.sim.ts';

const EVERY = Array.from({ length: 15 }, (_, i) => i + 2);
/** About how many characters' room a sentence takes: Latin ones are half as wide. */
const wide = (text: string) => [...text].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.55 : 1), 0);

export default function check(must: Must) {
    must(KINDS.map(k => need(k).holds).join() === '12,6,2.3', `每个请求占用 ${KINDS.map(k => need(k).holds)} ms`);
    must(need('process').create / need('thread').create === 30 && need('process').swaps / need('thread').swaps === 5, '创建应差 30 倍，切换应差 5 倍');

    for (const every of EVERY)
        for (const kind of KINDS) {
            const name = `${kind}，每 ${every} ms`;
            const { holds, cpu, work } = need(kind);
            const run = serve(kind, every);
            const growing = grows(kind, every);
            const last = lengthAt(run, SPAN);
            // The picture has to show what's said about it.
            must(growing ? last >= 2 : run.most <= 1, `${name}：队列最长 ${run.most}，最后 ${last}，画面与结论不符`);
            // Over a long time the queue follows the difference of the two rates.
            const long = serve(kind, every, 6000);
            const due = growing ? 6000 / every - 6000 / holds : 0;
            must(Math.abs(lengthAt(long, 6000) - due) <= 3, `${name}：6000 ms 后队列为 ${lengthAt(long, 6000)}，应当约为 ${due}`);
            // Every request served costs what it should.
            const served = 1 / Math.max(every, holds);
            must(Math.abs(long.work - 100 * work * served) <= 1 && Math.abs(long.extra - 100 * (cpu - work) * served) <= 1, `${name}：CPU 时间比例 ${long.work}、${long.extra} 不对`);
            must(run.work + run.extra + run.idle === 100 && run.idle >= 0, `${name}：比例之和不是 100`);
            must(run.queue.every(([t, n], i) => n >= 0 && (!i || t > run.queue[i - 1][0])), `${name}：队列的记录次序有误`);
            for (const said of [true, false]) {
                const text = told(kind, every, said);
                must(wide(text) <= 54 && !/undefined|NaN/.test(text), `句子放不下三行：${text}`);
                must(text.startsWith('该判断有误') === (said !== growing), `${name}：对错说反了`);
            }
        }

    // Every interval with every set of answers: which tasks each can do.
    const able = [new Set<number>(), new Set<number>(), new Set<number>()];
    for (const every of EVERY)
        for (const a of [undefined, true, false])
            for (const b of [undefined, true, false])
                for (const c of [undefined, true, false]) {
                    const results: Results = { single: a === undefined ? a : { said: a }, process: b === undefined ? b : { said: b }, thread: c === undefined ? c : { said: c } };
                    goals(every, results).forEach((done, i) => {
                        if (!done) return;
                        able[i].add(every);
                        must(i === 0 ? a === true : i === 1 ? c === false : b === true && c === false, `判断错误也完成了第 ${i + 1} 个任务`);
                    });
                }
    must(able.map(s => [...s].join()).join('|') === '2,3,4,5,6,7,8,9,10,11|5|3,4,5', `能完成任务的间隔是 ${able.map(s => [...s].join()).join('|')}`);

    // Somebody who sets everything by chance, twenty runs long, rarely gets through.
    const r = rand(11);
    let all = 0;
    for (let n = 0; n < 2000; n++) {
        const met = [false, false, false];
        let every = 8;
        let results: Results = {};
        for (let i = 0; i < 20; i++) {
            if (r() < 0.5) {
                every = oneOf(r, EVERY);
                results = {};
            }
            results = { ...results, [oneOf(r, KINDS)]: { said: r() < 0.5 } };
            goals(every, results).forEach((done, g) => (met[g] ||= done));
        }
        if (met.every(Boolean)) all++;
    }
    must(all / 2000 < 0.15, `乱点二十次有 ${all / 20}% 完成全部任务`);
}
