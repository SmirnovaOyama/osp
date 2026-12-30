/* The kernel's side of a program that copies a file: each call is really
   carried out on the screen, the keyboard, memory or the disk, and gives back
   what it would. Calls in the wrong order fail the way they do in life, and
   some go through without a word and do harm all the same. */

export type Disk = 'plain' | 'same' | 'full';
export type FileId = 'src' | 'out';
export type Thing = 'screen' | 'keys' | 'memory' | FileId;
export type Verb = 'open' | 'creat' | 'unlink' | 'read' | 'write' | 'close' | 'alloc' | 'exit0' | 'exit1';
/** What 64 KB hold: the cat, an older picture, nothing but zeros, or the half that still fitted. */
export type Stuff = 'cat' | 'old' | 'zero' | 'half';
export type Told = 'ask' | 'busy' | 'done' | 'full' | 'error';

export const SIZE = 64;
export const NAME: Record<FileId, string> = { src: '猫.jpg', out: '猫-备份.jpg' };
export const FILES: readonly FileId[] = ['src', 'out'];

/** What each call can be asked about; those that end the program are asked of no one thing. */
export const FITS: Record<Verb, readonly Thing[]> = {
    open: FILES,
    creat: FILES,
    unlink: FILES,
    read: ['keys', ...FILES],
    write: ['screen', ...FILES],
    close: FILES,
    alloc: ['memory'],
    exit0: [],
    exit1: [],
};

export interface File {
    /** Its parts of 64 KB, in order; none at all if there's no such file. */
    holds: readonly Stuff[] | null;
    /** How it's open, under which number, and how many parts have been read. */
    open: { fd: number; way: 'r' | 'w'; at: number } | null;
}

export interface Call {
    text: string;
    /** What came back. A program that has ended gets nothing. */
    ret: string;
    /** The kernel said no. */
    failed: boolean;
    /** It said no, or nobody gained by it. */
    bad: boolean;
    says: string;
}

export interface State {
    disk: Disk;
    files: Record<FileId, File>;
    room: number;
    memory: number;
    told: Told | null;
    typed: 'names' | 'enter' | null;
    names: boolean;
    buf: Stuff | null;
    /** The last failure not made good since. */
    fault: Verb | null;
    /** The cat was being written out when the disk filled up. */
    noRoom: boolean;
    exit: 0 | 1 | null;
    calls: readonly Call[];
}

export const start = (disk: Disk): State => ({
    disk,
    files: { src: { holds: ['cat'], open: null }, out: { holds: disk === 'same' ? ['old'] : null, open: null } },
    room: disk === 'full' ? SIZE / 2 : SIZE * 3,
    memory: SIZE * 3,
    told: null,
    typed: null,
    names: false,
    buf: null,
    fault: null,
    noRoom: false,
    exit: null,
    calls: [],
});

const weigh = (x: Stuff) => (x === 'half' ? SIZE / 2 : SIZE);
export const sizeOf = (f: File) => (f.holds ?? []).reduce((s, x) => s + weigh(x), 0);
const only = (f: File, x: Stuff) => f.holds?.length === 1 && f.holds[0] === x;
export const copied = (s: State) => only(s.files.src, 'cat') && only(s.files.out, 'cat');
const opened = (s: State) => FILES.filter(f => s.files[f].open);
/** From end to end without a slip. */
export const clean = (s: State) => s.exit === 0 && copied(s) && s.told === 'done' && !opened(s).length && s.calls.every(c => !c.bad);
/** The cat didn't fit on the disk, the user was told, and so was the system; and the cat itself is still there. */
export const owned = (s: State) => s.exit === 1 && s.noRoom && s.told === 'full' && only(s.files.src, 'cat');

export const WORDS: Record<Told, string> = {
    ask: '程序需要原文件和新文件的名称。',
    busy: '文件尚未复制完毕。',
    done: '文件已经复制完毕。',
    full: '复制失败：磁盘空间不足。',
    error: '程序出错，复制尚未完成。',
};

/** What the program has to say for itself just now. */
const word = (s: State): Told => (!s.names ? 'ask' : copied(s) ? 'done' : s.noRoom ? 'full' : s.fault ? 'error' : 'busy');

type Came = Partial<Omit<State, 'calls'>> & { ret: string; says: string; failed?: boolean; bad?: boolean };
const no = (says: string): Came => ({ ret: '-1', says, failed: true, bad: true });

