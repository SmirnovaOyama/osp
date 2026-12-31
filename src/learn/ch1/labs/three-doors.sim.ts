import { Fault } from '../../lang/parse.ts';
import { compile, start, step, type Env, type Program } from '../../lang/run.ts';
import { boot, look, plainOf, sh, type Sys, type Tree } from '../../lang/unix.ts';

/* A user who is there, and a user who has gone home. The first types a command
   and sees at once what became of it. The second leaves a job behind, and it is
   run ahead here, one night after another, up to the first morning on which
   somebody doesn't find what he should. Times are in minutes from 22:00. */

/* ── the command line ── */

export const MOST = 10;
export const FOLDERS: readonly (readonly [name: string, own: string, log: string])[] = [
    ['课件', '讲义.ppt', '投影.log'],
    ['照片', '海边.jpg', '相机.log'],
    ['音乐', '雨声.lrc', '播放.log'],
    ['下载', '字体.zip', '传输.log'],
    ['小说', 'catalog', '阅读.log'],
    ['游戏', '存档.dat', '崩溃.log'],
    ['备份', '去年.zip', '同步.log'],
    ['笔记', '周一.txt', '编辑.log'],
];
export const LOOSE = ['猫.jpg', '作业.c'];
const TREE: Tree = Object.fromEntries([...FOLDERS.map(([d, own, log]) => [d, { dir: { [own]: '内容', [log]: '08:00 没有异常' } }] as const), ...LOOSE.map(f => [f, '内容'] as const)]);
const isLog = (path: string) => path.endsWith('.log');
const OWN = [...FOLDERS.map(([d, own]) => `${d}/${own}`), ...LOOSE];
const LOGS = FOLDERS.map(([d, , log]) => `${d}/${log}`);

