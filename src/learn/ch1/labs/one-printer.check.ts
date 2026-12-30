import type { Must } from '../../../../scripts/learn.ts';
import { rand } from '../../kit/rand.ts';
import { PAGE, doing, mixed, over, press, readable, serve, sheets, start, type State, type Way } from './one-printer.sim.ts';

const go = (way: Way, steps: string) => [...steps].reduce<State>((s, c) => (c === '丙' ? serve(s) : press(s, c === '甲' ? 0 : 1)), start(way));

export default function check(must: Must) {
    const torn = go('bare', '甲乙乙乙甲甲甲乙');
    must(over(torn) && readable(torn) === 0 && torn.said.includes('在河之洲，窈窕淑女，君子好逑，在水一方'), `两个进程交错打印时，两张纸都应当无法阅读：${torn.said}`);
    must(readable(go('bare', '甲甲甲甲乙乙乙乙')) === 2, '一个进程打印完毕之后另一个进程才开始打印，两份文档都应当完整');
    const lock = go('lock', '甲乙甲甲甲甲甲乙乙乙乙乙');
    must(over(lock) && readable(lock) === 2 && lock.waited.join() === '0,5', `进程乙应当等待 5 步，实际得到 ${lock.waited}`);
    const alone = go('lock', '甲甲甲甲甲甲乙乙乙乙乙乙');
    must(over(alone) && alone.waited.join() === '0,0', '两个进程先后使用打印机时，双方都不应当等待');
    const spool = go('spool', '甲乙甲乙甲乙甲乙丙丙丙丙丙丙丙丙');
    must(over(spool) && readable(spool) === 2 && spool.together && !spool.waited.some(Boolean), '文档先存入磁盘时，两份文档都应当完整，双方都不应当等待');
    must(!go('spool', '甲甲甲甲丙丙丙丙乙乙乙乙丙丙丙丙').together, '一份文档全部印完之后另一个进程才开始写入，不应当判为同时推进');

    const r = rand(13);
    for (const way of ['bare', 'lock', 'spool'] as const)
        for (let t = 0; t < 300; t++) {
            let s = start(way);
            for (let n = 0; !over(s) && n < 400; n++) {
                const who = r() < 0.5 ? 0 : 1;
                if (way === 'spool' && r() < 0.4) s = serve(s);
                else {
                    must(way === 'lock' || doing(s, who) !== 'wait', '只有采用先申请的方式时，进程才会等待');
                    s = press(s, who);
                }
                must(s.outside === undefined || s.holder === 1 - s.outside, '有进程正在等待时，打印机应当由另一个进程占用');
            }
            must(over(s), `${way} 方式没有完成打印`);
            const by = [0, 1].map(who => s.printed.filter(l => l.who === who).map(l => l.n).join(''));
            must(by.every(x => x === '0123') && sheets(s).every(x => x.length === PAGE), '每一行都应当只打印一次，次序应当保持不变');
            must(way === 'bare' ? readable(s) === (sheets(s).some(mixed) ? 0 : 2) : readable(s) === 2, `${way} 方式的打印结果有误`);
        }
}
