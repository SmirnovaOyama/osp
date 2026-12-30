import type { Must } from '../../../../scripts/learn.ts';
import { SPACE, deck } from './be-cpu.sim.ts';

export default function check(must: Must) {
    const RIGHT = /^(OUT|SET|CLI|HLT|MOV MODE)/;
    for (let seed = 1; seed <= 40; seed++)
        for (let round = 0; round < 5; round++) {
            const cards = deck(seed, round);
            must(cards.length === 10 && cards.filter(c => c.stop).length === 4, '每十条指令中应当有四条需要拦截');
            for (const c of cards) {
                // Worked out again from the words of the instruction alone.
                const at = c.code.match(/\d{2,}/)?.[0];
                const far = /^(LOAD|STORE|JMP)/.test(c.code) && (Number(at) < SPACE[0] || Number(at) >= SPACE[1]);
                must(c.stop === (c.mode === 1 && (RIGHT.test(c.code) || far)), `${c.mode ? '用户态' : '内核态'} ${c.code} 的判断结果有误`);
            }
        }
}