const fits = (name: string, pattern: string) => new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`).test(name);
/** A pattern may have stars in any of its parts, and none of them reaches past a `/`. */
function spread(s: Sys, word: string): string {
    if (!/[*?].*\/|\/.*[*?]/.test(word) || /["'>]/.test(word)) return word;
    const parts = word.split('/');
    let found = [''];
    parts.forEach((part, i) => {
        const last = i === parts.length - 1;
        found = found.flatMap(at => {
            if (!part || !/[*?]/.test(part)) return [at + part + (last ? '' : '/')];
            const dir = look(s, at || '.');
            return Object.keys(dir?.list ?? {})
                .filter(n => fits(n, part) && (last || look(s, at + n)?.kind === 'dir'))
                .map(n => at + n + (last ? '' : '/'));
        });
    });
    found = found.filter(p => look(s, p));
    return found.length ? found.join(' ') : word;
}

type Said = string | { text: string; tone: 'bad' };
export interface Shell {
    turns: { prompt: string; ask: string; says: Said[] }[];
    prompt: string;
    /** What isn't there any more, as `folder/file`. */
    gone: ReadonlySet<string>;
    /** How long the commands are that have deleted something. */
    spent: number;
    won: boolean;
    says?: string;
    names: string[];
}
const list = (paths: string[]) => paths.map(p => `「${p.slice(p.indexOf('/') + 1)}」`).join('和');

/** Everything typed so far, from the beginning. */
export function shell(lines: readonly string[]): Shell {
    const s = boot({ files: TREE });
    const all = [...OWN, ...LOGS];
    const missing = () => new Set(all.filter(p => !look(s, `/${p}`)));
    const prompt = () => `~${s.path === '/' ? '' : s.path} $ `;
    let gone = missing();
    let spent = 0;
    let says: string | undefined;
    const turns = lines.map(ask => {
        const turn = { prompt: prompt(), ask, says: [] as Said[] };
        const words = ask.split(/\s+/);
        turn.says = sh(s, words.map(w => spread(s, w)).join(' ')).says.map(l => (typeof l !== 'string' && 'tone' in l ? l : plainOf(l)));
        const now = missing();
        const fresh = [...now].filter(p => !gone.has(p));
        const lost = fresh.filter(p => !isLog(p));
        const before = [...gone].filter(p => !isLog(p));
        const left = LOGS.filter(p => !now.has(p)).length;
        gone = now;
        if (fresh.length) spent += ask.length;
        says = undefined;
        if (words[0] !== 'rm') return turn;
        const pattern = words.find(w => /[*?]/.test(w));
        if (lost.length > 2) says = `这条命令还删除了 ${lost.length} 个不是日志的文件。\`rm\` 既不要求确认，也不把文件移入废纸篓。`;
        else if (lost.length) says = `${list(lost)}也符合这一模式，已被一并删除。\`rm\` 不要求确认，被删除的文件不能恢复。`;
        else if (before.length) says = `此前误删的文件不能恢复，${before.length === 1 ? list(before) : `${before.length} 个文件`}已经丢失。`;
        else if (!fresh.length && left && pattern && !pattern.includes('/') && s.path === '/') says = fits('投影.log', pattern) && !fits('课件', pattern) ? `\`${pattern}\` 只与当前目录中的名称比较，而日志都在下一级目录中。` : words.includes('-r') ? undefined : '`rm` 不加 `-r` 就不能删除目录，目录中的日志因此全部保留。';
        else if (!fresh.length) says = left ? '这条命令没有删除任何日志。' : undefined;
        else if (left) says = `这条命令有 ${ask.length} 个字符，它删除了 ${fresh.length} 个日志，还有 ${left} 个日志留在其他目录中。`;
        else if (spent > MOST) says = `八个日志都已删除，然而删除它们的命令共有 ${spent} 个字符，超过了 ${MOST} 个。`;
        else says = '命令解释程序把模式展开为八个文件名，因此一行短小的命令便能指称分散各处的文件；图形界面则要求用户逐一选中它们。';
        return turn;
    });
    const won = LOGS.every(p => gone.has(p)) && OWN.every(p => !gone.has(p)) && spent <= MOST;
    return { turns, prompt: prompt(), gone, spent, won, says, names: ['rm', 'ls', 'cat', 'cd', ...Object.keys(look(s, '.')?.list ?? {})] };
}

/* ── the job, left for the night ── */

export const MORNING = 600;
/** Three more users have left jobs, and each takes so long. */
export const [OTHERS, EACH] = [3, 70];
const [COMPILE, COMPUTE, PRINT, WAIT] = [5, 90, 5, 10];
const NEVER = Infinity;

export interface Night {
    name: string;
    /** The same in two pieces, where there's little room. */
    parts: readonly string[];
    wrong?: true;
    endless?: true;
    /** From when on the printer has paper. */
    paper: number;
}
export const NIGHTS: readonly Night[] = [
    { name: '一切正常', parts: ['一切', '正常'], paper: 0 },
    { name: '源程序有错', parts: ['源程序', '有错'], wrong: true, paper: 0 },
    { name: '程序死循环', parts: ['程序', '死循环'], endless: true, paper: 0 },
    { name: '两点才有纸', parts: ['两点', '才有纸'], paper: 240 },
    { name: '有错又缺纸', parts: ['有错', '又缺纸'], wrong: true, paper: 240 },
    { name: '整夜缺纸', parts: ['整夜', '缺纸'], paper: NEVER },
];

export type Doc = '4950' | '5050' | '无错' | '有错' | '超时';
export interface Seg {
    from: number;
    to: number;
    what: 'work' | 'wait' | 'other';
}
export interface Frame {
    night: number;
    t: number;
    line: number;
    /** The call that has just come back, as it's written, and with what. */
    call: string;
    segs: readonly Seg[];
    program: '昨天' | '今天';
    result: Doc;
    errors: Doc;
    /** What lies on the printer. */
    papers: readonly Doc[];
    others: number;
    /** Morning has come. */
    over: boolean;
    kind: 'dusk' | 'compile' | 'run' | 'print' | 'wait' | 'dawn';
}
export interface Job {
    frames: Frame[];
    won: boolean;
    says: string;
    line?: number;
}

