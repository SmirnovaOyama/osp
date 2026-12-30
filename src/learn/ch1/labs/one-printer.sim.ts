/* Two documents and one printer that cuts its paper every four lines. A press
   takes a process one step on; what a step is depends on how the printer is
   shared: straight to it, only while holding it, or to a file on disk that
   a third process prints. */

export type Way = 'bare' | 'lock' | 'spool';

export const DOCS = [
    { name: '甲', about: '关雎', lines: ['关关雎鸠', '在河之洲', '窈窕淑女', '君子好逑'] },
    { name: '乙', about: '蒹葭', lines: ['蒹葭苍苍', '白露为霜', '所谓伊人', '在水一方'] },
] as const;
export const PAGE = 4;

export interface Line {
    who: number;
    n: number;
}
type Pair<T> = readonly [T, T];

export interface State {
    way: Way;
    /** Lines each has let go of, to the printer or to its file. */
    wrote: Pair<number>;
    printed: readonly Line[];
    /** Who has the printer (`lock`), who stands outside, who has given it back. */
    holder?: number;
    outside?: number;
    freed: Pair<boolean>;
    /** Steps the other took while this one stood outside. */
    waited: Pair<number>;
    /** Finished files, in the order they'll be printed (`spool`). */
    files: readonly number[];
    /** One went on while the other's document was still on its way. */
    together: boolean;
    said: string;
    tone?: 'good' | 'bad';
}

export const start = (way: Way): State => ({ way, wrote: [0, 0], printed: [], freed: [false, false], waited: [0, 0], files: [], together: false, said: '' });

const put = <T,>(p: Pair<T>, i: number, v: T): Pair<T> => (i ? [p[0], v] : [v, p[1]]);
const name = (who: number) => `进程${DOCS[who].name}`;
const text = (l: Line) => DOCS[l.who].lines[l.n];

export type Doing = 'ask' | 'line' | 'free' | 'wait' | 'done';
/** What the next step of `who` is. */
export function doing(s: State, who: number): Doing {
    if (s.way !== 'lock') return s.wrote[who] < PAGE ? 'line' : 'done';
    if (s.freed[who]) return 'done';
    if (s.outside === who) return 'wait';
    if (s.holder !== who) return 'ask';
    return s.wrote[who] < PAGE ? 'line' : 'free';
}

/** The sheets as the printer cuts them. */
export const sheets = (s: State): Line[][] => [s.printed.slice(0, PAGE), s.printed.slice(PAGE)].filter(x => x.length);
export const mixed = (sheet: readonly Line[]) => sheet.some(l => l.who !== sheet[0].who);
export const readable = (s: State) => sheets(s).filter(x => x.length === PAGE && !mixed(x)).length;
export const over = (s: State) => s.printed.length === 2 * PAGE && (s.way !== 'lock' || s.freed.every(Boolean));

const say = (s: State, said: string, tone?: State['tone']): State => ({ ...s, said, tone });

export function press(s: State, who: number): State {
    const what = doing(s, who);
    const other = 1 - who;
    if (what === 'wait' || what === 'done') return s;
    const next: State = {
        ...s,
        waited: s.outside === other ? put(s.waited, other, s.waited[other] + 1) : s.waited,
        together: s.together || (s.wrote[other] > 0 && s.printed.filter(l => l.who === other).length < PAGE),
    };
    if (what === 'ask')
        return s.holder === undefined
            ? say({ ...next, holder: who }, `打印机处于空闲状态，系统把它分配给${name(who)}。`)
            : say({ ...next, outside: who }, `${name(other)}尚未释放打印机，${name(who)}因此进入等待队列。`);
    if (what === 'free') {
        const out: State = { ...next, freed: put(s.freed, who, true), holder: s.outside, outside: undefined };
        if (over(out)) {
            const slow = out.waited.findIndex(n => n > 0);
            return slow < 0 ? say(out, `两份文档都完整。${name(who)}申请打印机时，${name(other)}已经释放了它，因此双方都没有等待。`, 'good') : say(out, `两份文档都完整，但${name(slow)}为此等待了 ${out.waited[slow]} 步，它在等待期间不能执行任何操作。`, 'good');
        }
        return say(out, s.outside === undefined ? `${name(who)}使用完毕，释放了打印机。` : `${name(who)}使用完毕，释放了打印机，系统随即把它分配给正在等待的${name(other)}。`);
    }
    const line = { who, n: s.wrote[who] };
    const wrote = put(s.wrote, who, line.n + 1);
    if (s.way === 'spool') {
        if (wrote[who] < PAGE) return say({ ...next, wrote }, `${name(who)}把「${text(line)}」写入了磁盘上属于自己的文件。`);
        return say({ ...next, wrote, files: [...s.files, who] }, s.files.length ? `${name(who)}也写完了文件，该文件排在${name(other)}的文件之后。${name(who)}无须等待打印，可以继续执行其他工作。` : `${name(who)}写完了文件，进程丙负责打印该文件。${name(who)}无须等待打印，可以继续执行其他工作。`);
    }
    const out: State = { ...next, wrote, printed: [...s.printed, line] };
    if (s.way === 'lock') return say(out, wrote[who] === PAGE ? `${name(who)}打印完毕，但尚未释放打印机，因此打印机仍然归它独占。` : `${name(who)}独占打印机，打印了一行。`);
    const all = sheets(out);
    const page = all[all.length - 1];
    if (page.length === PAGE && mixed(page)) return say(out, `第${all.length === 1 ? '一' : '二'}张纸上依次印着「${page.map(text).join('，')}」。两份文档的内容互相混杂，无法阅读。`, 'bad');
    if (over(out)) return say(out, '两份文档都完整，但这只是巧合。系统没有限制进程使用打印机，内容以后仍有可能混杂。');
    if (mixed(page)) return say(out, `系统没有限制进程使用打印机，「${text(line)}」因此印在了含有${name(other)}内容的纸上。`, 'bad');
    return say(out, `打印机把「${text(line)}」印在了纸上。`);
}

/** The third process prints a line of the first finished file. */
export function serve(s: State): State {
    const [who] = s.files;
    if (who === undefined) return s;
    const n = s.printed.filter(l => l.who === who).length;
    const out: State = { ...s, printed: [...s.printed, { who, n }], files: n + 1 === PAGE ? s.files.slice(1) : s.files };
    if (!over(out)) return out;
    return say(out, s.together ? '两份文档都完整，两个进程也都没有等待，因为打印机始终只由进程丙使用。' : `两份文档都完整。然而${name(who)}直到${name(1 - who)}的文档全部印完才开始写入文件，这种等待并无必要。`, 'good');
}
