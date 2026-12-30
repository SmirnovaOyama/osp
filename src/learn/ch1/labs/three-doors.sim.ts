/* One machine and one heap of files, reached three ways: by pointing, by a
   line of command, and by a job sheet run with nobody there. The command line
   goes by a real shell's rules: `*.log` only looks at the folder it's in. */

export const CAT = '猫.jpg';
export const SOURCE = '作业.c';
export const FOLDERS: readonly { name: string; files: readonly string[] }[] = [
    { name: '课件', files: ['第一讲.ppt', '投影.log'] },
    { name: '照片', files: ['海边.jpg', '相机.log'] },
    { name: '音乐', files: ['雨声.mp3', '播放.log'] },
    { name: '下载', files: ['字体.zip', '下载.log'] },
    { name: '小说', files: ['连载.txt', '阅读.log'] },
    { name: '游戏', files: ['存档.dat', '崩溃.log'] },
    { name: '备份', files: ['去年.zip', '备份.log'] },
    { name: '笔记', files: ['周一.txt', '同步.log'] },
];

/** Files by their paths; what's in `bin` can still be put back. */
export interface Disk {
    dirs: readonly string[];
    files: readonly string[];
    bin: readonly string[];
}
export const FRESH: Disk = {
    dirs: FOLDERS.map(d => d.name),
    files: [...FOLDERS.flatMap(d => d.files.map(f => `${d.name}/${f}`)), CAT, SOURCE],
    bin: [],
};
export const isLog = (path: string) => path.endsWith('.log');
export const logs = (d: Disk) => d.files.filter(isLog);
export const nameOf = (path: string) => path.slice(path.indexOf('/') + 1);

export const toBin = (d: Disk, path: string): Disk => ({ ...d, files: d.files.filter(f => f !== path), bin: [...d.bin, path] });
export const putBack = (d: Disk, path: string): Disk => ({ dirs: FRESH.dirs.filter(x => d.dirs.includes(x) || path.startsWith(`${x}/`)), files: FRESH.files.filter(f => f === path || d.files.includes(f)), bin: d.bin.filter(f => f !== path) });

/* ── a line of command ── */
export const WORDS = ['rm', 'ls', '-r', '*', '*/', '*.log', CAT] as const;

/** Words as they'd be typed: one that ends in a slash has the next right after it. */
export const typed = (words: readonly string[]) => words.reduce((line, w, i) => line + (i && !words[i - 1].endsWith('/') ? ' ' : '') + w, '');

const fits = (name: string, pattern: string) => (pattern.startsWith('*') ? name.endsWith(pattern.slice(1)) : name === pattern);

/** What a pattern stands for: files and folders, as the shell would list them. */
export function expand(d: Disk, pattern: string): string[] {
    const [first, second, ...more] = pattern.split('/');
    if (more.length) return [];
    const dirs = d.dirs.filter(x => fits(x, first));
    if (second === undefined) return [...dirs, ...d.files.filter(f => !f.includes('/') && fits(f, first))];
    if (second === '') return dirs;
    return d.files.filter(f => f.includes('/') && dirs.includes(f.slice(0, f.indexOf('/'))) && fits(nameOf(f), second));
}

export interface Told {
    disk: Disk;
    /** What the screen prints. */
    out: string;
    /** How many things it dealt with. */
    did: number;
    why: string;
    tone?: 'good' | 'bad';
    /** Every log gone in this one line, and nothing else. */
    clean?: boolean;
}

export function command(d: Disk, words: readonly string[]): Told {
    const [name, ...args] = typed(words).split(' ');
    const still = (out: string, why: string, tone?: 'bad'): Told => ({ disk: d, out, did: 0, why, tone });
    if (name !== 'rm' && name !== 'ls') return still(`${name}：系统没有这条命令`, '命令行的第一个词必须是命令。命令解释程序只能识别已有的命令，用户写错一个字符，该命令就无法执行。', 'bad');
    const deep = args.includes('-r');
    const patterns = args.filter(a => a !== '-r');
    if (name === 'ls') {
        const found = [...new Set(patterns.length ? patterns.flatMap(p => expand(d, p)) : [...d.dirs, ...d.files.filter(f => !f.includes('/'))])];
        if (!found.length) return still(`${patterns.join(' ')}：没有匹配的文件`, '命令的参数没有匹配到任何名称。`ls` 只显示名称，磁盘的内容没有任何变化。');
        const seen = !patterns.length ? '命令没有指明对象，系统因此列出当前目录的内容。' : found.some(f => d.dirs.includes(f)) ? `匹配的 ${found.length} 项之中含有文件夹，\`rm\` 不加 \`-r\` 就不能删除它们。` : `与该模式匹配的共有 ${found.length} 项，用户如果改用 \`rm\`，系统删除的就是这些文件。`;
        return { disk: d, out: (deep ? found.reverse() : found).join('  '), did: found.length, why: `\`ls\` 只显示名称，不删除文件。${seen}` };
    }
    if (!patterns.length) return still('rm：没有指明对象', '命令本身正确，但它没有指明应当删除的对象。');
    const found = [...new Set(patterns.flatMap(p => expand(d, p)))];
    if (!found.length) return still(`${patterns.join(' ')}：没有匹配的文件`, patterns.includes('*.log') && logs(d).length ? `\`*.log\` 只匹配当前目录中的文件，而日志都在下一级的文件夹中。${deep ? '`-r` 使系统删除文件夹及其内容，并不扩大匹配的范围。' : ''}` : '命令的参数没有匹配到任何名称，系统因此没有删除文件。');
    const folders = found.filter(f => d.dirs.includes(f));
    const dirs = deep ? d.dirs.filter(x => !folders.includes(x)) : d.dirs;
    const files = d.files.filter(f => !found.includes(f) && (!f.includes('/') || dirs.includes(f.slice(0, f.indexOf('/')))));
    const gone = d.files.filter(f => !files.includes(f));
    const lost = gone.filter(f => !isLog(f));
    const kept = folders.length && !deep;
    const out = [gone.length || !kept ? `系统删除了 ${gone.length} 个文件${deep && folders.length ? `、${folders.length} 个文件夹` : ''}` : '', kept ? `${folders.length} 个文件夹未删除：缺少 -r` : ''].filter(Boolean).join('  ');
    const base = { disk: { ...d, dirs, files }, out, did: gone.length + (deep ? folders.length : 0) };
    if (lost.length) {
        const cat = lost.includes(CAT);
        const one = cat ? '猫的照片已被删除' : lost.length === 1 ? `${nameOf(lost[0])} 已被删除` : '';
        return { ...base, tone: 'bad', why: `${one}${cat && lost.length > 1 ? '，' : ''}${lost.length > 1 ? `系统共删除了 ${lost.length} 个不属于日志的文件` : ''}。\`rm\` 不要求用户确认，也不把被删除的文件移入废纸篓。` };
    }
    if (!gone.length) return { ...base, tone: 'bad', why: deep ? '这些文件夹中早已没有文件，`-r` 使系统把空文件夹也一并删除。' : '`rm` 不加 `-r` 就不能删除文件夹，文件夹中的文件因此全部保留。' };
    const clean = gone.length === logs(FRESH).length && dirs.length === FRESH.dirs.length && FRESH.files.every(f => isLog(f) || files.includes(f));
    return { ...base, clean, tone: clean ? 'good' : undefined, why: clean ? '用户只用一行命令，就删除了分布在八个文件夹中的八个日志，其他文件没有受到影响。' : `系统删除了 ${gone.length} 个日志。磁盘此前已经不是最初的状态，有些文件早已被删除。` };
}

