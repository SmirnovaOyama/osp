import type { Must } from '../../../../scripts/learn.ts';
import keys from './three-doors.key.ts';
import { clock, EACH, judge, LEVELS, LOGS, MORNING, OTHERS, shell, START } from './three-doors.sim.ts';

/** How wide it is set, in Chinese characters. */
const wide = (t: string) => [...t.replace(/`/g, '')].reduce((sum, c) => sum + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0);

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    LEVELS.forEach(l => [l.learnt, ...l.hints].forEach(t => must(wide(t) <= 57, `文字过长：${t}`)));

    /* the command line */
    const typed = (...lines: string[]) => {
        const s = shell(lines);
        must(wide(s.says ?? '') <= 57, `说明过长：${s.says}`);
        return s;
    };
    is('十个字符', [typed('rm */*.log').won, 'rm */*.log'.length], [true, 10]);
    is('只删除日志', typed('rm */*.log').gone.size, 8);
    is('先看后删', typed('ls', 'ls */*', 'echo */*.log', 'rm */*.log').won, true);
    is('ls 列出相符的名称', typed('ls */*og').turns[0].says.length, 9);
    const LINES: [string[], string][] = [
        [['rm *.log'], '`*.log` 只与当前目录中的名称比较，日志却在下一级目录中，例如「课件/」。'],
        [['rm */*og'], '「catalog」也与这条命令相符，已被一并删除。`rm` 不要求确认，被删除的文件不能恢复。'],
        [['rm */*.*g'], '「海边.jpg」也与这条命令相符，已被一并删除。`rm` 不要求确认，被删除的文件不能恢复。'],
        [['rm */*.l*'], '「雨声.lrc」也与这条命令相符，已被一并删除。`rm` 不要求确认，被删除的文件不能恢复。'],
        [['rm */*g'], '「海边.jpg」和「catalog」也与这条命令相符，已被一并删除。`rm` 不要求确认，被删除的文件不能恢复。'],
        [['rm -r *'], '这条命令还删除了 10 个不是日志的文件。`rm` 既不要求确认，也不把文件移入废纸篓。'],
        [['rm 课件/投影.log'], '这条命令有 12 个字符，它删除了 1 个日志，还有 7 个日志留在其他目录中。'],
        [['rm */*?.log'], '八个日志都已删除，然而删除它们的命令共有 11 个字符，超过了 10 个。'],
        [['cd 课件', 'rm *.log', 'rm *.log'], '没有一个文件与「*.log」相符，这条命令因此没有删除任何日志。'],
        [['rm log'], '没有一个文件的全名是「log」，这条命令因此没有删除任何日志。'],
        [['rm */.log'], '没有一个文件与「*/.log」相符，这条命令因此没有删除任何日志。'],
        [['rm */'], '`rm` 不加 `-r` 就不能删除目录，目录中的日志因此全部保留。'],
        [['rm'], '`rm` 之后没有写出名称，这条命令因此没有删除任何日志。'],
        [['rm */*g', 'rm */*.log'], '此前误删的文件不能恢复，2 个文件已经丢失。'],
    ];
    for (const [lines, says] of LINES) is(lines.join('；'), [typed(...lines).won, typed(...lines).says], [false, says]);

    // What lights up while a command is typed is what it would come upon, and a folder is told by its stroke.
    const lit = (typed: string, ...before: string[]) => [...shell(before).meant(typed)];
    is('键入时相符的名称', ['rm', 'rm ', 'rm log', 'echo */*.log'].map(t => lit(t).length), [0, 0, 0, 0]);
    is('键入时相符的名称：答案', lit('rm */*.log'), LOGS);
    is('键入时相符的名称：当前目录', [lit('ls *').length, lit('rm *.jpg'), lit('ls */').length, lit('rm *.log', 'cd 课件')], [10, ['猫.jpg'], 8, ['课件/投影.log']]);
    is('已删除的文件不再相符', lit('ls */*', 'rm */*.log').length, 8);
    is('目录的写法', [typed('ls').turns[0].says.filter(l => typeof l === 'string' && l.endsWith('/')).length, typed('ls').names.includes('课件/')], [8, true]);

    // Every pattern that's shorter: none of them takes the logs and nothing else.
    const SIGNS = [...'*?/.logrj'];
    let words = [''];
    const short: string[] = [];
    for (let n = 1; n <= 4; n++) {
        words = words.flatMap(w => SIGNS.map(c => w + c));
        // What stands before the slash can't be shorter than one star, or it wouldn't reach all eight folders.
        short.push(...words.filter(w => !w.includes('/')).map(w => `rm */${w}`));
    }
    is('更短的命令', short.filter(c => c.length < 10 && shell([c]).won), []);

    /* the job */
    const tried = (level: number, code: string) => {
        const r = judge(level, code);
        must(wide(r.says) <= 57, `关 ${level + 1}：说明过长：${r.says}`);
        return r;
    };
    const two = 'if (compile()) print(errors);\nelse {\n  run();\n  print(result);\n}';
    const three = (m: number) => `if (compile() || run(${m})) print(errors);\nelse print(result);`;
    const four = (n: number, m = 100) => `int x = compile() || run(${m}) ? errors : result;\nfor (int i = 0; i < ${n}; i++)\n  if (print(x) == 0) break;`;
    is('关 2', tried(1, two).won, true);
    is('关 2：另一种写法', tried(1, 'if (compile() == 0) {\n  run();\n  print(result);\n} else print(errors);').won, true);
    is('关 3', tried(2, three(100)).won, true);
    is('关 3：时限的范围', [89, 90, 380, 381].map(m => tried(2, three(m)).won), [false, true, true, false]);
    is('关 4', tried(3, four(25)).won, true);
    is('关 4：重试次数的范围', Array.from({ length: 60 }, (_, i) => i + 1).filter(n => tried(3, four(n)).won), [24, 25, 26, 27, 28, 29]);
    is('关 4：两处分别重试', tried(3, 'int i = 0;\nif (compile() || run(100)) {\n  while (print(errors) && i < 28) i++;\n} else while (print(result) && i < 28) i++;').won, true);
    is('最后的作业适用于各关', [1, 2, 3].map(i => tried(i, four(25)).won), [true, true, true]);
    is('上一关的作业', [tried(1, START).won, tried(2, two).won, tried(3, three(100)).won], [false, false, false]);

    /* the answers shown to whoever asks, and what they say would come of others */
    const lay = keys.map((k): { commands?: string; job?: string } => k.lay);
    const [typedOut, ...jobs] = [lay[0].commands ?? '', ...lay.slice(1).map(l => l.job ?? '')];
    const last = (level: number, code: string) => tried(level, code).frames.filter(f => f.over).map(f => f.papers.join('、'));
    is('答案', [typed(...typedOut.split('\n')).won, ...jobs.map((code, i) => tried(i + 1, code).won)], [true, true, true, true]);
    is('解析：只删除一个日志的命令', ['rm 课件/投影.log'.length, typed('rm 课件/投影.log').gone.size], [12, 1]);
    is('解析：`ls` 列出八个日志', typed(typedOut.replace('rm', 'ls')).turns[0].says.length, 8);
    is('解析：时限的范围', [89, 90, 380, 381].map(m => tried(2, jobs[1].replace('100', String(m))).won), [false, true, true, false]);
    is('解析：这份作业至多占用的时间', [clock(0), clock(MORNING - OTHERS * EACH), MORNING - OTHERS * EACH], ['22:00', '04:30', 390]);
    is('解析：编译失败的夜晚，系统不再运行程序', tried(2, jobs[1]).frames.filter(f => f.night === 1 && f.kind === 'run').length, 0);
    is('解析：上一关的作业在第四夜只打印一次', tried(3, jobs[1]).frames.filter(f => f.night === 3 && !f.over).map(f => [clock(f.t), f.kind]), [['22:00', 'dusk'], ['22:05', 'compile'], ['23:35', 'run'], ['23:45', 'wait']]);
    is('解析：打印次数的范围', [23, 24, 29, 30].map(n => tried(3, jobs[2].replaceAll('25', String(n))).won), [false, true, true, false]);
    is('解析：打印结果移到条件之外', last(1, 'if (compile() == 0) run();\nelse print(errors);\nprint(result);'), ['5050', '有错、4950']);

    const BARE = '，结果为 0，而这一条件只在结果不为 0 时成立，';
    const WRONG: [number, string, number, string][] = [
        [1, START, 1, '编译没有成功，系统仍然运行了昨天的旧程序。纸上印出 4950，用户无从察觉错误。'],
        [1, 'run();\nprint(result);', 0, '作业没有编译源程序，系统仍然运行了昨天的旧程序。纸上印出 4950，用户无从察觉错误。'],
        [1, 'compile();\nprint(result);', 0, '今天的程序尚未运行，作业便印出了 `result`，纸上因此仍是昨天的 4950。'],
        [1, 'compile();\nprint(errors);', 0, '源程序没有错误，作业却只印出一份空白的错误记录，用户没有得到程序的输出。'],
        // A condition with nothing beside the call: it's the 0 of a success that keeps it from holding.
        [1, 'if (compile()) {\n  run();\n  print(result);\n} else print(errors);', 0, `编译成功${BARE}系统因此执行 \`else\` 之下的步骤，印出空白的错误记录。`],
        [1, 'if (compile()) {\n  run();\n  print(result);\n}', 0, `编译成功${BARE}\`if\` 之下的步骤因此没有执行，用户早晨一无所获。`],
        [1, 'if (compile()) run();\nprint(result);', 0, `编译成功${BARE}程序因此没有运行，纸上仍是昨天的 4950。`],
        [2, 'if (compile() == 0 && run(100)) print(result);\nelse print(errors);', 0, `程序正常结束${BARE}系统因此执行 \`else\` 之下的步骤，印出空白的错误记录。`],
        [3, four(25).replace('print(x) == 0', 'print(x)'), 0, `纸张印出${BARE}重复因此没有结束，同一份内容共印出 25 份。`],
        // The same without a success in view: nothing is wrong with the condition.
        [1, 'if (compile()) print(errors);\nelse if (run()) print(errors);', 0, '今夜一切正常，作业却没有印出任何内容，用户早晨一无所获。'],
        [1, 'if (compile() == 0) {\n  run();\n  print(result);\n}', 1, '编译没有成功，作业却没有印出任何内容，用户早晨一无所获。'],
        [1, 'while (compile());\nrun();\nprint(result);', 1, '源程序的错误须由用户改正，作业却反复编译它，到早晨仍未结束，三位用户的作业都没有执行。'],
        [1, 'if (compile()) print(errors);\nelse run();\nprint(result);', 1, '编译没有成功，`result` 仍是昨天的内容。纸上除了错误记录，还印出了昨天的 4950。'],
        [1, 'while (1);', 0, '第 1 行的重复没有结束，作业占用机器直到早晨，三位用户的作业都没有执行。'],
        [2, two, 2, '程序陷入死循环，`run()` 又没有时限，机器因此被占用到早晨，三位用户的作业都没有执行。'],
        [2, two.replace('run()', 'run(100)'), 2, '`run(100)` 中止了程序，`result` 仍是昨天的内容，纸上因此印出 4950。'],
        [2, two.replace('run()', 'run(60)'), 0, '程序需要 90 分钟，`run(60)` 中止了程序，`result` 仍是昨天的内容，纸上因此印出 4950。'],
        [2, two.replace('run()', 'while (run(100))'), 2, '程序陷入死循环，作业在 `run(100)` 超时之后仍反复运行它，到早晨仍未结束，三位用户的作业都没有执行。'],
        [2, three(60), 0, '程序需要 90 分钟，`run(60)` 却提前中止了它，用户没有得到今天的输出。'],
        [2, three(450), 2, '`run(450)` 的时限过长，作业到 05:40 才结束，1 位用户的作业没有完成。'],
        [3, three(100), 3, '打印机 02:00 才有纸，作业在 23:45 已经放弃打印，用户没有得到今天的输出。'],
        [3, 'if (compile() || run(100)) print(errors);\nelse while (print(result));', 4, '打印机 02:00 才有纸，作业在 22:15 已经放弃打印，用户没有得到错误记录。'],
        [3, 'int x = compile() || run(100) ? errors : result;\nwhile (print(x));', 5, '打印机整夜缺纸，作业反复重试，到早晨仍未结束，三位用户的作业都没有执行。'],
        [3, four(20), 4, '打印机 02:00 才有纸，作业在 01:25 已经放弃打印，用户没有得到错误记录。'],
        [3, four(30), 5, '打印机整夜缺纸，作业反复重试，到 04:35 才结束，1 位用户的作业没有完成。'],
        [3, 'compile();\nrun(100);\nwhile (!print(result));', 0, '纸张已经印出，作业仍继续打印，同一份内容共印出 101 份，三位用户的作业都没有执行。'],
        [3, four(25).replace('if (print(x) == 0) break', 'print(x)'), 0, '纸张已经印出，作业仍继续打印，同一份内容共印出 25 份。'],
    ];
    for (const [i, code, night, says] of WRONG) {
        const r = tried(i, code);
        is(`关 ${i + 1}：${code}`, [r.won, r.frames[r.frames.length - 1].night, r.says], [false, night, says]);
    }
    // The line that's marked is the one that did it, not merely the first of its kind.
    is('标出的行', [[1, START], [1, 'if (compile()) print(errors);\nelse run();\nprint(result);'], [2, two.replace('run()', 'run(100)')], [2, two], [3, three(100)]].map(([i, code]) => tried(i as number, code as string).line), [2, 3, 4, 3, 2]);
    is('写错的代码', tried(1, 'compile()\nrun();').line, 1);

    /* frames go forward within a night, and every night ends in a morning */
    const { frames } = judge(3, four(25));
    is('时间向前', frames.every((f, k) => !k || f.night > frames[k - 1].night || f.t >= frames[k - 1].t), true);
    is('六个早晨', frames.filter(f => f.over).map(f => [f.t, f.others, f.papers.join()]), ['5050', '有错', '超时', '5050', '有错', ''].map(p => [MORNING, 3, p]));
    must(frames.length < 130, `帧数过多：${frames.length}`);

    /* put together at random, hardly anything solves a level */
    let seed = 11;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const pick = (all: readonly string[]) => all[Math.floor(next() * all.length)];
    const RUN = () => pick(['run()', `run(${10 * (1 + Math.floor(next() * 60))})`]);
    const CALL = () => pick(['compile()', RUN(), 'print(result)', 'print(errors)']);
    const PART = () => pick([`${CALL()};`, `${CALL()};`, `if (${CALL()}) ${CALL()};`, `if (${CALL()} == 0) ${CALL()};`, `if (${CALL()}) ${CALL()};\nelse ${CALL()};`, `while (${CALL()});`, `for (int i = 0; i < ${1 + Math.floor(next() * 60)}; i++) ${CALL()};`]);
    const luck = [1, 2, 3].map(i => {
        const codes = new Set<string>();
        while (codes.size < 2500) codes.add(Array.from({ length: 1 + Math.floor(next() * 4) }, PART).join('\n'));
        return ([...codes].filter(c => tried(i, c).won).length * 100) / codes.size;
    });
    if (process.argv.includes('--luck')) console.log(luck);
    must(luck.every(x => x < 1), `随机拼出的作业的过关率为 ${luck.join('%、')}%`);
}
