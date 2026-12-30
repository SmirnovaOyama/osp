import type { Must } from '../../../../scripts/learn.ts';
import { rand } from '../../kit/rand.ts';
import { HANDLERS, PROGRAMS, alter, altered, answer, back, knock, look, mend, save, start, tick, type State } from './vectors.sim.ts';

const settle = (s: State) => {
    for (let n = 0; n < 20 && ['run', 'end', 'dead'].includes(s.phase); n++) s = tick(s);
    return s;
};
/** One interrupt from beginning to end, `off` lines away from where it should come back to. */
const round = (s: State, dev: number, off = 0) => {
    const at = s.next + off;
    let t = back(look(save(knock(s, dev), at), dev), at);
    while (t.phase === 'run') t = tick(t);
    return t;
};

export default function check(must: Must) {
    must(PROGRAMS.map(answer).join() === '15,13,12', `三个程序应当印出 15、13、12，实际得到 ${PROGRAMS.map(answer)}`);
    let s = start();
    for (const dev of [0, 1, 2]) {
        const t = round(s, dev);
        must(t.tone === 'good' && t.r === 15 && t.ok[dev], `${HANDLERS[dev].name}中断的处理没有错误，提示却是：${t.said}`);
        s = settle(t);
    }
    must(s.ok.every(Boolean) && s.got.keys === 'a' && s.got.packets === 1 && s.got.ticks === 1, '三种中断应当各处理一次');
    let u = s;
    for (const p of PROGRAMS) {
        for (let n = 0; n < 30; n++) {
            for (let at = 0; at < 7; at++) {
                const t = round(u, 0, at - u.next);
                // Every line adds something or halves it, so the sum is only right from the right line or from the first.
                must((t.r === answer(p)) === (at === u.next || at === 0), `程序${p.name}从第 ${at} 条指令继续执行，印出 ${t.r}`);
                must((t.tone === 'good') === (at === u.next), `CPU 从第 ${at} 条指令继续执行：${t.said}`);
            }
            u = settle(round(u, 0));
        }
        u = settle(look(knock(u, 3), 3));
    }
    const wrong = look(knock(s, 3), 1);
    must(wrong.phase === 'look' && !wrong.stopped, '除以零转入了错误的处理程序，应当再次出错');
    const dead = look(wrong, 3);
    must(dead.stopped && dead.phase === 'dead' && settle(dead).prog !== s.prog, '除以零的处理程序应当终止当前程序，CPU 应当执行下一个程序');
    const led = look(save(knock(alter(s, 0), 0), s.next), 0);
    must(led.misled && led.to === 1 && led.got.bad === 1 && led.got.keys === s.got.keys, '键盘的向量改为网卡处理程序的入口之后，字符应当被误作损坏的数据包');
    let mended = back(mend(led), s.next);
    while (mended.phase === 'run') mended = tick(mended);
    must(mended.tone === 'bad' && mended.said.includes('没有得到处理'), `字符已经丢失，读者再复原向量表，中断也不应当算作得到处理：${mended.said}`);

    const r = rand(5);
    const any = (n: number) => Math.floor(r() * n);
    for (let n = 0; n < 6000; n++) {
        s = [() => knock(s, any(4)), () => save(s, any(7)), () => look(s, any(4)), () => back(s, any(7)), () => tick(s), () => (r() < 0.1 ? alter(s, any(4)) : r() < 0.1 ? mend(s) : s)][any(6)]();
        must(Number.isFinite(s.r) && s.pc >= 0 && s.pc < 7, `CPU 到达了不存在的指令：${s.phase} ${s.pc}`);
        must(s.phase !== 'idle' || (s.pc >= 1 && s.pc <= 4 && s.to === undefined), '等待中断期间，CPU 应当处于程序的中间位置');
    }
    must(!altered(mend(s)), '向量表复原之后，每一项都应当指向与它对应的处理程序');
}
