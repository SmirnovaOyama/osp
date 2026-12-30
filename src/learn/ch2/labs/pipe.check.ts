import type { Must } from '../../../../scripts/learn.ts';
import { ROOM, WORDS, act, asked, can, open, over, type Op, type Pipe } from './pipe.sim.ts';

const text = (list: readonly { ch: string }[]) => list.map(b => b.ch).join('');
const play = (...ops: (Op | number)[]) => ops.reduce<Pipe>((p, op) => act(p, typeof op === 'number' ? 'read' : op, typeof op === 'number' ? op : 0).pipe, open());

/** The same rules one byte at a time: whoever can move does, until nobody can. */
function slowly(p: Pipe, op: Op, n: number) {
    let [size, hand, openW, openR] = [p.bytes.length, p.writer === 'block' || op === 'write' ? p.hand.length : 0, p.openW, p.openR];
    let want = p.reader === 'block' ? p.want : op === 'read' ? n : 0;
    if (op === 'closeW') openW = false;
    if (op === 'closeR') openR = false;
    let got = 0;
    let [writer, reader] = ['run', 'run'];
    // A read brings what's there when it is served, and no more.
    const serve = () => {
        while (want && size) [want, size, got] = [want - 1, size - 1, got + 1];
        if (got) want = 0;
    };
    serve();
    while (hand && openR && size < ROOM) [hand, size] = [hand - 1, size + 1];
    if (!got) serve();
    if (hand) writer = openR ? 'block' : 'dead';
    if (want) reader = openW ? 'block' : 'end';
    return `${writer} ${reader} ${size} ${got}`;
}

export default function check(must: Must) {
    must(WORDS.every(w => w.length <= ROOM), '有的消息比管道还长');

    const full = play('write', 'write', 'write');
    must(full.writer === 'block' && text(full.bytes) === 'HELLOOSK' && text(full.hand) === 'ERNEL', '三条消息之后，写进程应当带着 ERNEL 阻塞');
    const some = act(full, 'read', 4);
    must(some.woke === 'writer' && some.pipe.writer === 'block' && text(some.pipe.bytes) === 'OOSKERNE' && text(some.pipe.hand) === 'L', '取走 4 个字节之后，写进程应当再次阻塞');
    const rest = act(full, 'read', 5);
    must(rest.woke === 'writer' && rest.pipe.writer === 'run' && text(rest.pipe.bytes) === 'OSKERNEL', '取走 5 个字节之后，写进程应当写完');
    must(act(full, 'closeR', 0).pipe.writer === 'dead', '读端关闭之后，阻塞的写进程应当终止');

    const dry = play(4);
    must(dry.reader === 'block' && act(dry, 'write', 0).woke === 'reader' && text(act(dry, 'write', 0).pipe.got[0]) === 'HELL', '读进程应当先阻塞，再取得 HELL');
    must(act(dry, 'closeW', 0).pipe.reader === 'end', '写端关闭之后，阻塞的读进程应当读到结尾');
    must(play('write', 'closeW', 6).reader === 'run' && play('write', 'closeW', 6, 1).reader === 'end', '读进程应当先读完剩余的字节，再读到结尾');
    must(play('closeR', 'write').writer === 'dead', '读端关闭之后，写进程再写入就应当终止');

    // Every way of going on for five operations, whichever message comes first.
    const wide = (s: string) => [...s].reduce((w, c) => w + (c.charCodeAt(0) < 256 ? 0.55 : 1), 0);
    const bad = new Set<string>();
    const moves: [Op, number][] = [['write', 0], ['closeW', 0], ['closeR', 0], ...[1, 2, 3, 4, 5, 6].map((n): [Op, number] => ['read', n])];
    const go = (p: Pipe, first: number, deep: number) => {
        const sent = WORDS.concat(WORDS).slice(first, p.begun).join('');
        if (sent !== text([...p.got.flat(), ...p.bytes, ...p.hand])) bad.add('字节丢失或者次序改变');
        if (p.bytes.length > ROOM) bad.add('管道超过容量');
        if (p.writer === 'block' && (p.bytes.length < ROOM || !p.hand.length)) bad.add('管道未满，写进程却阻塞');
        if (p.reader === 'block' && p.bytes.length) bad.add('管道不空，读进程却阻塞');
        if (p.writer === 'block' && p.reader === 'block') bad.add('两个进程同时阻塞');
        if (!over(p) && !moves.some(([op]) => can(p, op))) bad.add('没有结束，却没有可做的操作');
        if (!deep) return;
        for (const [op, n] of moves) {
            if (!can(p, op)) continue;
            const o = act(p, op, n);
            const brought = o.pipe.got.length > p.got.length ? o.pipe.got[o.pipe.got.length - 1].length : 0;
            if (slowly(p, op, n) !== `${o.pipe.writer} ${o.pipe.reader} ${o.pipe.bytes.length} ${brought}`) bad.add(`${op} ${n} 与逐个字节推演的结果不同`);
            if (!!o.told !== (o.pipe.writer === 'dead' || o.pipe.reader === 'end')) bad.add('对方关闭之后的结果没有记下');
            for (const s of [o.says, asked(p, op, n)]) if (wide(s) > 55) bad.add(`三行放不下：${s}`);
            go(o.pipe, first, deep - 1);
        }
    };
    WORDS.forEach((_, i) => go(open(i), i, 5));
    must(!bad.size, [...bad].slice(0, 6).join('；'));
}
