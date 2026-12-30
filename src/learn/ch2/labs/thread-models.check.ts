import type { Must } from '../../../../scripts/learn.ts';
import { FIRST, LONG, SHORT, THREADS, able, begin, byTurns, choose, idle, least, loadOf, now, reading, stopped, together, wentOn, type Load, type World } from './thread-models.sim.ts';

/** Idle ms counted another way: only who is ready and who reads until when. */
function idleAgain(ksts: number, load: Load): number {
    let line = [...THREADS];
    const until = new Map<number, number>();
    const done = [0, 0, 0, 0];
    let lost = 0;
    for (let t = 0; t < LONG; t++) {
        const who = until.size < ksts ? line.shift() : undefined;
        if (who === undefined) lost++;
        else done[who]++;
        for (const [i, end] of [...until]) if (end === t + 1) (until.delete(i), (line = [...line, i]));
        const job = who === undefined ? null : load[who];
        if (who === undefined) continue;
        if (job && done[who] % job.run === 0) until.set(who, t + 1 + job.read);
        else line.push(who);
    }
    return lost;
}

export default function check(must: Must) {
    const lost = [1, 2, 3, 4].map(k => idle(byTurns(k, FIRST)[LONG]));
    must(lost[0] > 0 && lost[1] > 0 && !lost[2] && !lost[3] && least(FIRST) === 3, `1 到 4 个内核线程，CPU 空闲 ${lost}`);
    must(together(FIRST) === 2, '固定负载同时读盘的应当最多两个');

    // Every load that can be asked.
    for (let mask = 1; mask < 15; mask++)
        for (const run of [1, 2])
            for (let read = 1; read <= 6; read++) {
                const load = THREADS.map(i => (mask & (1 << i) ? { run, read } : null));
                const name = `${mask} 计算 ${run} 读取 ${read}`;
                const idles = [1, 2, 3, 4].map(k => idle(byTurns(k, load)[LONG]));
                must(idles.every((n, i) => n === idleAgain(i + 1, load)), `${name}：两种算法不一致`);
                must(least(load) === together(load) + 1, `${name}：最少的数目不是同时读盘的数目加一`);
                must(idles.every((n, i) => n > 0 === i + 1 < least(load)), `${name}：超过最少的数目仍有空闲`);
            }
    const asked = [0, 0, 0, 0, 0];
    for (let n = 1; n <= 600; n++) asked[least(loadOf(n, 5))]++;
    must(!asked[1] && [2, 3, 4].every(k => asked[k] > 150), `各种答案出现的次数是 ${asked}`);
    must(loadOf(0, 9) === FIRST, '第一组应当固定');

    // Every way the reader can choose, to the fifth choice.
    for (const ksts of [1, 2, 4]) {
        let [met, missed] = [0, 0];
        const go = (w: World, deep: number) => {
            const held = reading(w).map(r => r.kst);
            must(held.length <= ksts && new Set(held).size === held.length && held.every(k => k < ksts), `${ksts} 个内核线程：一个内核线程被两个线程占用`);
            must(w.queue.length + held.length === THREADS.length, `${ksts} 个内核线程：有线程不知去向`);
            must(!(ksts === 4 && !able(w).length), '一对一时不应当全部阻塞');
            must(ksts > 1 ? !stopped(w) : !wentOn(w), '任务算错了模型');
            if (stopped(w) || wentOn(w)) met++;
            else missed++;
            if (!deep || now(w) >= SHORT) return;
            for (const who of [undefined, ...THREADS]) {
                const can = able(w);
                const { next, verdict } = choose(w, who);
                must((verdict === 'runs' || verdict === 'idles') === (who === undefined ? !can.length : can.includes(who)), '判断有误');
                must(now(next) > now(w) && now(next) <= SHORT, '时间没有前进');
                go(next, deep - 1);
            }
        };
        go(begin(ksts), 5);
        must(met > 0 && missed > met, `${ksts} 个内核线程：任务 ${met} 种走法完成，${missed} 种没有`);
    }
    const one = choose(choose(begin(1), 0).next);
    must(now(one.next) === 5 && stopped(one.next), '多对一：T1 读盘 4 ms，CPU 应当空闲到第 5 ms');
    must(choose(choose(begin(1), 0).next, 2).verdict === 'stuck', '多对一：T1 读盘时 T3 不能执行');
}
