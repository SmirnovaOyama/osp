/* A pipe that holds eight bytes, one process at each end. An operation may
   stop whoever asked for it, and may set the other one going again. */

export const ROOM = 8;
/** What the writer has to send, over and over. None is longer than the pipe. */
export const WORDS = ['HELLO', 'OS', 'KERNEL', 'PROCESS', 'PIPE', 'SIGNAL', 'IO', 'BUFFER', 'UNIX', 'THREAD'];

export type Op = 'write' | 'read' | 'closeW' | 'closeR';
export type Writer = 'run' | 'block' | 'dead';
export type Reader = 'run' | 'block' | 'end';

export interface Byte {
    /** Which message it was in, and where: no two bytes share one. */
    id: string;
    ch: string;
}
export interface Pipe {
    /** The oldest first. */
    bytes: readonly Byte[];
    /** What the writer hasn't written yet: a whole message, or the rest of one when it's blocked. */
    hand: readonly Byte[];
    /** Messages begun since the first pipe was opened, the one in hand included. */
    begun: number;
    writer: Writer;
    reader: Reader;
    /** How many bytes a blocked reader asked for. */
    want: number;
    openW: boolean;
    openR: boolean;
    /** What each read brought. */
    got: readonly (readonly Byte[])[];
}
export interface Outcome {
    pipe: Pipe;
    says: string;
    /** Who had been blocked and was woken. */
    woke?: 'writer' | 'reader';
    /** One end was closed, and the other has just met with it. */
    told?: boolean;
}

const message = (n: number): Byte[] => [...WORDS[n % WORDS.length]].map((ch, i) => ({ id: `${n}.${i}`, ch }));
/** A new empty pipe; `begun` messages were taken up before it. */
export const open = (begun = 0): Pipe => ({ bytes: [], hand: message(begun), begun: begun + 1, writer: 'run', reader: 'run', want: 0, openW: true, openR: true, got: [] });

export const over = (p: Pipe) => p.writer === 'dead' || p.reader === 'end' || (!p.openW && !p.openR);
export const can = (p: Pipe, op: Op) => !over(p) && (op === 'write' || op === 'closeW' ? p.openW && p.writer === 'run' : p.openR && p.reader === 'run');

/** As much of what's in hand as there's room for; all of it, and the next message is taken up. */
function put(p: Pipe): Pipe {
    const n = Math.min(ROOM - p.bytes.length, p.hand.length);
    const bytes = [...p.bytes, ...p.hand.slice(0, n)];
    if (n < p.hand.length) return { ...p, bytes, hand: p.hand.slice(n), writer: 'block' };
    return { ...p, bytes, hand: message(p.begun), begun: p.begun + 1, writer: 'run' };
}
const take = (p: Pipe, n: number): Pipe => ({ ...p, bytes: p.bytes.slice(n), got: [...p.got, p.bytes.slice(0, n)], reader: 'run', want: 0 });

function write(p: Pipe): Outcome {
    const size = p.hand.length;
    const room = ROOM - p.bytes.length;
    if (!p.openR) return { pipe: { ...p, writer: 'dead' }, told: true, says: '读端已经关闭，数据不再有接收者。系统向写进程发送 SIGPIPE 信号，写进程因此终止。' };
    const next = put(p);
    if (p.reader === 'block') {
        const pipe = take(next, p.want);
        return { pipe, woke: 'reader', says: `写进程写入 ${size} 个字节。数据到达之后，系统唤醒读进程，读进程取走 ${pipe.got[pipe.got.length - 1].length} 个字节并继续执行。` };
    }
    if (next.writer === 'block') return { pipe: next, says: room ? `管道只能再容纳 ${room} 个字节。写进程写满管道之后，还有 ${size - room} 个字节没有写入，因此阻塞。` : `管道已满，写进程不能写入任何字节，因此带着全部 ${size} 个字节阻塞。` };
    if (size === room) return { pipe: next, says: '写进程恰好写满管道。它的数据已经全部写入，因此它继续执行，下一次写入时才会阻塞。' };
    return { pipe: next, says: `管道的空闲空间足以容纳这 ${size} 个字节。写进程写完数据之后继续执行，读进程不受影响。` };
}