function onFile(s: State, verb: Verb, id: FileId): Came {
    const f = s.files[id];
    const name = `\`${NAME[id]}\``;
    const put = (x: Partial<File>) => ({ ...s.files, [id]: { ...f, ...x } });
    const free = [3, 4].find(n => FILES.every(x => s.files[x].open?.fd !== n))!;
    const byName = verb === 'open' || verb === 'creat' || verb === 'unlink';
    if (byName && !s.names) return no('程序传给内核的文件名为空，因为它尚未从用户那里取得文件的名称。');
    switch (verb) {
        case 'open':
            if (!f.holds) return no(`磁盘上没有 ${name}，内核无法打开它。`);
            if (f.open) return no(`${name} 已经处于打开状态，程序可以直接使用文件号 ${f.open.fd}。`);
            return { files: put({ open: { fd: free, way: 'r', at: 0 } }), ret: String(free), says: `内核找到 ${name}，确认程序有权读取它，并返回文件号 ${free}。程序此后凭这一编号读取该文件。` };
        case 'creat':
            if (f.holds) return no(`磁盘上已有 ${name}，内核拒绝覆盖它。在 UNIX 系统中，\`creat\` 会直接清空原有的文件。`);
            return { files: put({ holds: [], open: { fd: free, way: 'w', at: 0 } }), ret: String(free), says: `内核创建了空文件 ${name}，并返回文件号 ${free}，程序随后可以向该文件写入数据。` };
        case 'unlink': {
            if (!f.holds) return no(`磁盘上没有 ${name}，内核没有可以删除的文件。`);
            if (f.open) return no(`${name} 仍处于打开状态，内核拒绝删除正在使用的文件。`);
            const lost = id === 'src';
            const says = lost ? '内核删除了用户的原图。它只执行程序的请求，无从得知程序的本意是复制文件。' : f.holds.includes('old') ? `内核删除了旧的 ${name}，程序可以重新使用这一名称。` : `内核删除了 ${name}，并收回了它所占用的磁盘空间。`;
            return { files: put({ holds: null }), room: s.room + sizeOf(f), ret: '0', bad: lost, says };
        }
        case 'close':
            if (!f.open) return no(`${name} 没有打开，程序没有可以归还的文件号。`);
            return { files: put({ open: null }), ret: '0', says: `内核收回了文件号 ${f.open.fd}，程序不再占用 ${name}。` };
        case 'read': {
            if (!f.open) return no(`${name} 没有打开，程序没有它的文件号，内核因此无法确定读取的对象。`);
            if (f.open.way === 'w') return no(`程序以写方式打开了 ${name}，因此不能从中读取数据。`);
            if (!s.buf) return no('程序尚未申请缓冲区，内核无处存放读出的数据。');
            const next = f.holds![f.open.at];
            if (!next) return { ret: '0', says: `程序已经读到 ${name} 的末尾，这一次没有读到任何字节。` };
            return { files: put({ open: { ...f.open, at: f.open.at + 1 } }), buf: next, ret: `${weigh(next)} KB`, says: `内核从磁盘读取了 ${weigh(next)} KB 数据，并把它们存入缓冲区。${next === 'cat' ? '程序由此取得了原图。' : '然而，这些数据不是用户要的那张图片。'}`, bad: next !== 'cat' };
        }
        default: {
            if (!f.open) return no(`${name} 没有打开，程序没有它的文件号，内核因此无法确定写入的对象。`);
            if (f.open.way === 'r') return no(`程序以读方式打开了 ${name}，因此不能向它写入数据。`);
            if (!s.buf) return no('程序尚未申请缓冲区，因此没有数据可以写入。');
            const need = weigh(s.buf);
            if (s.room < need) {
                // As much as fits does go in, and the picture is cut there.
                const cut = s.buf === 'cat' && s.room === SIZE / 2;
                return { ...no(`磁盘空间不足。${cut ? `程序要写入 ${need} KB，内核写入 ${s.room} KB 之后磁盘已满，备份只有图片的上半部分。` : `程序要写入 ${need} KB，而磁盘只剩 ${s.room} KB。`}`), ...(cut && { files: put({ holds: [...f.holds!, 'half'] }), room: 0, noRoom: true }) };
            }
            const again = f.holds!.length > 0;
            const says = again ? '内核把数据追加到该文件的末尾，文件的内容因此不再是一张正确的图片。' : s.buf === 'cat' ? `内核把缓冲区中的 ${need} KB 数据写入了磁盘。` : `内核并不检查数据的内容，因此完成了写操作，没有报告错误。然而，缓冲区中的数据${s.buf === 'zero' ? '全部是 0' : '不是用户要的那张图片'}。`;
            return { files: put({ holds: [...f.holds!, s.buf] }), room: s.room - need, noRoom: false, ret: `${need} KB`, bad: again || s.buf !== 'cat', says };
        }
    }
}