/* ── a job sheet ── */
export type Card = 'JOB' | 'COMPILE' | 'RUN' | 'PRINT' | 'END' | 'WAIT';
export const CARDS: Record<Card, string> = { JOB: '$JOB', COMPILE: `$COMPILE ${SOURCE}`, RUN: '$RUN', PRINT: '$PRINT', END: '$END', WAIT: '$WAIT 回车' };
/** As they lie on the table. */
export const POOL: readonly Card[] = ['PRINT', 'END', 'COMPILE', 'WAIT', 'JOB', 'RUN'];

export interface Night {
    lines: { at: string; says: string; bad?: boolean }[];
    /** All three steps, and an end to it. */
    done: boolean;
    why: string;
    did: number;
}

/** The sheet read out line by line, overnight, with nobody there to ask. */
export function overnight(sheet: readonly Card[], d: Disk): Night {
    const lines: Night['lines'] = [{ at: '18:00', says: '用户提交并离开' }];
    let did = 0;
    const stop = (at: string, says: string, why: string): Night => ({ lines: [...lines, { at, says, bad: true }], done: false, why, did });
    if (sheet[0] !== 'JOB') return stop('22:10', '首行不是 $JOB，退回作业', '系统依据 `$JOB` 识别一份作业的开始。该语句不在第一行，系统因此退回整份作业，用户等待一夜却没有得到结果。');
    const have = new Set<Card>();
    const time = { COMPILE: '22:12', RUN: '22:15', PRINT: '22:18' };
    for (const [i, card] of sheet.entries()) {
        const left = sheet.length - i - 1;
        if (card === 'WAIT') return stop('22:20', '等待用户按回车', '作业说明书要求用户按回车键，而用户此时并不在场。作业说明书中只能写入无须用户干预的步骤。');
        if (card === 'END') {
            did++;
            const missing = (['COMPILE', 'RUN', 'PRINT'] as const).filter(c => !have.has(c));
            if (missing.length) return stop('22:20', '$END，结束', left ? `系统遇到 \`$END\` 便结束该作业，没有执行后面的 ${left} 行语句。` : `系统只逐条执行作业说明书中的语句，不会补充用户遗漏的步骤。这份说明书缺少 ${missing.map(c => `\`$${c}\``).join('、')}。`);
            return { lines: [...lines, { at: '22:20', says: '$END，结束' }], done: true, did, why: `用户次日取回结果，三个步骤都已完成。作业提交之后，用户没有再作任何干预。${left ? '系统没有执行 `$END` 之后的语句，结果不受影响。' : ''}` };
        }
        if (card === 'COMPILE' && !d.files.includes(SOURCE)) return stop(time.COMPILE, `系统找不到「${SOURCE}」`, `用户已经删除了「${SOURCE}」。作业说明书即使没有错误，系统也找不到可供编译的源程序。`);
        if (card === 'RUN' && !have.has('COMPILE')) return stop(time.RUN, '没有可运行的程序', '源程序尚未编译，系统不能运行它。用户如果在场，可以立即改正错误；用户不在场，作业便停在这一行，用户次日才能得知此事。');
        if (card === 'PRINT' && !have.has('RUN')) return stop(time.PRINT, '没有可打印的结果', '程序尚未算出结果，系统因此无法打印。系统严格按照说明书的次序执行语句，不会自行调换它们。');
        have.add(card);
        did++;
        lines.push(card === 'JOB' ? { at: '22:10', says: '系统调度该作业' } : { at: time[card as keyof typeof time], says: { COMPILE: '编译完成', RUN: '运行完成', PRINT: '打印出 5050' }[card as keyof typeof time] });
    }
    return stop('22:20', '没有 $END，继续读入', '说明书缺少 `$END`，系统不能确定作业在何处结束，因此继续读入，把下一个用户的作业误作这份作业的一部分。');
}
