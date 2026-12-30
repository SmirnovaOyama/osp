/* One word written from four heights. The disk underneath is the same one;
   what differs is how much of the work is the reader's own. */

export type Level = 'bare' | 'io' | 'file' | 'window';
export const LEVELS: Level[] = ['bare', 'io', 'file', 'window'];
export const TRACKS = 3;
export const SECTORS = 6;

export interface Block {
    /** Whose it is, and which block of theirs. */
    owner?: string;
    part?: number;
    /** What has been written over it. */
    now?: 'word' | 'zero';
}
const files: [name: string, blocks: number[]][] = [
    ['论文', [0, 1, 2]],
    ['照片', [6, 7, 8, 9]],
    ['账本', [13, 14]],
];
export const DISK: Block[] = Array.from({ length: TRACKS * SECTORS }, (_, b) => {
    const mine = files.find(f => f[1].includes(b));
    return mine ? { owner: mine[0], part: mine[1].indexOf(b) + 1 } : {};
});
export const free = (b: Block) => !b.owner && !b.now;

export interface State {
    level: Level;
    disk: Block[];
    /** How many more looks at the status register before the drive is free. */
    busy: number;
    /** What the last look said. */
    seen?: '忙' | '闲';
    track: number;
    sector: number;
    /** The word is in the data register. */
    loaded: boolean;
    /** The block meant. */
    target?: number;
    /** An empty block the word is on its way to. */
    sent?: number;
    /** The file has been made. */
    named: boolean;
    steps: number;
    says: string;
    tone?: 'good' | 'bad';
    /** The word is on the disk, and nothing of anyone's is lost by it. */
    won: boolean;
    /** Something of someone's is lost. */
    spoilt: boolean;
}
export const start = (level: Level): State => ({
    level,
    disk: DISK,
    busy: level === 'bare' ? 2 : 0,
    track: 0,
    sector: 0,
    loaded: false,
    named: false,
    steps: 0,
    says: '',
    won: false,
    spoilt: false,
});

const did = (s: State, change: Partial<State>, says: string, tone?: State['tone']): State => ({ ...s, ...change, steps: s.steps + 1, says, tone });
const over = (disk: Block[], b: number, now: 'word' | 'zero') => disk.map((x, i) => (i === b ? { ...x, now } : x));
/** Whose it is, while it's still theirs. */
const theirs = (b: Block) => (b.owner && !b.now ? `“${b.owner}”第 ${b.part} 块` : undefined);

export const aim = (s: State, b: number): State => did(s, { target: b }, s.level === 'bare' ? `写到 ${Math.floor(b / SECTORS)} 号磁道 ${b % SECTORS} 号扇区。磁头还没有动。` : `写到 ${b} 号盘块。`);

/* ── the bare machine ── */
const LOST = '磁盘正忙，这条命令它没有理。';

export function look(s: State): State {
    const busy = Math.max(0, s.busy - 1);
    if (busy) return did(s, { busy, seen: '忙' }, s.sent === undefined ? '忙。磁盘手里还有活。' : '忙，还在写。');
    if (s.sent === undefined) return did(s, { busy, seen: '闲' }, '闲着，可以给它命令了。');
    return did(s, { busy, seen: '闲', won: true }, `写完了，“猫”在 ${Math.floor(s.sent / SECTORS)} 号磁道 ${s.sent % SECTORS} 号扇区。`, 'good');
}
export function seek(s: State): State {
    if (s.busy) return did(s, {}, LOST, 'bad');
    const track = Math.floor((s.target ?? 0) / SECTORS);
    return did(s, { track }, `磁头到了 ${track} 号磁道。`);
}
export function turn(s: State): State {
    if (s.busy) return did(s, {}, LOST, 'bad');
    const sector = (s.target ?? 0) % SECTORS;
    return did(s, { sector }, `等 ${sector} 号扇区转到磁头下面。`);
}
export const load = (s: State): State => (s.busy ? did(s, {}, LOST, 'bad') : did(s, { loaded: true }, '“猫”放进了控制器的数据寄存器。'));
export function write(s: State): State {
    if (s.busy) return did(s, {}, LOST, 'bad');
    const b = s.track * SECTORS + s.sector;
    const hit = theirs(s.disk[b]);
    const change: Partial<State> = { disk: over(s.disk, b, s.loaded ? 'word' : 'zero'), busy: 2, seen: undefined, loaded: false, sent: s.loaded && free(s.disk[b]) ? b : undefined, spoilt: s.spoilt || !!hit };
    if (!s.loaded) return did(s, change, `数据寄存器是空的，${hit ?? `${s.track} 号磁道 ${s.sector} 号扇区`}写成了一片零。`, 'bad');
    if (hit) return did(s, change, `“猫”盖掉了${hit}。磁头停在哪，它就写在哪。`, 'bad');
    return did(s, change, '命令发出去了。写没写完，得自己去问。');
}

/* ── on the I/O software ── */
export function writeBlock(s: State): State {
    const b = s.target ?? 0;
    const hit = theirs(s.disk[b]);
    const change: Partial<State> = { disk: over(s.disk, b, 'word'), track: Math.floor(b / SECTORS), sector: b % SECTORS };
    if (hit) return did(s, { ...change, spoilt: true }, `“猫”盖掉了${hit}。给了盘块号它就写，不问那是谁的。`, 'bad');
    return did(s, { ...change, won: true }, '查状态、寻道、选扇区、送数据、等它写完，I/O 软件都替你做了。', 'good');
}

/* ── on files ── */
export const create = (s: State): State => (s.named ? did(s, {}, '已经有“猫.txt”了。') : did(s, { named: true }, '目录里多了“猫.txt”，还是空的。'));
export function writeFile(s: State): State {
    if (!s.named) return did(s, {}, '没有叫“猫.txt”的文件。', 'bad');
    return put(s, b => `文件系统挑了一块空的，${b} 号盘块，记在“猫.txt”名下，再叫 I/O 软件去写。`);
}
function put(s: State, says: (b: number) => string): State {
    const b = s.disk.findIndex(free);
    return did(s, { disk: over(s.disk, b, 'word'), track: Math.floor(b / SECTORS), sector: b % SECTORS, named: true, won: true }, says(b), 'good');
}

/* ── in a window ── */
export const save = (s: State): State => put(s, () => '起名字、建文件、找空盘块、叫磁盘写，下面三层一层层接着做完了。');