function leave(s: State, code: 0 | 1): Came {
    const out = s.files.out.holds;
    const open = opened(s).length;
    const good = copied(s);
    const lost = !only(s.files.src, 'cat');
    // All that was the program's goes back to the kernel.
    const files = { src: { ...s.files.src, open: null }, out: { ...s.files.out, open: null } };
    const end = (bad: boolean, says: string): Came => ({ files, names: false, buf: null, memory: start(s.disk).memory, exit: code, ret: '', bad, says });
    if (code === 1) {
        if (good) return end(true, '备份是完整的，程序却报告了失败，系统会因此误以为复制没有完成。');
        if (lost) return end(true, '程序以退出码 1 报告了失败，但用户的原图也已经不存在。');
        if (s.told === 'error') return end(false, '复制没有完成，但程序如实作了报告：屏幕显示了出错信息，退出码 1 通知了系统。');
        if (s.noRoom && s.told === 'full') return end(false, `用户从屏幕得知磁盘已满，系统从退出码 1 得知复制失败。${out ? '磁盘上仍留有不完整的备份，程序最好先删除它再退出。' : '程序还删除了不完整的备份，妥善完成了善后工作。'}`);
        return end(true, s.noRoom ? '退出码报告了失败，但程序没有在屏幕上说明原因，用户只看到程序已经终止。' : '程序没有完成复制便退出了，但退出码 1 如实报告了失败。');
    }
    if (good) {
        if (s.told !== 'done') return end(true, '备份是完整的，但程序没有在屏幕上说明结果，用户无从得知复制是否成功。');
        if (open) return end(true, `复制已经完成，但还有 ${open} 个文件没有关闭。程序退出时，内核代它关闭了文件；如果程序长期不退出，它就会一直占用这些文件。`);
        const slips = s.calls.filter(c => c.bad).length;
        return end(false, slips ? `程序完成了复制，两个文件的内容完全相同，但其间有 ${slips} 次调用失败或者多余。` : `程序没有任何失误，它为复制一个文件共进入内核 ${s.calls.length + 1} 次。`);
    }
    if (lost) return end(true, '程序报告了正常结束，但用户的原图已经不存在。');
    const state = !out ? '备份并不存在' : !out.length ? '备份是空文件' : out.length > 1 ? '备份的内容不正确' : { half: '备份只有图片的上半部分', zero: '备份的内容全部是 0', old: '备份仍是旧的图片', cat: '' }[out[0]];
    return end(true, `程序报告了正常结束，系统据此认为复制已经成功，然而${state}。`);
}

const said = (s: State, verb: Verb, on: Thing | null) => {
    const file = on === 'src' || on === 'out' ? on : null;
    const it = file ? (verb === 'open' || verb === 'creat' || verb === 'unlink' ? (s.names ? NAME[file] : '""') : (s.files[file].open ? `${s.files[file].open.fd}` : NAME[file])) : { screen: '屏幕', keys: '键盘', memory: `${SIZE} KB` }[on as 'screen' | 'keys' | 'memory'];
    return verb === 'exit0' || verb === 'exit1' ? `exit(${verb === 'exit0' ? 0 : 1})` : `${verb}(${it})`;
};

function answer(s: State, verb: Verb, on: Thing | null): Came {
    if (verb === 'exit0' || verb === 'exit1') return leave(s, verb === 'exit0' ? 0 : 1);
    if (on === 'src' || on === 'out') return onFile(s, verb, on);
    if (on === 'screen') {
        const told = word(s);
        const says = { ask: '屏幕由内核管理，因此程序请求内核显示这句提示。', busy: '用户得知复制尚未完成，继续等待结果。', done: '用户得知文件已经复制完毕。', full: '用户得知失败的原因是磁盘已满，而不是程序发生故障。', error: '用户得知程序出现了错误。' }[told];
        return { told, ret: '完成', says };
    }
    if (on === 'keys') {
        if (s.names) return { typed: 'enter', ret: '0 个字符', bad: true, says: '程序已经取得两个文件名。用户没有其他内容需要输入，只按了回车键。' };
        if (s.told !== 'ask') return { typed: 'enter', ret: '0 个字符', bad: true, says: '屏幕上没有任何提示，用户不知道应当输入什么，只按了回车键。' };
        return { typed: 'names', names: true, ret: '两个文件名', says: '程序在用户输入期间一直处于等待状态。内核接收按键，并把两个文件名交给程序。' };
    }
    if (s.memory < SIZE) return no(`内存不足，内核无法再分配 ${SIZE} KB。`);
    if (s.buf) return { memory: s.memory - SIZE, buf: 'zero', ret: '新地址', bad: true, says: '程序又申请了一块内存，却只保存了新的地址。原来的一块仍占用内存，程序再也无法访问其中的数据。' };
    return { memory: s.memory - SIZE, buf: 'zero', ret: '地址', says: `内核分配了 ${SIZE} KB 内存，把它清零，并向程序返回地址。缓冲区的大小与文件相同。` };
}

/** One trip into the kernel and back. */
export function call(s: State, verb: Verb, on: Thing | null): State {
    if (s.exit !== null || (on ? !FITS[verb].includes(on) : FITS[verb].length > 0)) return s;
    const { ret, says, failed = false, bad = false, ...next } = answer(s, verb, on);
    // A call that works makes good its own earlier failure.
    const fault = failed ? verb : s.fault === verb ? null : s.fault;
    return { ...s, ...next, fault, calls: [...s.calls, { text: said(s, verb, on), ret, failed, bad, says }] };
}
