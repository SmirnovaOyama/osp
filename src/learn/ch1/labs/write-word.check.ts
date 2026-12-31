import type { Must } from '../../../../scripts/learn.ts';
import keys from './write-word.key.ts';
import { HINTS, KNOWN_SAVE, LEARNT, SAVE, WRITE, judge } from './write-word.sim.ts';

/** How wide it is set, in Chinese characters. */
const wide = (t: string) => [...t.replace(/`/g, '')].reduce((sum, c) => sum + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0);

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const tried = (level: number, code: string, save?: string) => {
        const r = judge(level, code, save);
        must(wide(r.says) <= 57 && r.frames.length <= 90 && r.frames.length > 0, `关 ${level + 1}：说明过长，或者帧数不当（${r.frames.length}）：${r.says}`);
        return r;
    };
    for (const t of [...LEARNT, ...HINTS.flat()]) must(wide(t) <= 57, `文字过长：${t}`);

    const WAIT = 'while (status());';
    const write = (t: string, s: string) => `${WAIT}\nseek(${t});\n${WAIT}\nsector(${s});\ndata(c);\ngo();`;
    /** Asks and doesn't listen: a wait of a fixed length. */
    const blind = (n: number) => `for (int i = 0; i < ${n}; i++) status();`;
    const home = (d: string) => `${WAIT}\nseek(${d});\n`;
    const [ten, old, eight] = [write('1', '4'), write('b / 6', 'b % 6'), write('b / 8', 'b % 8')];
    const greedy = 'int k = 0;\nfor (int b = 0; k < len; b++)\n  if (free(b)) write(b, text[k++]);\nreturn 0;';

    /* the answers shown to whoever asks */
    is('答案', keys.map(({ lay }: { lay: { write?: string; save?: string; new?: string } }, i) => tried(i, [lay.write, lay.write, lay.save, lay.new][i] ?? '').won), [true, true, true, true]);

    /* what solves each level */
    is('关 1', [ten, old, `${ten}\n${WAIT}`, ten.replaceAll(WAIT, 'while (status() == 1) {\n}'), ten.replaceAll(WAIT, 'while (1) {\nif (!status()) break;\n}')].map(c => tried(0, c).won), [true, true, true, true, true]);
    is('关 2', [old, `int t = b / 6;\n${write('t', 'b - t * 6')}`].map(c => tried(1, c).won), [true, true]);
    is('关 3', [KNOWN_SAVE, KNOWN_SAVE.replace('k < len) return', 'k < 5) return')].map(c => tried(2, c).won), [true, true]);
    is('关 4：磁头先退到边缘', [home('-9') + eight, home('-2') + eight, home('9') + write('b / 8 - 2', 'b % 8')].map(c => tried(3, c).won), [true, true, true]);
    is('关 4：另一种 save', tried(3, home('-9') + eight, 'int f = 0;\nfor (int i = 0; i < n; i++) if (free(i)) f++;\nif (f < len) return -1; // too small\nint b = 0;\nfor (int i = 0; i < len; i++) {\n  while (!free(b)) b++;\n  write(b, text[i]);\n}\nreturn 0;').won, true);

    /* what fails, and what is said of it */
    const WRONG: [number, string, string][] = [
        [0, WRITE, '磁盘正忙，命令 `seek(1)` 丢失，磁头仍在 0 号磁道。「春」字写入 4 号盘块，覆盖了「论文」。'],
        [0, `${WAIT}\n${WRITE}`, '磁头正在移动，命令 `sector(4)` 丢失，扇区仍为 1 号。「春」字写入 7 号盘块，覆盖了「照片」。'],
        [0, ten.replace('data(c);\n', ''), '程序没有送入数据，磁盘把 10 号盘块全部写为 0。'],
        [0, ten.replace('go();', ''), '程序没有发出 `go()`，10 号盘块仍然空白。'],
        [0, ten.replaceAll(WAIT, blind(9)), '磁盘正忙，4 条命令丢失，其中包括 `go()`，10 号盘块仍然空白。'],
        [0, `${ten}\n${WAIT}\nwhile (!status());`, '磁盘早已空闲，第 9 行的循环仍在执行，程序始终没有发出下一条命令。'],
        [0, 'while (1) seek(1);', '程序执行了 8000 步，第 2 行的循环仍未结束。'],
        [0, ten.replaceAll(WAIT, blind(900)), '磁盘正忙，4 条命令丢失，其中包括 `go()`，10 号盘块仍然空白。'],
        [0, ten.replaceAll(WAIT, blind(5100)), '磁盘早已空闲，第 4 行的循环仍在执行，程序始终没有发出下一条命令。'],
        [0, `sector(4);\n${ten.replace('sector(4);\n', '')}`, '磁盘正忙，命令 `sector(4)` 丢失，扇区仍为 1 号。「春」字写入 7 号盘块，覆盖了「照片」。'],
        [1, ten, '「桃」字写入 10 号盘块，而不是 0 号盘块。'],
        [1, write('b / 6', 'b'), '每条磁道只有 0 至 5 号扇区，磁盘没有找到 `sector(6)` 所指的扇区。'],
        [1, write('0', 'b % 6'), '「柳」字写入 0 号盘块，覆盖了「桃」字。'],
        [2, SAVE, '0 号盘块并不空闲，「春」字覆盖了「论文」。'],
        [2, greedy, '磁盘只有 4 个空闲盘块，`save()` 写入「春眠不觉」之后才停止，留下了残缺的文字。'],
        [2, 'return -1;', '磁盘有 7 个空闲盘块，`save()` 却返回 -1，声称空间不足。'],
        [2, KNOWN_SAVE.replace('b < n', 'b < 24'), '这张磁盘只有 0 至 17 号盘块，`free()` 却访问了 18 号盘块。'],
        [2, KNOWN_SAVE.replace('k < len) return', 'k <= len) return'), '磁盘有 5 个空闲盘块，`save()` 却返回 -1，声称空间不足。'],
        [3, old, '「眠」字写入 11 号盘块，覆盖了「账本」。'],
        [3, eight, '磁头原在 1 号磁道，`seek(1)` 使它移到 2 号磁道。「不」字写入 20 号盘块，覆盖了「书信」。'],
        [3, home('-9') + eight.replace(`${WAIT}\n`, ''), '磁盘正忙，命令 `seek(1)` 丢失，磁头仍在 0 号磁道。「眠」字写入 1 号盘块，覆盖了「论文」。'],
        [3, `${eight}\n${home('-b / 8')}`, '磁头原在 2 号磁道，`seek(0)` 没有移动它。「春」字写入 18 号盘块，覆盖了「书信」。'],
    ];
    for (const [i, code, says] of WRONG) is(`关 ${i + 1}：${code}`, [tried(i, code).won, tried(i, code).says], [false, says]);

    /* what's shown is what was judged: nothing of anyone's changes before the block that's marked */
    for (const [i, code] of [[0, ten], [1, old], [2, KNOWN_SAVE], [3, home('-9') + eight]] as const) {
        const { frames } = judge(i, code);
        const [a, z] = [frames[0].disk, frames[frames.length - 1].disk];
        is(`关 ${i + 1}：他人的文件不变`, a.every((x, b) => !x || z[b] === x), true);
        is(`关 ${i + 1}：写入的字`, z.filter((x, b) => x !== a[b]).join(''), ['春', '桃红复含宿雨柳绿更带朝烟花落家童未扫莺啼山客犹眠', '春眠不觉晓', '春眠不觉晓'][i]);
    }

    /* put together at random, hardly anything solves a level */
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const pick = (list: readonly string[]) => list[Math.floor(next() * list.length)];
    const VALUE = () => pick(['b', 'b / 6', 'b % 6', 'b / 8', 'b % 8', '0', '1', '4', '-1', '-9']);
    const LOW = [() => WAIT, () => `seek(${VALUE()});`, () => `sector(${VALUE()});`, () => 'data(c);', () => 'go();'];
    const HIGH = [
        () => `for (int b = 0; b < ${pick(['n', 'len', '24'])}; b++) ${pick(['if (free(b)) ', 'if (k < len) ', 'if (k < len && free(b)) ', ''])}${pick(['write(b, text[k++]);', 'write(b, text[b]);', 'k++;', 'k += free(b);'])}`,
        () => `if (k ${pick(['<', '>', '=='])} ${pick(['len', 'n', '0'])}) return ${pick(['-1', '0', 'k'])};`,
        () => 'k = 0;',
        () => pick(['return 0;', 'return -1;']),
    ];
    const luck = [0, 1, 2, 3].map(level => {
        const many = 1500;
        const [lines, least, most] = level === 2 ? [HIGH, 2, 6] : [LOW, 5, 9];
        let won = 0;
        for (let i = 0; i < many; i++) won += +tried(level, (level === 2 ? 'int k = 0;\n' : '') + Array.from({ length: least + Math.floor(next() * (most - least + 1)) }, () => pick(lines.map(l => l()))).join('\n')).won;
        return (won * 100) / many;
    });
    must(luck.every(x => x < 1), `随机拼出的程序的过关率为 ${luck.join('%、')}%`);
}
