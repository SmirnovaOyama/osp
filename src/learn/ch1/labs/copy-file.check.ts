import type { Must } from '../../../../scripts/learn.ts';
import keys from './copy-file.key.ts';
import { judge, LEVELS, sizeOf, START } from './copy-file.sim.ts';

/** How wide it is set, in Chinese characters. */
const wide = (t: string) => [...t.replace(/`/g, '')].reduce((sum, c) => sum + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0);

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const tried = (level: number, code: string) => {
        const r = judge(level, code);
        must(wide(r.says) <= 57 && r.frames.length <= 40, `关 ${level + 1}：说明过长，或者帧数过多：${r.says}`);
        return r;
    };

    /** Copies into `name`; `fail` is what's done when a write falls short. */
    const copy = (name: string, fail?: string, test = '< n') => `out = creat("${name}");\nwhile (n = read(in))\n  ${fail === undefined ? 'write(out, n);' : `if (write(out, n) ${test}) {\n    ${fail}\n    exit(1);\n  }`}`;
    const loop = copy('备份');
    const honest = `unlink("备份");\n${copy('备份', 'unlink("备份");')}`;
    const aside = (end: string) => `${copy('临时', 'unlink("临时");')}\n${end}`;
    const [GONE, NAMED, SYNC] = ['unlink("备份");\n', 'rename("临时", "备份");', 'fsync(out);\n'];
    const back = `rename("备份", "临时");\n${copy('备份', 'unlink("备份");\n    rename("临时", "备份");')}\nunlink("临时");`;
    const safe = aside(SYNC + NAMED);

    /* what solves each level: the last program solves them all, and none before it the next */
    const won = (code: string) => LEVELS.map((_, i) => tried(i, code).won);
    is('原来的程序', won(START), [false, false, false, false]);
    is('循环', won(loop), [true, false, false, false]);
    is('检查返回值', won(honest), [true, true, false, false]);
    is('临时文件', won(aside(NAMED)), [true, true, true, false]);
    is('先删除旧备份，再更换名称', won(aside(GONE + NAMED)), [true, true, true, false]);
    is('旧备份暂时更名', won(back), [true, true, true, false]);
    is('先写入磁盘，再更换名称', won(safe), [true, true, true, true]);
    is('另一种写法', won('int out = creat("新照片");\nint n = read(in);\nwhile (n > 0) {\n  if (write(out, n) != n) { unlink("新照片"); return 1; }\n  n = read(in);\n}\nfsync(out);\nclose(out);\nrename("新照片", "备份");\nreturn 0;'), [true, true, true, true]);

    /* the answers shown to whoever asks, and what they say of them and of others */
    const lay = keys.map(k => k.lay.copy);
    is('答案', lay.map(won), [[true, false, false, false], [true, true, false, false], [true, true, true, false], [true, true, true, true]]);
    const calls = (level: number, code: string, name: string) => tried(level, code).frames.filter(f => f.call.startsWith(name)).map(f => f.ret);
    is('解析：各次读出的数量', calls(0, lay[0], 'read'), [64, 64, 22, 0]);
    const over = tried(0, lay[0].replace('write(out, n)', 'write(out, 64)')).frames.pop()?.files.map(f => f.data) ?? [];
    is('解析：每次写入 64 KB', over.map(sizeOf), [150, 192]);
    is('解析：末尾重复的数据', over[1]?.at(-1), { of: 'new', from: 86, len: 42 });
    is('解析：上一关的程序遇到同名的文件', [tried(1, lay[0]).nth, calls(1, lay[0], 'creat'), calls(1, lay[0], 'write')], [1, [-1], [-1, -1, -1]]);
    is('解析：第一张磁盘上没有旧文件', calls(1, lay[1], 'unlink')[0], -1);
    is('解析：第三张磁盘', [tried(1, `unlink("备份");\n${lay[0]}`).nth, calls(1, `unlink("备份");\n${lay[0]}`, 'write').slice(0, 2)], [2, [64, 36]]);
    is('解析：第三关的程序在第一张磁盘上报告失败', tried(2, lay[2]).frames.at(-1)?.call, 'exit(1)');
    is('解析：旧备份让出的空间', [tried(2, lay[1]).nth, tried(2, lay[1]).frames.slice(0, 2).map(f => f.room)], [0, [70, 145]]);
    const early = (step: string) => lay[2].replace('\nrename("临时", "备份");', '').replace('n = read(in);\nwhile', `${step}\nn = read(in);\nwhile`);
    is('解析：过早改名', tried(2, early('rename("临时", "备份");')).says, '程序先放弃了旧备份，空间仍然不足。复制失败，用户一份完整的备份也没有。');
    for (const code of [lay[2], `${early('fsync(out);')}\nrename("临时", "备份");`, `${lay[2]}\nfsync(out);`]) is('解析：数据尚未到达磁盘', tried(3, code).says, '`rename` 之后断电，照片的数据还在内存中，尚未到达磁盘，「备份」成了空文件。');

    const WRONG: [number, string, string][] = [
        [0, START, '照片有 150 KB，程序只复制了 64 KB，便报告成功。'],
        [0, 'out = creat("备份");\nwhile (read(in))\n  write(out, 64);', '程序读出 22 KB，却写入 64 KB，把缓冲区中上一次的数据又写了一遍。'],
        [0, 'out = creat("备份");\nwhile (read(in))\n  write(out, n);', '程序读出 64 KB，却只写入 0 KB，照片因此残缺。'],
        [0, 'while (n = read(in))\n  write(out, n);', '程序没有新建文件，读出的数据因此无处写入。'],
        [0, loop.replace('read(in)', 'read(in) > 0'), '程序读出 64 KB，却只写入 1 KB，照片因此残缺。'],
        [0, 'out = creat("备份");\nn = read(in);\nwhile (n)\n  write(out, n);', '磁盘早已写满，第 5 行所在的重复却始终没有结束。'],
        [0, 'while (1) n = read(in);', '照片早已读完，第 2 行所在的重复却始终没有结束。'],
        [0, `out = creat("备份");\n${'n = read(in);\nwrite(out, n);\n'.repeat(3)}`, '照片有 480 KB，程序只复制了 192 KB，便报告成功。'],
        [0, 'out = creat("备份");\nwhile (n > 0) {\n  write(out, n);\n  n = read(in);\n}', 'n 为 0，第 3 行的重复一次也没有执行，「备份」因此是一个空文件。'],
        [0, 'out = creat("备份");\nwhile (n > 0) {\n  write(out, n);\n  n = read(in);\n}\nn = read(in);', 'n 为 0，第 3 行的重复一次也没有执行，「备份」因此是一个空文件。'],
        [0, 'out = creat("备份");\nn = read(in);\nwhile (n < 0) {\n  write(out, n);\n  n = read(in);\n}', 'n 为 64，第 4 行的重复一次也没有执行，「备份」因此是一个空文件。'],
        [0, 'out = creat("备份");\nn = read(in);', '程序读出照片，却没有写入新文件，「备份」因此是一个空文件。'],
        [0, 'out = creat("备份");\nwrite(out, 64);', '程序尚未读出照片，缓冲区全部为 0，程序却已写入 64 KB。'],
        [0, 'rename("照片", "备份");', '程序报告成功，然而用户原来的「照片」已经不存在。'],
        [0, `${loop}\nexit(1);`, '「备份」是完整的，程序却报告失败。'],
        [1, loop, '磁盘上已有「备份」，程序无法新建同名的文件，照片没有写入任何文件，程序却报告成功。'],
        [1, `unlink("备份");\n${loop}`, '程序要求写入 64 KB，磁盘已满，实际数量只有 36 KB，程序却仍然报告成功。'],
        [1, `unlink("备份");\n${copy('备份', 'unlink("备份");', '< 0')}`, '程序要求写入 22 KB，磁盘已满，实际数量只有 2 KB，程序却仍然报告成功。'],
        [1, `unlink("备份");\n${copy('备份', '')}`, '程序如实报告失败，却留下了残缺的「备份」，用户会误以为它是完整的。'],
        [1, copy('备份', ''), '磁盘上已有「备份」，程序无法新建同名的文件，便放弃了复制，而磁盘的空间足够。'],
        [2, honest, '程序先放弃了旧备份，空间仍然不足。复制失败，用户一份完整的备份也没有。'],
        [2, copy('备份', 'unlink("备份");'), '复制没有成功，程序却改动了旧的「备份」，用户一份完整的备份也没有。'],
        [2, `${copy('临时', '')}\n${NAMED}`, '程序如实报告失败，残缺的「临时」却仍然占用 70 KB。'],
        [2, aside(''), '程序报告成功，磁盘上却没有「备份」，新的文件名为「临时」。'],
        [2, 'exit(1);', '磁盘的空间足够，程序却报告失败，照片没有复制完成。'],
        [3, aside(NAMED), '`rename` 之后断电，照片的数据还在内存中，尚未到达磁盘，「备份」成了空文件。'],
        [3, aside(`close(out);\n${NAMED}`), '`rename` 之后断电，照片的数据还在内存中，尚未到达磁盘，「备份」成了空文件。'],
        [3, aside(`${NAMED}\n${SYNC}`), '`rename` 之后断电，照片的数据还在内存中，尚未到达磁盘，「备份」成了空文件。'],
        [3, aside(SYNC + GONE + NAMED), '`unlink` 之后断电，磁盘上没有「备份」，只有名为「临时」的文件。'],
        [3, back, '`rename` 之后断电，磁盘上没有「备份」，只有名为「临时」的文件。'],
        [3, honest, '程序先放弃了旧备份，空间仍然不足。复制失败，用户一份完整的备份也没有。'],
    ];
    for (const [i, code, says] of WRONG) is(`关 ${i + 1}：${code}`, [tried(i, code).won, tried(i, code).says], [false, says]);

    /* what's kept under `n` is told as it goes: the one that's given, or the reader's own of that name */
    const kept = (code: string) => tried(0, code).frames.map(f => f.n).join(' ');
    is('n 的值', kept(lay[0]), '0 0 64 64 64 64 22 22 0 0');
    is('读者自行定义的 n', kept(lay[0].replace('n = read(in);\nwhile', 'int n = read(in);\nwhile')), '0 0 64 64 64 64 22 22 0 0');
    is('断电以后，内存中没有 n', tried(3, lay[2]).frames.at(-1)?.n, undefined);

    /* the disk stays as large as it was; a file without a name takes up room till it's closed */
    for (const code of [START, loop, honest, aside(NAMED), safe, back])
        for (const i of LEVELS.keys()) {
            const { frames } = tried(i, code);
            const all = frames.map(f => f.room + f.files.reduce((sum, x) => sum + sizeOf(x.data), 0));
            is(`关 ${i + 1}：磁盘的容量不变`, all[all.length - 1] === all[0] && all.every(x => x <= all[0]), true);
            is(`关 ${i + 1}：缓冲区的大小不变`, frames.filter(f => f.call !== '断电').every(f => sizeOf(f.buf) === 64), true);
        }

    /* put together at random, hardly anything solves a level */
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const pick = (list: readonly string[]) => list[Math.floor(next() * list.length)];
    const FILE = () => pick(['"备份"', '"备份"', '"临时"', '"临时"', '"照片"']);
    const DO: (() => string)[] = [() => `out = creat(${FILE()});`, () => `unlink(${FILE()});`, () => `rename(${FILE()}, ${FILE()});`, () => 'fsync(out);', () => 'n = read(in);', () => `write(out, ${pick(['n', '64'])});`, () => `exit(${pick(['0', '1'])});`];
    const act = () => DO[Math.floor(next() * DO.length)]();
    const LINES: (() => string)[] = [...DO, () => `while (${pick(['n', 'read(in)', 'n = read(in)', '1'])}) ${act()}`, () => `while (${pick(['n', 'n = read(in)'])}) if (write(out, n) ${pick(['< n', '< 0', '== 0'])}) { ${act()} ${act()} }`];
    const luck = LEVELS.map((_, i) => {
        const codes = new Set<string>();
        while (codes.size < 3000) codes.add([pick([DO[0](), act()]), ...Array.from({ length: 1 + Math.floor(next() * 5) }, () => LINES[Math.floor(next() * LINES.length)]())].join('\n'));
        return ([...codes].filter(code => tried(i, code).won).length * 100) / codes.size;
    });
    must(luck[0] < 2 && luck.slice(1).every(x => x < 0.2), `随机拼出的程序的过关率为 ${luck.join('%、')}%`);
}