export interface Level {
    nights: number;
    learnt: string;
    hints: readonly string[];
}
export const START = 'compile();\nrun();\nprint(result);';
export const LEVELS: readonly Level[] = [
    {
        nights: 0,
        learnt: '',
        hints: ['`*` 代表任意一串字符，然而它不能代表路径中的 `/`。', '用户把 `rm` 换成 `ls`，命令便只列出相符的名称，不删除文件。', '「catalog」也以 log 结尾，「雨声.lrc」的扩展名也以 l 开头。'],
    },
    {
        nights: 2,
        learnt: '一个步骤失败，作业并不停止，磁盘上还留有昨天的程序。脱机用户不能旁观，作业因此必须自行检查每一步的返回值。',
        hints: ['夜晚开始之前，磁盘上已经有昨天的程序和昨天的结果。', '编译失败之后，系统仍然执行下一条语句。', '`compile()` 的返回值说明编译是否成功，作业可以据此选择语句。'],
    },
    {
        nights: 3,
        learnt: '系统无法判断一个程序是否终将结束，脱机用户因此必须预先规定时限，并写明超时之后的处理办法。',
        hints: ['程序在平常的夜晚执行 90 分钟，其余三位用户的作业共需 210 分钟。', '`run(m)` 至多执行 `m` 分钟，超时则中止程序，并返回 -1。', '程序中途被中止，`result` 便仍是昨天的内容。'],
    },
    {
        nights: 6,
        learnt: '联机用户可以随时改正错误；脱机用户则须预先写明每一种意外的处理办法。处理办法本身也可能失败，也需要期限。',
        hints: ['打印同样可能失败，`print()` 的返回值说明纸张是否印出。', '`errors` 也由打印机印出，它遇到缺纸时同样需要重试。', '重试也占用机器：它应当坚持到 02:00 以后，又应当在 04:30 之前停止。'],
    },
];

