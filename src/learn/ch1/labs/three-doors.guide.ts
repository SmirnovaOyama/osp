import type { GuideStep } from '../../types.ts';
import { judge, LOGS, OTHERS, shell, START } from './three-doors.sim.ts';

type Laid = Readonly<Record<string, string>>;
/** What has been asked of the command line, and what it has answered. Nothing is run here: it answers at once. */
const asked = (d: Laid) => shell(d.commands ? d.commands.split('\n') : []);
/** The mornings there have been, up to the first that went wrong. One job goes through all the levels. */
const mornings = (level: number, d: Laid) => {
    const r = judge(level, d.job ?? START);
    return { won: r.won, all: r.frames.filter(f => f.over) };
};

const job = (...lines: string[]) => ({ job: lines.join('\n') });
const AGAIN = (doc: string, times: number) => [`  for (int i = 0; i < ${times}; i++)`, `    if (print(${doc}) == 0) break;`];
const BOTH = 'if (compile() == 0 && run(100) == 0) {';

export default [
    [
        {
            say: '八个日志位于八个[[目录|目录记录一组文件的名称和位置。图中的一个方框是一个目录，方框的第一行是它的名称。]]中。用户执行 [[ls|ls 是列出名称的命令，它不改动任何文件。]] 之后，列出的名称中是否有日志？',
            done: d => {
                const s = asked(d);
                return s.won || s.turns.some(t => /^ls\b/.test(t.ask));
            },
            such: { commands: 'ls' },
            note: '日志不在列出的名称中，而在各个目录中',
            help: '键入 `ls` 之后，换行键使系统执行这条命令。',
        },
        {
            say: '`*` 代表任意一串字符。哪一种写法与八个日志的名称都相符，又不与其他文件相符？',
            pick: [['`log`', '没有一个文件的全名是「log」。'], ['`*.log`'], ['`*log`', '「catalog」也以 log 结尾，它不是日志。'], ['`*.l*`', '「雨声.lrc」也与它相符，它不是日志。']],
            note: '日志的名称都以「.log」结尾',
        },
        {
            say: '不含 `/` 的名称只指称[[当前目录|当前目录是命令执行时所在的目录，图中的「猫.jpg」和「作业.c」位于其中。]]中的文件。怎样使一条 `ls` 命令恰好列出八个日志？',
            done: d => {
                const s = asked(d);
                return s.won || s.turns.some(t => t.says.length === LOGS.length && LOGS.every(p => t.says.some(l => typeof l === 'string' && l.endsWith(p))));
            },
            such: { commands: 'ls */*.log' },
            note: '`/` 之前的 `*` 代表目录，其后是文件',
            help: '`/` 分隔目录与文件，例如 `课件/投影.log`。八个目录的名称各不相同，`*` 同样能够代表它们。',
        },
        {
            say: '[[联机|联机是指用户直接与系统交互，命令键入之后，系统立即执行它。]]用户的命令立即生效，[[rm|rm 是删除文件的命令，它既不要求确认，也不把文件移入废纸篓。]] 删除的文件不能恢复。命令应当恰好删除八个日志。',
            note: '十个字符指称了八个目录中的日志',
            help: '`rm` 与 `ls` 以同样的方式解释名称。用户先用 `ls` 核对，再用 `rm` 删除，便不会误删其他文件。',
        },
    ],
    [
        { say: '用户提交一份[[作业|作业是用户交给系统的一项任务，它由若干步骤组成，画面中逐行列出的便是这些步骤。]]，随后离开，系统在夜间执行它。第二夜，[[源程序|源程序是用户写成的程序，系统把它翻译之后才能执行。]]有错。执行之后，早晨的纸上印出什么？', run: true, note: '编译失败，纸上却印出昨天的 4950' },
        {
            say: '[[编译|编译把源程序翻译成可以执行的程序。源程序有错时，编译失败，磁盘上没有新的程序。]]失败之后，磁盘上只有昨天的程序和昨天的输出。哪些步骤须以编译成功为前提？',
            pick: [['只有运行', '昨天的输出仍在磁盘上，纸上还会印出 4950。'], ['编译、运行和打印', '编译执行之后，作业才能得知它是否成功。'], ['运行和打印']],
            note: '运行和打印都以编译成功为前提',
        },
        {
            say: '编译失败时，作业不应当运行昨天的程序，第二夜的纸上也不应当再出现 4950。',
            done: d => {
                const { won, all } = mornings(1, d);
                return won || (all.length > 1 && !all[1].papers.includes('4950'));
            },
            such: job('if (compile() == 0) {', '  run();', '  print(result);', '}'),
            note: '编译失败时，系统不再运行旧的程序',
            help: '`if` 的条件成立时，其中的步骤才会执行。编译成功时，`compile()` 的结果为 0。',
        },
        {
            say: '[[脱机|脱机是指用户不能干预作业的执行，作业因此必须预先写明全部步骤。]]用户只能在早晨看到纸张。编译失败时，纸上应当印出错误记录，用户才能改正源程序。',
            note: '作业依据每一步的结果选择随后的步骤',
            help: '`else` 之下的步骤只在条件不成立时执行，编译失败便属于这种情形。',
        },
    ],
    [
        { say: '第三夜，程序陷入[[死循环|死循环是指程序反复执行同一段指令，永远不会结束。]]。执行之后，甲、乙、丙三位用户的作业能否执行？', run: true, note: '机器被占用到早晨，三份作业都没有执行' },
        {
            say: '程序平常需要 90 分钟，甲、乙、丙的作业共需 210 分钟，须在 08:00 以前完成。哪一个时限合适？',
            pick: [['60 分钟', '程序在第一夜便被中止，纸上印出昨天的 4950。'], ['100 分钟'], ['450 分钟', '作业到 05:40 才结束，丙的作业不能在 08:00 以前完成。']],
            note: '时限不少于 90 分钟，并为他人留出时间',
        },
        {
            say: '怎样使系统按时中止程序，甲、乙、丙的作业因此都能完成？',
            done: d => {
                const { won, all } = mornings(2, d);
                return won || all[2]?.others === OTHERS;
            },
            such: job('if (compile() == 0) {', '  run(100);', '  print(result);', '} else {', '  print(errors);', '}'),
            note: '时限一到，系统便中止程序，机器随即空出',
            help: '`run(100)` 规定了 100 分钟的时限。时限一到，系统便中止程序，这一步的结果为 -1。',
        },
        {
            say: '第三夜印出的 4950 仍是昨天的输出。程序被中止时，用户应当得到错误记录，而不是这份输出。',
            note: '编译和运行都成功，作业才打印输出',
            help: '`run(100)` 与 `compile()` 的结果都为 0，今天的输出才可以打印。`&&` 连接两个条件。',
        },
    ],
    [
        { say: '第四夜，打印机到 02:00 才有纸。执行之后，用户是否得到当夜的输出 5050？', run: true, note: '作业只打印一次，23:45 便已放弃' },
        {
            say: '纸张没有印出时，打印的结果为 -1，作业应当再次打印。第四夜的用户应当得到 5050。',
            done: d => {
                const { won, all } = mornings(3, d);
                return won || all.length > 4;
            },
            such: job(BOTH, ...AGAIN('result', 25), '} else {', '  print(errors);', '}'),
            note: '作业重复打印，直到 02:00 有纸',
            help: '`for` 使其中的步骤重复执行。`print()` 的结果为 0，表明纸张已经印出，`break;` 便结束重复。',
        },
        {
            say: '第五夜编译失败，打印机同样到 02:00 才有纸。用户应当得到错误记录。',
            done: d => {
                const { won, all } = mornings(3, d);
                return won || all.length > 5;
            },
            such: job(BOTH, ...AGAIN('result', 40), '} else {', ...AGAIN('errors', 40), '}'),
            note: '错误记录同样需要重复打印',
            help: '`else` 之下的打印只执行一次，它遇到缺纸便放弃。',
        },
        {
            say: '第六夜，打印机整夜缺纸。甲、乙、丙的作业共需 210 分钟，须在 08:00 以前完成。打印最迟应当在何时停止？',
            pick: [['04:30'], ['06:00', '此后只余 120 分钟，乙和丙的作业都不能完成。'], ['08:00', '此时已是早晨，三份作业都没有执行。']],
            note: '重复须越过 02:00，至迟 04:30 停止',
        },
        {
            say: '缺纸时，每次打印占用 10 分钟。怎样使同一份作业在六夜都符合要求？',
            note: '重复的次数有限，作业便不耽误其余用户',
            help: '重复的次数决定停止的时刻。第六夜的打印从 23:35 开始，第五夜的错误记录则从 22:05 开始打印。',
        },
    ],
] satisfies GuideStep[][];
