import type { Must } from '../../../../scripts/learn.ts';
import keys from './one-printer.key.ts';
import { back, front, LEVELS, mixed, most, pins, spell, START, unspell, type Link } from './one-printer.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const run = (level: number, links: readonly Link[]) => (level < 2 ? front(level, links) : back(links));
    const says = (level: number, text: string) => run(level, unspell(text)).says;
    const won = (level: number, text: string) => run(level, unspell(text)).won;

    /* the answers shown to whoever asks, read as the lab reads them, and what they say would come of a wire left out */
    const shown = (level: number, without?: string) =>
        run(level, unspell(keys[level].lay[String(level)]).filter(l => pins(level, 'in').includes(l.to) && pins(level, 'out').includes(l.from) && spell([l]) !== without));
    is('答案', keys.map((_, i) => shown(i).won), [true, true, true]);
    is('解析：只有进程甲申请锁', shown(0, 'b.ask>lock.take').says, '进程甲占用着锁，进程乙没有申请锁便送出文字，两份文档因此混杂。');
    is('解析：进程甲不释放锁', shown(0, 'a.done>lock.free').says, '进程甲已经写完，锁却没有被释放，进程乙因此永远等待。');

    /* one lock between the two */
    const ASK = 'a.ask>lock.take b.ask>lock.take';
    const ONE = `${START[0]} ${ASK} a.done>lock.free b.done>lock.free`;
    is('第一关的解法', won(0, ONE), true);
    is('直接输出', says(0, START[0]), '同一张纸上依次印着「关关雎鸠」「蒹葭苍苍」「在河之洲」「白露为霜」，两份文档互相混杂。');
    is('只有一方申请', says(0, `${START[0]} a.ask>lock.take a.done>lock.free`), '进程甲占用着锁，进程乙没有申请锁便送出文字，两份文档因此混杂。');
    is('没有释放', says(0, `${START[0]} ${ASK}`), '进程甲已经写完，锁却没有被释放，进程乙因此永远等待。');

    /* files, a queue, and one process that prints */
    const FILES = 'a.text>f1.in b.text>f2.in';
    const PRINT = 'f1.out>w1.read f2.out>w1.read queue.out>w1.take w1.out>p1.in';
    const TWO = `${FILES} a.done>queue.in b.done>queue.in ${PRINT}`;
    is('第二关的解法', [won(1, TWO), won(1, TWO.replace(FILES, 'a.text>f2.in b.text>f1.in'))], [true, true]);
    is('上一关的线路', says(1, ONE), '进程甲停在第 2 行，仍然占用着锁。打印机空闲，进程乙却只能等待。');
    is('写文件时仍然申请锁', says(1, `${TWO} ${ASK}`), '进程甲停在第 2 行，仍然占用着锁。打印机空闲，进程乙却只能等待。');
    is('写完之前发出请求', says(1, `${FILES} a.ask>queue.in b.ask>queue.in ${PRINT}`), '纸上只有进程甲的 2 行文字。打印进程读取文件时，进程甲尚未写完。');
    is('共用一个文件', says(1, TWO.replace('b.text>f2.in', 'b.text>f1.in')), '两个进程写入同一个文件，内容在磁盘上已经混杂，打印进程只能照原样印出。');
    is('没有队列', says(1, `${FILES} a.done>w1.take b.done>w1.take ${PRINT.replace('queue.out>w1.take ', '')}`), '进程乙发出请求时，打印进程正在打印另一份文档。没有部件记下这个请求，它因此丢失。');
    is('没有请求', says(1, `${FILES} ${PRINT}`), '进程乙写完了文件二，却没有进程得知此事，文件一直留在磁盘上。');

    /* two that print, and a printer that breaks down */
    const DATA = 'queue.out>w1.take queue.out>w2.take disk.text>w1.read disk.text>w2.read w1.out>p1.in w2.out>p2.in';
    const FAIL = 'p1.fail>queue.in p2.fail>queue.in';
    const DONE = 'p1.done>disk.drop p2.done>disk.drop';
    const THREE = `${DATA} ${FAIL} ${DONE}`;
    is('第三关的解法', [won(2, THREE), won(2, THREE.replace('w1.out>p1.in w2.out>p2.in', 'w1.out>p2.in w2.out>p1.in'))], [true, true]);
    is('只有一个打印进程', says(2, START[2]), '打印机一损坏之后，队列中仍有请求，却没有打印进程取走它们。');
    is('没有接故障', says(2, `${DATA} ${DONE}`), '打印机一只印出文档甲的 2 行便告损坏。它的请求已经离开队列，因此没有进程重印它。');
    is('没有删除', says(2, `${DATA} ${FAIL}`), '磁盘只能容纳 2 份文档。印完的文件没有删除，文档丙因此无处存放。');
    is('读完便删除', says(2, `${DATA} ${FAIL} w1.got>disk.drop w2.got>disk.drop`), '打印进程刚刚读完文档甲，磁盘便删除了它。打印机一损坏之后，文档甲无从重印。');
    is('取出便删除', says(2, `${DATA} ${FAIL} queue.out>disk.drop`), '请求一离开队列，磁盘便删除了文档甲，打印进程一没有内容可读。');
    is('印完又排队', says(2, `${DATA} ${FAIL} p1.done>queue.in p2.done>queue.in`), '「印完」信号使文档乙再次进入队列，它因此印出两份。');
    is('读完便删除，印完又排队', says(2, `${DATA} w2.got>disk.drop p2.done>queue.in`), '磁盘已经删除文档乙，队列却再次送出它的请求。');
    is('信号与文字接错', [says(1, 'a.text>w1.take b.text>p1.in'), says(2, `${DATA} w2.got>w1.read`)], ['打印进程的「取」只接收信号，却收到了文字「关关雎鸠」。', '打印进程一的「读」只接收文字，却收到了「读完」信号。']);
    for (const w of [...FAIL.split(' '), ...DONE.split(' ')]) is(`缺少 ${w}`, won(2, THREE.replace(w, '')), false);

    /* what a winner's film ends with: every document once, and whole */
    for (const [level, text] of [ONE, TWO, THREE].entries()) {
        const { frames } = run(level, unspell(text));
        const whole = frames[frames.length - 1].s.sheets.filter(x => x.out === 'whole');
        is(`第 ${level + 1} 关印出的纸`, [whole.length, whole.some(mixed), new Set(whole.map(x => x.lines[0].d)).size], level < 2 ? [2, false, 2] : [3, false, 3]);
        must(frames.length <= 34, `执行过长：${frames.length} 帧`);
    }

    /* anything at all */
    const outs0 = pins(0, 'out');
    const every = (i: number, so: Link[]): Link[][] => (i === outs0.length ? [so] : [undefined, ...pins(0, 'in')].flatMap(to => every(i + 1, to ? [...so, { from: outs0[i], to }] : so)));
    const all = every(0, []);
    is('第一关随意接线', [all.length, all.filter(l => front(0, l).won).map(spell)], [4096, [spell(all.find(l => l.length === 6 && unspell(ONE).every(x => l.some(y => y.from === x.from && y.to === x.to)))!)]]);
    let seed = 17;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const luck = [1, 2].map(level => {
        const [ins, outs] = [pins(level, 'in'), pins(level, 'out')];
        let n = 0;
        for (let t = 0; t < 3000; t++) {
            const links: Link[] = [];
            for (const from of outs)
                for (let k = 0; k < (most(level, from) > 1 ? 2 : 1); k++) {
                    const to = ins[Math.floor(next() * ins.length)];
                    if (from.split('.')[0] === to.split('.')[0] || links.some(l => l.from === from && l.to === to)) continue;
                    if (links.filter(l => l.to === to).length < most(level, to)) links.push({ from, to });
                }
            const r = run(level, links);
            if (r.won) n++;
            must(r.frames.length <= 60 && r.says.length <= 57, `执行过长或者说明过长：${r.frames.length} 帧，${r.says}`);
        }
        return n;
    });
    is('随意接线过关的次数', luck, [0, 0]);
    /* the right wires with one of them moved */
    for (const [level, text] of [ONE, TWO, THREE].entries())
        for (const l of unspell(text))
            for (const to of pins(level, 'in')) {
                const r = run(level, unspell(text).map(x => (x.from === l.from && x.to === l.to ? { ...x, to } : x)));
                must(r.says.length <= 57, `说明过长：${r.says}`);
            }
    for (const l of LEVELS) for (const x of [l.learnt, ...l.hints]) must(x.length <= 57, `文字过长：${x}`);
}
