import type { Must } from '../../../../scripts/learn.ts';
import { rand } from '../../kit/rand.ts';
import { ALL, amiss, best, differ, first, follow, get, happen, hunt, judge, lost, missing, next, set, stateBy, type At, type Happening, type Mode, type Pointers } from './pcb-queues.sim.ts';

const orders = <T>(list: readonly T[]): T[][] => (list.length ? list.flatMap((x, i) => orders(list.filter((_, j) => j !== i)).map(o => [x, ...o])) : [[]]);
/** The ways of making the changes one by one that never lose anybody. */
const safe = (h: Happening) =>
    orders(differ(h.start.ptr, h.goal)).filter(way => {
        let p = h.start.ptr;
        return way.every(at => !lost((p = set(p, at, get(h.goal, at))), h.who).length);
    });

export default function check(must: Must) {
    // Every set of PCBs that can have been seen: the fewest that prove the right one.
    const LEAST: Record<Mode, number> = { table: 9, chain: 1, index: 3 };
    for (const mode of ['table', 'chain', 'index'] as const)
        for (let seed = 1; seed <= 25; seed++) {
            const h = hunt(mode, rand(seed));
            const right = [...h.lists.ready].sort((a, b) => h.prio[b] - h.prio[a])[0];
            must(best(h) === right && Object.values(h.lists).flat().sort().join() === ALL.join(), `${mode} ${seed}：数据不对`);
            must(ALL.some(i => !h.lists.ready.includes(i) && h.prio[i] > h.prio[right]), `${mode} ${seed}：只看优先级就能选对`);
            let least = 99;
            for (let bits = 1; bits < 512; bits++) {
                const seen = ALL.filter(i => bits & (1 << (i - 1)));
                for (const pick of seen) {
                    const { is } = judge(h, seen, pick);
                    if (is === 'right') {
                        must(pick === right, `${mode} ${seed}：把 ${pick} 判成了正确`);
                        least = Math.min(least, seen.length);
                    }
                    must(!(is === 'wrong' && pick === right), `${mode} ${seed}：正确的 ${pick} 被判错`);
                }
            }
            must(least === LEAST[mode], `${mode} ${seed}：最少查看 ${least} 个`);
        }

    // The one everybody learns: out of the queue it leaves, then on to the next, then in.
    for (let seed = 1; seed <= 40; seed++) {
        const h = first(rand(seed));
        const { prio, ptr } = h.start;
        const after = prio[2] > prio[4] ? 1 : 4;
        must(h.kind === 'io' && h.who === 2 && differ(ptr, h.goal).length === 3, `第一个事件不对：${seed}`);
        must(h.goal.head.block === 3 && h.goal.link[after] === 2 && h.goal.link[2] === ptr.link[after], `第一个事件的结果不对：${seed}`);
        must(safe(h).map(String).join('|') === ['block', 2, after].join(), `第一个事件应当只有一种次序：${safe(h).join('|')}`);
    }

    // The same events on plain lists must come to the same queues.
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
        const r = rand(seed);
        let h = first(r);
        for (let n = 0; n < 40; n++) {
            const { prio, ptr } = h.start;
            const q = (p: Pointers) => ({ ready: follow(p, p.head.ready), block: follow(p, p.head.block), run: follow(p, p.head.run), free: follow(p, p.head.free) });
            const lists = q(ptr);
            const who = { io: lists.block, slice: lists.run, pick: lists.ready, ask: lists.run, new: lists.free }[h.kind].shift()!;
            if (h.kind === 'pick') lists.run.push(who);
            else if (h.kind === 'ask') lists.block.push(who);
            else lists.ready = [...lists.ready, who].sort((a, b) => prio[b] - prio[a]);
            must(who === h.who && JSON.stringify(q(h.goal)) === JSON.stringify(lists), `${h.kind} 之后的队列不对`);
            must(!lost(h.goal, 0).length && follow(h.goal, h.goal.head.run).length <= 1, `${h.kind} 之后有 PCB 丢失`);
            const busy = ALL.filter(i => stateBy(h.goal, i) !== 'free').map(i => prio[i]);
            must(new Set(busy).size === busy.length && !busy.includes(0), '优先级重复，或者没有优先级');
            must(safe(h).length > 0, `${h.kind} 没有稳妥的次序`);
            seen.add(h.kind);
            // Any single change: whoever it loses includes the one it led to, and the rest are told why.
            for (const at of ['ready', 'block', 'run', 'free', ...ALL] as At[])
                for (const to of [0, ...ALL]) {
                    if (to === get(ptr, at)) continue;
                    const gone = lost(set(ptr, at, to), h.who);
                    if (gone.length) {
                        must(gone.includes(get(ptr, at)), `${at} 指向 ${to}，丢失的却不是原来的目标`);
                        must(missing(h, gone, at, get(ptr, at)).includes('过早') === differ(ptr, h.goal).includes(at), `${at} 指向 ${to}，丢失的原因说得不对`);
                    } else if (to !== get(h.goal, at)) must(!/undefined|PCB\s0|NaN/.test(amiss(h, at, to)), `说不清：${amiss(h, at, to)}`);
                }
            h = next(h, r);
        }
    }
    must(seen.size === 5, `只出现了 ${[...seen].join('、')}`);
    // With the CPU idle someone is put on it, and its link is emptied.
    const idle = happen({ ptr: { head: { ready: 1, block: 0, run: 0, free: 0 }, link: [0, 2, 0, 0, 0, 0, 0, 0, 0, 0] }, prio: [0, 9, 8, 0, 0, 0, 0, 0, 0, 0] }, 'pick');
    must(idle.goal.head.run === 1 && idle.goal.head.ready === 2 && idle.goal.link[1] === 0, '进程调度的结果不对');
}
