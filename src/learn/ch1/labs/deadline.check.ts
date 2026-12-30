import type { Must } from '../../../../scripts/learn.ts';
import { between, oneOf, rand } from '../../kit/rand.ts';
import { END, TASKS, fcfs, follow, latest, missed, play, toll, type Move, type Task } from './deadline.sim.ts';

export default function check(must: Must) {
    must(TASKS.every(x => [x.at, x.need, x.by].every(t => t % 5 === 0) && x.at <= latest(x)) && END <= 150, `任务的时间应当是 5 ms 的倍数，并且不超过 150 ms：${END}`);
    const [one, two] = TASKS.filter(x => x.name === '读炉温');
    must(two.at - one.at === 50 && two.by - one.by === 50 && one.need === two.need && one.by <= two.at, '读炉温的任务应当每 50 ms 到达一次');

    const first = fcfs(TASKS);
    must(toll(TASKS, first).join() === '1,0' && missed(TASKS, play(TASKS, first).runs, END).map(i => TASKS[i].name).join() === '急停', `先来先服务算法误时的任务数是 ${toll(TASKS, first)}`);
    must(toll(TASKS, follow(TASKS, x => x.at - (x.name === '查余票' ? 1 : 0)))[0] > 0, '同时到达的任务交换次序之后，先来先服务算法仍应当使硬实时任务误时');
    for (const [name, rank] of [['先到达的', (x: Task) => x.at], ['先到期的', (x: Task) => x.by]] as const) {
        const [hard, soft] = toll(TASKS, follow(TASKS, x => (x.hard ? 0 : 1000) + rank(x)));
        must(hard === 0 && soft === 2, `硬实时任务始终优先（${name}在前）时，误时的硬实时任务有 ${hard} 个，软实时任务有 ${soft} 个`);
    }
    must(toll(TASKS, follow(TASKS, x => x.by))[0] > 0, '最早截止时间优先算法不应当得到最好的结果');

    // Every way to do it, with the chance of getting there by picking blindly.
    let [clean, best, hard] = [0, 0, 0];
    const given = new Set<string>();
    const walk = (moves: Move[], chance: number, waits: boolean) => {
        const p = play(TASKS, moves);
        if (!p.over) {
            const next: Move[] = waits && p.next !== undefined ? [...p.ready, 'wait'] : p.ready;
            return next.forEach(m => walk([...moves, m], chance / next.length, waits));
        }
        const [h, s] = toll(TASKS, moves);
        if (h + s === 0) clean++;
        if (h === 0) hard += chance;
        if (h === 0 && s === 1) {
            best += chance;
            missed(TASKS, p.runs, END + 1).forEach(i => given.add(TASKS[i].name));
        }
    };
    for (const waits of [true, false]) {
        [best, hard] = [0, 0];
        walk([], 1, waits);
        must(clean === 0, `有 ${clean} 种次序使全部任务按时完成`);
        must(best > 0 && best < 0.05, `随机选择任务${waits ? '并允许等待' : ''}时，达到最好结果的概率是 ${best}`);
        must(hard < 0.15, `随机选择任务${waits ? '并允许等待' : ''}时，硬实时任务全部按时完成的概率是 ${hard}`);
    }
    must(given.size === 3, `最好的次序所放弃的任务是 ${[...given]}`);

    const r = rand(11);
    for (let n = 0; n < 200; n++) {
        const all = Array.from({ length: between(r, 1, 7) }, (_, i): Task => {
            const [at, need] = [between(r, 0, 20) * 5, between(r, 1, 6) * 5];
            return { name: `${i}`, hard: r() < 0.5, at, need, by: at + need + between(r, 0, 8) * 5, harm: '' };
        });
        const moves: Move[] = [];
        let p = play(all, moves);
        while (!p.over) {
            moves.push(p.next !== undefined && r() < 0.2 ? 'wait' : oneOf(r, p.ready));
            p = play(all, moves);
        }
        const ok = p.runs.every((x, k) => x.from >= all[x.i].at && x.to <= all[x.i].by && (!k || x.from >= p.runs[k - 1].to));
        must(ok, `有的任务在到达之前执行、在误时之后执行，或者与其他任务同时执行：${JSON.stringify(p.runs)}`);
        must(p.runs.length + missed(all, p.runs, Infinity).length === all.length, '有的任务既没有执行，也没有误时');
    }
}
