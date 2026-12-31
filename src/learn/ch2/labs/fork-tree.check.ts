import type { Must } from '../../../../scripts/learn.ts';
import keys from './fork-tree.key.ts';
import { fit, grow, judge, lay, LEVELS, MOST } from './fork-tree.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const tried = (level: number, code: string) => judge(LEVELS[level], code, grow(code));

    /* the answers shown to whoever asks */
    is('答案', keys.map(({ lay }: { lay: Record<string, string | undefined> }, i) => tried(i, lay[i] ?? '').won), [true, true, true, true]);

    /* what solves each level, and what only looks as if it did */
    const RIGHT: string[][] = [
        ['fork(); fork(); fork();', 'for (int i = 0; i < 3; i++) fork();', 'fork();\nfork();\nfork()；'],
        [
            'for (int i = 0; i < 4; i++) {\n  if (fork() == 0) break;\n}',
            'for (int i = 0; i < 4; i++) {\n  if (!fork()) exit(0);\n}',
            'if (fork()) if (fork()) if (fork()) fork();',
            'fork() && fork() && fork() && fork();',
            'int pid = 1;\nint i = 0;\nwhile (pid > 0 && i < 4) {\n  pid = fork();\n  i++;\n}',
        ],
        ['for (int i = 0; i < 4; i++) {\n  if (fork()) break;\n}', 'for (int i = 0; i < 4; i++) {\n  if (fork() > 0) exit(0);\n}', 'fork() || fork() || fork() || fork();', 'for (int i = 0; i < 4; i++) {\n  if (fork() != 0) { wait(NULL); break; }\n}'],
        ['fork() && fork() || fork();', '(fork() || fork()) && fork();'],
    ];
    RIGHT.forEach((all, i) => all.forEach(code => is(`关 ${i + 1}：${code}`, tried(i, code).won, true)));
    const WRONG: [number, string, string][] = [
        [0, 'fork();\n', '系统中共有 2 个进程，而不是 8 个。'],
        [0, 'fork();\nfork();\nfork();\nfork();', '系统中共有 16 个进程，而不是 8 个。'],
        [0, 'for (int i = 0; i < 7; i++) if (!fork()) break;\n// fork fork fork', LEVELS[0].learnt],
        [0, 'if (fork()) if (fork()) if (fork()) if (fork()) if (fork()) if (fork()) fork();', '进程数正确，但是程序写出了 7 个 `fork()`。'],
        [1, LEVELS[1].start, 'P2 也执行了第 2 行的 `fork()`，因此它有了自己的子进程 P4。'],
        [1, 'fork();\nfork();\nfork();\nfork();\nfork();', '进程数达到系统的上限 16，此后 `fork()` 返回 -1。P2 也执行了第 2 行的 `fork()`。'],
        [1, 'for (int i = 0; i < 3; i++) if (fork() == 0) break;', 'P1 有 3 个子进程，而不是 4 个。'],
        [2, LEVELS[2].start, 'P1 执行了 4 次 `fork()`，因此它有 4 个子进程。'],
        [2, 'for (int i = 0; i < 9; i++) if (fork()) break;', '依次相连的进程有 10 个，而不是 5 个。'],
        [3, LEVELS[3].start, '系统中共有 8 个进程，而不是 5 个。'],
        [3, 'if (fork()) if (fork()) if (fork()) fork();', '进程数正确，但是程序写出了 4 个 `fork()`。'],
        [3, 'for (int i = 0; i < 4; i++) if (fork()) break;', '进程数正确，但是程序使用了 `if`。'],
        [1, 'while (1) fork();', `进程数达到系统的上限 ${MOST}，此后 \`fork()\` 返回 -1。P2 也执行了第 1 行的 \`fork()\`。`],
        [1, 'fork()', '第 1 行的「)」之后缺少「;」。'],
        [1, 'frok();', '函数「frok」没有定义，与它相近的名字是「fork」。'],
        [1, 'while (1) ;', '第 1 行的循环始终没有结束。'],
    ];
    WRONG.forEach(([i, code, says]) => is(`关 ${i + 1}：${code}`, tried(i, code).says, says));

    /* over its shape: the most that can be put in it are */
    const full = grow('fork(); fork(); fork(); fork();').parents;
    is('进程数的上限', full.length, 16);
    is('星形', fit(full, LEVELS[1].want!).size, 5);
    is('链形', fit(full, LEVELS[2].want!).size, 5);
    for (const l of LEVELS) for (const code of ['', 'fork();', 'fork(); fork();', l.start]) {
        const { places, deep } = lay(grow(code).parents, l.want);
        is('每个进程各有位置', new Set(places.map(p => `${p.x.toFixed(4)},${p.deep}`)).size, places.length);
        is('进程树位于图内', places.every(p => p.x > 0 && p.x < 1 && p.deep <= deep), true);
    }
    /* typed at random, no level is solved */
    const PIECES = ['fork();', 'fork()', '&&', '||', ';', 'if (', ')', 'break;', 'exit(0);', 'for (int i = 0; i < 4; i++)', '{', '}', '== 0'];
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const luck = LEVELS.map((_, i) => {
        let won = 0;
        for (let t = 0; t < 4000; t++) {
            const code = Array.from({ length: 2 + Math.floor(next() * 7) }, () => PIECES[Math.floor(next() * PIECES.length)]).join(' ');
            if (tried(i, code).won) won++;
        }
        return won / 40;
    });
    is('随机拼出的程序很少过关', luck.every(x => x < 0.5), true);
}