function read(p: Pipe, n: number): Outcome {
    const had = p.bytes.length;
    if (!had && !p.openW) return { pipe: { ...p, reader: 'end' }, told: true, says: '管道为空，写端也已经关闭。读取操作返回 0，读进程由此得知数据已经结束。' };
    if (!had) return { pipe: { ...p, reader: 'block', want: n }, says: '管道为空，但是写端仍然打开，数据以后还可能到达。读进程因此阻塞，等待写进程写入数据。' };
    const k = Math.min(n, had);
    const left = take(p, n);
    if (p.writer === 'block') {
        const pipe = put(left);
        if (pipe.writer === 'block') return { pipe, woke: 'writer', says: `读进程取走 ${k} 个字节，系统唤醒写进程。写进程写入 ${k} 个字节之后，管道再次写满，写进程又一次阻塞。` };
        return { pipe, woke: 'writer', says: `读进程取走 ${k} 个字节，系统唤醒写进程。空闲空间足以容纳其余 ${p.hand.length} 个字节，写进程写完之后继续执行。` };
    }
    if (had < n) return { pipe: left, says: `管道中只有 ${had} 个字节。读进程取走现有的字节之后继续执行，它并不等待所缺的 ${n - had} 个字节。` };
    return { pipe: left, says: `读进程取走 ${k} 个字节，然后继续执行。写进程没有等待空闲空间，因此不受影响。` };
}

function closeW(p: Pipe): Outcome {
    const pipe = { ...p, openW: false };
    const n = p.bytes.length;
    if (p.reader === 'block') return { pipe: { ...pipe, reader: 'end', want: 0 }, woke: 'reader', told: true, says: '写端关闭之后，数据不会再到达。系统唤醒读进程，读取操作返回 0，读进程得知数据已经结束。' };
    if (!p.openR) return { pipe, says: '管道的两端都已经关闭，系统撤销了管道。两个进程继续执行，写进程没有得知读端早已关闭。' };
    return { pipe, says: n ? `写进程关闭了写端，它自己继续执行。管道中的 ${n} 个字节仍然保留，读进程可以继续读取。` : '写进程关闭了写端，它自己继续执行。读进程下一次读取管道时，才会得知数据已经结束。' };
}

function closeR(p: Pipe): Outcome {
    const pipe = { ...p, openR: false };
    const n = p.bytes.length;
    if (p.writer === 'block') return { pipe: { ...pipe, writer: 'dead' }, told: true, says: '读端关闭之后，数据不再有接收者。系统向阻塞的写进程发送 SIGPIPE 信号，写进程因此终止。' };
    if (!p.openW) return { pipe, says: n ? `管道的两端都已经关闭，系统撤销了管道，其中的 ${n} 个字节随之丢失。两个进程继续执行。` : '管道的两端都已经关闭，系统撤销了管道。两个进程继续执行，但是读进程没有读到结尾。' };
    return { pipe, says: `读进程关闭了读端，${n ? `管道中的 ${n} 个字节再也无法读出。` : '它自己继续执行。'}写进程暂时不受影响，它下一次写入时才会收到信号。` };
}

/** What comes of an operation that `can` be asked for; `n` is how much to read. */
export const act = (p: Pipe, op: Op, n: number): Outcome => (op === 'write' ? write(p) : op === 'read' ? read(p, n) : op === 'closeW' ? closeW(p) : closeR(p));

export function asked(p: Pipe, op: Op, n: number): string {
    const what = {
        write: `写进程请求写入 ${p.hand.length} 个字节，管道中存有 ${p.bytes.length} 个字节。`,
        read: `读进程请求读取 ${n} 个字节，管道中存有 ${p.bytes.length} 个字节。`,
        closeW: '写进程请求关闭写端。',
        closeR: '读进程请求关闭读端。',
    }[op];
    return `${what}操作完成之后，两个进程各处于何种状态？`;
}