export const clock = (t: number) => `${String(Math.floor(22 + t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
const [RESULT, ERRORS] = [1, 2];

/** What the job's calls work on. */
interface Host {
    night: Night;
    now: Omit<Frame, 'segs' | 'papers'> & { segs: Seg[]; papers: Doc[] };
    /** The lines from which each call has been made, one after another. */
    from: Record<'compile' | 'run' | 'print', number[]>;
    /** The line that has printed yesterday's result. */
    old?: number;
    /** The last limit that stopped the program, and whether it was run without one. */
    cut?: number;
    free?: true;
}
/** So much of the night goes by, as far as there is any left. */
const pass = (h: Host, minutes: number, what: Seg['what']) => {
    const to = Math.min(MORNING, h.now.t + minutes);
    h.now.segs.push({ from: h.now.t, to, what });
    h.now.t = to;
};
const ENV: Env<Host> = {
    given: ['result', 'errors'],
    calls: {
        compile: {
            takes: 0,
            run: (_, { host: h }) => {
                h.from.compile.push(h.now.line);
                pass(h, COMPILE, 'work');
                h.now.kind = 'compile';
                h.now.errors = h.night.wrong ? '有错' : '无错';
                if (!h.night.wrong) h.now.program = '今天';
                const back = h.night.wrong ? -1 : 0;
                h.now.call = `compile() = ${back}`;
                return back;
            },
        },
        run: {
            takes: [0, 1],
            run: (args: number[], { host: h }) => {
                const limit = args[0] ?? NEVER;
                if (limit <= 0) throw new Fault(0, '`run()` 的时限必须是一个正数。');
                h.from.run.push(h.now.line);
                const needs = h.night.endless && h.now.program === '今天' ? NEVER : COMPUTE;
                const stopped = needs > limit;
                if (needs > limit) h.cut = limit;
                if (needs === NEVER && !args.length) h.free = true;
                pass(h, Math.min(needs, limit), 'work');
                h.now.kind = 'run';
                if (stopped) h.now.errors = '超时';
                else if (needs !== NEVER) h.now.result = h.now.program === '今天' ? '5050' : '4950';
                const back = stopped ? -1 : 0;
                h.now.call = needs === NEVER && !args.length ? 'run()' : `run(${args.length ? limit : ''}) = ${back}`;
                return back;
            },
        },
        print: {
            takes: 1,
            run: (args: number[], { host: h }) => {
                const what = args[0];
                if (what !== RESULT && what !== ERRORS) throw new Fault(0, '`print()` 只能印出 `result` 或者 `errors`。');
                const { now, night } = h;
                h.from.print.push(now.line);
                const short = Math.max(0, night.paper - now.t);
                const ok = short < WAIT;
                if (short) pass(h, Math.min(short, WAIT), 'wait');
                if (ok) {
                    pass(h, PRINT, 'work');
                    const doc = what === RESULT ? now.result : now.errors;
                    now.papers.push(doc);
                    if (doc === '4950') h.old = now.line;
                }
                now.kind = ok ? 'print' : 'wait';
                now.call = `print() = ${ok ? 0 : -1}`;
                return ok ? 0 : -1;
            },
        },
    },
};

/** One night, from the job's first statement to the morning. */
function spend(p: Program<Host>, index: number): { frames: Frame[]; fault?: string; line?: number } {
    const night = NIGHTS[index];
    const h: Host = { night, from: { compile: [], run: [], print: [] }, now: { night: index, t: 0, line: 0, call: '', segs: [], program: '昨天', result: '4950', errors: '无错', papers: [], others: 0, over: false, kind: 'dusk' } };
    const frames: Frame[] = [];
    const shoot = () => frames.push({ ...h.now, segs: h.now.segs.slice(), papers: h.now.papers.slice() });
    shoot();
    let stuck = false;
    try {
        const w = start(p, [{ given: { result: RESULT, errors: ERRORS } }], h);
        while (!w.procs[0].over && h.now.t < MORNING) {
            h.now.line = p.ops[w.procs[0].at].line;
            step(p, w, 0);
            shoot();
        }
    } catch (e) {
        if (!(e instanceof Fault)) throw e;
        // The call itself doesn't know where it stands.
        if (e.line) h.now.line = e.line;
        if (!e.message.includes('始终没有结束')) return { frames, fault: e.message, line: h.now.line };
        stuck = true;
        // Whatever the last call did before it has been seen; the rest of the night goes into the loop.
        if (frames[frames.length - 1].t !== h.now.t) shoot();
        pass(h, MORNING, 'work');
    }
    const ended = h.now.t;
    while (h.now.others < OTHERS && h.now.t + EACH <= MORNING) {
        pass(h, EACH, 'other');
        h.now.others++;
    }
    Object.assign(h.now, { t: MORNING, over: true, kind: 'dawn', call: '' });
    const last = h.now.line;
    h.now.line = 0;
    shoot();
    return { frames, ...tell(h, ended, stuck, last) };
}

/** What's wrong with a morning, if anything is, and which line is to blame. */
function tell(h: Host, ended: number, stuck: boolean, last: number): { fault?: string; line?: number } {
    const { night, now, cut, from } = h;
    const [compiled, ran, printed] = [from.compile.at(-1), from.run.at(-1), from.print.at(-1)];
    const others = now.others ? `${OTHERS - now.others} 位用户的作业没有完成` : '三位用户的作业都没有执行';
    if (now.papers.length > 3) return { fault: `纸张已经印出，作业仍继续打印，同一份内容共印出 ${now.papers.length} 份${now.others < OTHERS ? `，${others}` : ''}。`, line: printed };
    if (stuck || now.others < OTHERS) {
        const until = ended === MORNING ? '到早晨仍未结束' : `到 ${clock(ended)} 才结束`;
        if (stuck) return { fault: `第 ${last} 行的循环没有结束，作业占用机器直到早晨，${others}。`, line: last };
        if (h.free) return { fault: `程序陷入死循环，\`run()\` 又没有时限，机器因此被占用到早晨，${others}。`, line: ran };
        if (night.wrong && from.compile.length > 3) return { fault: `源程序的错误须由用户改正，作业却反复编译它，${until}，${others}。`, line: compiled };
        if (cut && from.run.length > 1) return { fault: `${night.endless ? '程序陷入死循环' : `程序需要 ${COMPUTE} 分钟`}，作业在 \`run(${cut})\` 超时之后仍反复运行它，${until}，${others}。`, line: ran };
        if (now.segs.filter(s => s.what === 'wait').length > 1) return { fault: `${night.paper === NEVER ? '打印机整夜缺纸，' : ''}作业反复重试，${until}，${others}。`, line: printed };
        return { fault: `${cut ? `\`run(${cut})\` 的时限过长，` : ''}作业${until}，${others}。`, line: ran ?? compiled };
    }
    const short = cut !== undefined && !night.endless;
    if (h.old) {
        if (now.program === '昨天') {
            const why = `${night.wrong ? '编译没有成功' : '作业没有编译源程序'}，${ran ? '系统仍然运行了昨天的旧程序' : '`result` 仍是昨天的内容'}。`;
            return { fault: `${why}${now.papers.includes('有错') ? '纸上除了错误记录，还印出了昨天的 4950。' : '纸上印出 4950，用户无从察觉错误。'}`, line: ran ?? h.old };
        }
        if (cut) return { fault: `${short ? `程序需要 ${COMPUTE} 分钟，` : ''}\`run(${cut})\` 中止了程序，\`result\` 仍是昨天的内容，纸上因此印出 4950。`, line: h.old };
        return { fault: '程序尚未写入新的结果，作业便印出了 `result`，纸上因此仍是昨天的 4950。', line: h.old };
    }
    const right: Doc = night.wrong ? '有错' : night.endless ? '超时' : '5050';
    if (night.paper === NEVER || now.papers.includes(right)) return {};
    if (short) return { fault: `程序需要 ${COMPUTE} 分钟，\`run(${cut})\` 却提前中止了它，用户没有得到结果。`, line: ran };
    const why = right === '5050' ? '今夜一切正常' : night.wrong ? '编译没有成功' : '程序因超时而中止';
    if (!now.papers.length) return printed ? { fault: `打印机 ${clock(night.paper)} 才有纸，作业在 ${clock(ended)} 已经放弃打印，用户没有得到${night.wrong ? '错误记录' : '结果'}。`, line: printed } : { fault: `${why}，作业却没有印出任何内容，用户早晨一无所获。` };
    return { fault: right === '5050' ? '源程序没有错误，作业却只印出一份空白的错误记录，用户没有得到结果。' : `${why}，作业却没有在此之后印出错误记录。`, line: printed };
}

export function judge(level: number, code: string): Job {
    const L = LEVELS[level];
    let p: Program<Host>;
    try {
        p = compile(code, ENV);
    } catch (e) {
        if (!(e instanceof Fault)) throw e;
        return { frames: [IDLE], won: false, says: e.message, line: e.line };
    }
    const frames: Frame[] = [];
    for (let i = 0; i < L.nights; i++) {
        const n = spend(p, i);
        frames.push(...n.frames);
        if (n.fault) return { frames, won: false, says: n.fault, line: n.line };
    }
    return { frames, won: true, says: L.learnt };
}
/** The evening before the first night. */
export const IDLE: Frame = { night: 0, t: 0, line: 0, call: '', segs: [], program: '昨天', result: '4950', errors: '无错', papers: [], others: 0, over: false, kind: 'dusk' };
