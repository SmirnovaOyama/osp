import type { Must } from '../../../../scripts/learn.ts';
import keys from './deadline.key.ts';
import { AXIS, drawn, judge, LATEST, LEVELS, pack, START, STEP, TASKS, unpack } from './deadline.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const says = (level: number, text: string) => judge(LEVELS[level], unpack(text)).says.replaceAll('\u00a0', ' ');

    /* the answers shown to whoever asks, how long each task takes in them, and in the other arrangements they speak of */
    const took = (level: number, text: string) => judge(LEVELS[level], unpack(text)).done.map((d, i) => d - unpack(text)[i]);
    is('答案', keys.map((k, i) => judge(LEVELS[i], unpack(k.lay[String(i)])).won), [true, true, true, true]);
    is('解析所说的历时', keys.map((k, i) => took(i, k.lay[String(i)])), [[55, 20, 50], [35, 55, 30], [25, 20, 60], [25, 20, 50]]);
    is('解析：急停的其他安排', [took(0, '0,0,0'), took(0, '15,0,0'), took(2, '5,5,0'), took(2, '10,0,0'), took(3, '5,0,0'), took(3, '40,0,0')].map(x => x[0]), [10, 45, 10, 20, 10, 20]);
    is('解析：测温与画面的其他安排', [took(1, '5,0,0')[1], took(1, '5,15,0')[1], took(2, '5,0,10')[2]], [20, 45, 50]);
    is('解析：急停不等待任务，或者只等待其中一个', [START, '5,0,60', '5,60,0'].map(t => took(0, t)[0]), [10, 25, 35]);

    is('CPU 的繁忙时间', TASKS.reduce((n, x) => n + x.need, 0) / AXIS, 0.4);
    is('开始时没有任务等待', LEVELS.map(l => judge(l, unpack(START)).spans.length), [3, 3, 3, 3]);
    is('错误的存档', ['', '0,0', '0,0,7', '0,0,95', 'a,b,c'].map(t => pack(unpack(t))), Array(5).fill(START));

    is('急停先到', says(0, '0,0,0'), '急停到达后，系统立即执行急停，急停只历时 10 ms。');
    is('急停只等待一个任务', says(0, '5,60,0'), '急停等待了画面 25 ms，共历时 35 ms，不足 50 ms。');
    is('同时到达', says(1, '0,0,0'), '急停到达后，系统立即执行急停，急停只历时 10 ms。');
    is('测温到达过晚', says(1, '5,15,0'), '急停已经误时。测温等待了画面 15 ms、急停 10 ms，共历时 45 ms，恰好按时完成。');
    is('画面被抢占', says(2, '5,5,0'), '急停到达后，系统中断画面，立即执行急停，急停只历时 10 ms。');
    is('急停晚了一格', says(2, '10,0,0'), '急停等待了测温 10 ms，共历时 20 ms，恰好按时完成。');
    is('画面没有误时', says(2, '40,35,0'), '急停已经误时。画面到达后，系统立即执行画面，画面只历时 30 ms。');
    is('急停更为紧迫', says(3, '5,40,0'), '急停的截止时间为 25 ms，早于画面的 50 ms，系统中断画面，立即执行急停，急停只历时 10 ms。');
    is('同时到达而截止时间不同', says(3, '0,20,0'), '急停的截止时间为 20 ms，早于画面的 50 ms，系统立即执行急停，急停只历时 10 ms。');
    is('截止时间相同', says(3, '30,5,0'), '急停与测温的截止时间同为 50 ms，系统先执行排列在前的急停，急停只历时 10 ms。');

    /* every way there is for them to come, against each rule told in another way */
    const times = Array.from({ length: LATEST / STEP + 1 }, (_, i) => i * STEP);
    const all = times.flatMap(a => times.flatMap(b => times.map(c => [a, b, c])));
    const n = TASKS.map(x => x.need);
    /** Without preemption: whole tasks, one after another. */
    const whole = (at: readonly number[], order: (i: number) => number) => {
        const done = [0, 0, 0];
        for (let t = 0; done.includes(0); ) {
            const here = [0, 1, 2].filter(i => !done[i] && at[i] <= t);
            if (!here.length) t = Math.min(...at.filter((_, i) => !done[i]));
            else {
                const i = here.sort((a, b) => order(a) - order(b) || a - b)[0];
                t = done[i] = t + n[i];
            }
        }
        return done;
    };
    const solved = LEVELS.map((l, k) => {
        let words = 0;
        let bad = 0;
        const won = new Set<string>();
        for (const at of all) {
            const r = judge(l, at);
            words = Math.max(words, r.says.length);
            const dues = r.says.match(/截止时间为 (\d+).*早于..的 (\d+)/);
            if (dues && Number(dues[1]) >= Number(dues[2])) bad++;
            const work = [0, 1, 2].map(i => r.spans.filter(s => s.i === i).reduce((x, s) => x + s.to - s.from, 0));
            if (r.end > AXIS || work.join() !== n.join() || r.spans.some((s, j) => s.from < at[s.i] || (j && s.from < r.spans[j - 1].to))) bad++;
            if (k < 2 && whole(at, i => at[i] + (k && i === 2 ? 1000 : 0)).join() !== r.done.join()) bad++;
            // Under preemption the hard ones don't notice the frame at all.
            if (k === 2 && whole([at[0], at[1], 500], i => at[i] ?? 500).slice(0, 2).join() !== r.done.slice(0, 2).join()) bad++;
            // The earliest deadline first is only ever late when there's more work than time for it.
            if (k === 3) {
                const due = at.map((a, i) => a + TASKS[i].limit);
                const over = at.some(s => due.some(d => d > s && at.reduce((x, a, i) => x + (a >= s && due[i] <= d ? n[i] : 0), 0) > d - s));
                if (over !== r.done.some((d, i) => d > due[i])) bad++;
            }
            for (let now = 0; now <= r.end; now += STEP)
                for (const i of [0, 1, 2]) {
                    const p = drawn(i, at, r, now);
                    if (p.reduce((x, s) => x + s.to - s.from, 0) !== n[i] || p.some(s => s.to < s.from || (!s.past && s.to === s.from) || s.to > AXIS)) bad++;
                    if (now === r.end && p.some(s => s.late) !== r.done[i] - at[i] > TASKS[i].limit) bad++;
                }
            if (r.won) won.add(pack(at));
        }
        is(`第 ${k + 1} 关的执行`, bad, 0);
        must(words <= 57 && [l.learnt, ...l.hints].every(x => x.length <= 57), `第 ${k + 1} 关的说明长 ${words} 字`);
        must(won.size / all.length < 0.02, `第 ${k + 1} 关的随机过关率为 ${won.size / all.length}`);
        must(!won.has(START), `第 ${k + 1} 关开始时已经完成`);
        return won;
    });
    is('各关的解法', solved.map(w => [...w].filter(t => t.split(',').includes('0'))), [
        ['5,0,0', '10,0,0', '10,0,5', '10,5,0'],
        ['5,5,0', '5,10,0', '10,10,0'],
        ['5,0,0', '5,0,5', '10,5,0', '15,10,0', '20,15,0', '25,20,0', '30,25,0'],
        ['30,0,0', '35,0,0', '35,0,5', '35,5,0', '35,10,0'],
    ]);
    solved.slice(1).forEach((w, k) => is(`第 ${k + 1} 关的解法进入第 ${k + 2} 关`, [...w].filter(t => solved[k].has(t)), []));
}
