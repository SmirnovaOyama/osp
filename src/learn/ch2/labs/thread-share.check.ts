import type { Must } from '../../../../scripts/learn.ts';
import keys from './thread-share.key.ts';
import { judge, LEVELS } from './thread-share.sim.ts';

/** How wide it is set, in Chinese characters. */
const wide = (t: string) => [...t.replace(/`/g, '')].reduce((sum, c) => sum + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0);

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const tried = (level: number, code: string) => {
        const r = judge(level, code);
        must(wide(r.says) <= 57 && !!r.says && r.frames.length > 0 && r.frames.length <= 90, `关 ${level + 1}：说明过长，或者帧数有误：${r.says}`);
        return r;
    };
    LEVELS.forEach((L, i) => L.hints.forEach(h => must(wide(h) <= 57, `关 ${i + 1}：提示过长：${h}`)));

    const two = (f: string, main: string, takes = '') => `void f(${takes}) {\n${f}\n}\nvoid main() {\n${main}\n}`;
    const shared = (f: string, main: string) => `int g = 0;\n${two(f, main)}`;
    const forked = (child: string, parent: string) => `int g = 0;\nvoid main() {\nif (fork() == 0) {\n${child}\n}\n${parent}\n}`;
    const told = (f: string, main: string) => two(f, main);
    const [thread, process] = ['print("线程");', 'print("进程");'];

    /* the answers shown to whoever asks, and what is told there of the ways that fail */
    is('答案', keys.map(({ lay }: { lay: Record<string, string | undefined> }, i) => tried(i, lay[i] ?? '').won), [true, true, true, true]);
    is('join() 排在最前和最后', ['join();\ncreate(f);\nprint(g);', 'create(f);\nprint(g);\njoin();'].map(main => tried(0, shared('g = input();', main)).says), Array(2).fill('系统先执行了 T1。T1 输出 0 时，T2 尚未执行完毕。'));
    is('x 的地址', tried(1, keys[1].lay[1]).cells.find(c => c.name === 'x')?.addr, 7000);
    is('地址被取得的数覆盖', tried(1, two('p = input();', 'int x = 0;\ncreate(f, &x);\njoin();\nprint(x);', 'int *p')).says, 'T2 把 1200 写入自己的 `p`，T1 的变量没有改变，因此 T1 输出 0。');

    /* what solves each level, written in more than one way */
    const GOOD: [number, string][] = [
        [0, shared('g = input();', 'create(f);\njoin();\nprint(g);')],
        [0, shared('g = input();', 'create(f);\nwhile (g == 0);\nprint(g);')],
        [0, shared('int n = input();\ng = n;', 'create(f);\njoin();\nint x = g;\nprint(x);')],
        [1, two('*p = input();', 'int x = 0;\ncreate(f, &x);\njoin();\nprint(x);', 'int *p')],
        [1, two('int n = input();\nif (n) *p = n;', 'int x = 0, *q = &x;\ncreate(f, q);\njoin();\nprint(*q);\nreturn 0;', 'int *p')],
        [1, two('*(int *)7000 = input();', 'int x = 0;\ncreate(f);\njoin();\nprint(x);')],
        [2, forked('lseek(3, input());\nexit(0);', 'wait();\nprint(tell(3));')],
        [2, forked('g = input();\nlseek(3, g);\nexit(0);', 'wait();\ng = tell(3);\nprint(g);')],
        [2, forked('lseek(3, input());\nexit(0);', 'while (tell(3) == 0);\nprint(tell(3));')],
        [3, told('close(3);', `start(f);\njoin();\nif (tell(3) == -1)\n${thread}\nelse ${process}`)],
        [3, told('close(3);', `start(f);\njoin();\nif (close(3) == 0) ${process}\nelse ${thread}`)],
        [3, told('*7000 = 1;', `int x = 0;\nstart(f);\njoin();\nif (x) ${thread} else ${process}`)],
    ];
    for (const [i, code] of GOOD) is(`关 ${i + 1}：${code}`, tried(i, code).won, true);

    /* each way of going wrong has its own end */
    const S = LEVELS.map(L => L.start);
    const WRONG: [number, string, string][] = [
        [0, S[0], '系统先执行了 T1。T1 输出 0 时，T2 尚未执行完毕。'],
        [0, shared('g = input();', 'create(f);\njoin();\nprint(1200);'), '从键盘键入的数换成 3077 之后，T1 输出 1200。'],
        [0, shared('g = input();\nprint(g);', 'create(f);\njoin();'), '输出 1200 的是 T2，T1 仍然没有得到这个数。'],
        [0, shared('g = input();', 'create(f);\njoin();\nprint(input());'), 'T1 执行 `input()`，得到的是另一个数 35，而 T2 取得的是 1200。'],
        [0, shared('g = input();', 'f();\nprint(g);'), '`main()` 直接调用 `f()` 时，执行它的仍是 T1，程序没有产生 T2。'],
        [0, shared('g = input();', 'create(f);\nint x = g;\njoin();\nprint(x);'), 'T2 尚未存入 1200，T1 便已读出原有的值 0，随后把它输出。'],
        [2, forked('lseek(3, input());\nexit(0);', 'g = tell(3);\nwait();\nprint(g);'), '子进程尚未存入 1200，父进程便已读出原有的值 0，随后把它输出。'],
        [0, shared('int n = input();', 'create(f);\nwhile (g == 0);\nprint(g);'), '第 7 行的循环没有出口，程序始终没有结束。'],
        [1, S[1], 'T2 把 1200 写入自己的 `p`，T1 的变量没有改变，因此 T1 输出 0。'],
        [1, two('x = input();', 'int x = 0;\ncreate(f);\njoin();\nprint(x);'), '`x` 是 `main()` 的局部变量，`f()` 不能使用这一名称。'],
        [1, two('*p = input();', 'int x = 0;\ncreate(f, x);\njoin();\nprint(x);', 'int *p'), '第 2 行访问地址 0，而 0 不是有效的地址。系统终止了整个进程，两个线程都停止执行。'],
        [1, two('*p = input();', 'int x = 0;\ncreate(f, &x);\njoin();\nprint(x);', 'int p'), '`p` 存放的是整数，不是地址，因此程序不能使用 `*p`。'],
        [1, two('*p = input();', 'int x = 0;\ncreate(f, &x);\nprint(x);', 'int *p'), '系统先执行了 T1。T1 输出 0 时，T2 尚未执行完毕。'],
        [1, two('int n = input();', 'create(f);\njoin();\nprint(*5000);'), '第 7 行访问地址 5000，而 T2 已经终止，它的内存已被收回。系统终止了整个进程，两个线程都停止执行。'],
        [2, S[2], '子进程只把自己的 `g` 改为 1200。父进程的 `g` 位于另一份内存，它的值仍然是 0。'],
        [2, forked('int *p = &g;\n*p = input();\nexit(0);', 'wait();\nprint(g);'), '子进程只把自己的 `g` 改为 1200。父进程的 `g` 位于另一份内存，它的值仍然是 0。'],
        [2, forked('exit(input());', 'print(wait());'), '退出码至多为 255，1200 超过了这一上限，父进程因此得到 176。'],
        [2, forked('read(3, input());\nexit(0);', 'wait();\nprint(tell(3));'), '文件只有 640 字节，`read()` 到达末尾便停止，因此父进程得到 640。'],
        [2, forked('lseek(3, input());\nexit(0);', 'print(tell(3));'), '系统先执行了父进程。父进程输出 0 时，子进程尚未执行完毕。'],
        [2, forked('print(input());\nexit(0);', 'wait();'), '输出 1200 的是子进程，父进程仍然没有得到这个数。'],
        [3, S[3], '子进程移动的也是同一个读写位置，因此程序把子进程误认为线程。'],
        [3, told('exit(0);', `start(f);\njoin();\n${process}`), '`f()` 执行 `exit()`，整个进程随之终止，`main()` 没有机会输出。'],
        [3, told('close(3);', `start(f);\nif (tell(3) == -1) ${thread}\nelse ${process}`), '`main()` 输出「进程」时，`f()` 尚未执行完毕。'],
        [3, told('', `start(f);\njoin();\n${thread}`), '这一次产生的是子进程，程序却输出「线程」。'],
    ];
    for (const [i, code, says] of WRONG) is(`关 ${i + 1}：${code}`, [tried(i, code).won, tried(i, code).says], [false, says]);

    /* what held in one level fails in the next: only its own names are changed */
    is('没有全局变量', judge(1, GOOD[0][1]).won, false);
    is('线程的办法用于子进程', judge(2, forked('int x = 0;\nint *p = &x;\n*p = input();\nexit(0);', 'int x = 0;\nwait();\nprint(x);')).won, false);

    /* the two memories, as they're drawn at the end */
    const end = (i: number, code: string) => judge(i, code).frames.slice(-1)[0];
    is('线程共用内存', end(0, GOOD[0][1]).mem, [[1200], [1200]]);
    is('子进程使用副本', end(2, S[2]).mem, [[0], [1200]]);
    is('描述符各有一份', end(3, GOOD[9][1]).open, [true, false]);

    /* put together at random, hardly anything solves a level */
    let seed = 11;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const pick = (list: readonly string[]) => list[Math.floor(next() * list.length)];
    const some = (list: readonly string[], most: number) => Array.from({ length: Math.floor(next() * (most + 1)) }, () => pick(list)).join('\n');
    const MAKE: (() => string)[] = [
        () => two(some(['p = input();', '*p = input();', 'int n = input();', '*p = p;', 'print(p);', 'join();'], 3), `int x = 0;\n${some(['create(f);', 'create(f, x);', 'create(f, &x);', 'join();', 'print(x);', 'x = input();', 'print(&x);'], 5)}`, pick(['int p', 'int *p'])),
        () => forked(some(['g = input();', 'exit(g);', 'exit(input());', 'read(3, g);', 'lseek(3, g);', 'print(g);', 'exit(0);', 'g = tell(3);', 'wait();'], 4), some(['wait();', 'g = wait();', 'print(g);', 'g = tell(3);', 'print(tell(3));', 'g = read(3, 1200);', 'g = input();', 'lseek(3, 0);'], 4)),
        () => told(some(['lseek(3, 1200);', 'lseek(3, 0);', 'exit(0);', 'close(3);', 'tell(3);', 'join();'], 2), `${some(['start(f);', 'join();', 'lseek(3, 1200);', 'close(3);'], 3)}\nif (tell(3) == ${pick(['1200', '0', '-1', '1'])}) ${pick([thread, process])}\nelse ${pick([thread, process])}`),
    ];
    const luck = MAKE.map((make, i) => {
        const codes = new Set<string>();
        while (codes.size < 1500) codes.add(make());
        return ([...codes].filter(code => tried(i + 1, code).won).length * 100) / codes.size;
    });
    must(luck.every(x => x < 2), `随机拼出的程序的过关率为 ${luck.map(x => x.toFixed(2)).join('%、')}%`);

    /* any text at all is answered, and in good time */
    const BITS = ['int ', 'void ', 'f', 'main', '(', ')', '{', '}', ';', '*', '&', 'g', 'x', 'p', ' = ', '1', ',', 'create(f, ', 'join();', 'print(', 'while (', 'if (', 'return', '"', '[', '++', '\n'];
    LEVELS.forEach((L, i) => {
        for (let n = 0; n < 500; n++) {
            const at = Math.floor(next() * L.start.length);
            tried(i, L.start.slice(0, at) + some(BITS, 4).replace(/\n/g, '') + L.start.slice(at + Math.floor(next() * 5)));
        }
        must(!tried(i, 'void main() {\n  int i = 0;\n  while (1) i++;\n}').won, `关 ${i + 1}：没有出口的循环`);
    });
}
