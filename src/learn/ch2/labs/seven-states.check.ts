import type { Must } from '../../../../scripts/learn.ts';
import { rand } from '../../kit/rand.ts';
import { MOVES, STATES, STAYS, fewest, key, next, type State } from './seven-states.sim.ts';

export default function check(must: Must) {
    must(MOVES.length === 13 && new Set(MOVES.map(key)).size === 13, `该有 13 支箭头，现在 ${MOVES.length}`);
    // Nothing gets the CPU but by being ready and not held; nothing held waits its turn.
    must(MOVES.filter(m => m.to === 'run').map(m => m.from).join() === 'ready', '只有活动就绪能上 CPU');
    must(MOVES.filter(m => m.name === '挂起').every(m => m.to.endsWith('S') && !m.from.endsWith('S')) && MOVES.filter(m => m.name === '激活').every(m => m.from.endsWith('S') && !m.to.endsWith('S')), '挂起、激活的方向不对');
    must(!MOVES.some(m => m.from === 'end') && !MOVES.some(m => m.to === 'new'), '终止以后又活了');
    must(STAYS.every(m => m.from === m.to), '不动的动了');
    const way = fewest();
    must(way.length - 1 === 8, `走遍七个状态最少 ${way.length - 1} 步`);
    // The same words must not lead two ways from one place.
    for (const s of STATES) {
        const said = [...MOVES, ...STAYS].filter(m => m.from === s).flatMap(m => m.says);
        must(new Set(said).size === said.length, `${s} 有两件事说法一样`);
    }
    const long: number[] = [];
    for (let seed = 1; seed <= 60; seed++) {
        const r = rand(seed);
        const drawn = new Set<string>();
        let at: State | null = null;
        let steps = 0;
        for (; drawn.size < 13 && steps < 400; steps++) {
            const { move, say } = next(at, drawn, r);
            must(at === null || move.from === at, '事情发生在别处');
            must(move.says.includes(say) || at === null, '话和事对不上');
            if (move.from !== move.to && move.name) drawn.add(key(move));
            at = move.to;
        }
        must(drawn.size === 13, `种子 ${seed} 走了 ${steps} 步，只画出 ${drawn.size} 支`);
        long.push(steps);
    }
    long.sort((a, b) => a - b);
    must(long[30] < 40 && long[59] < 80, `画全一张图，一半要 ${long[30]} 步，最多 ${long[59]} 步`);
}
