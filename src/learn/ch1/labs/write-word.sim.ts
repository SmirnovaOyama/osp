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
const theirs = (b: Block) => (b.owner && !b.now ? `「${b.owner}」第 ${b.part} 块` : undefined);

export const aim = (s: State, b: number): State => did(s, { target: b }, s.level === 'bare' ? `写入的目标是 ${Math.floor(b / SECTORS)} 号磁道 ${b % SECTORS} 号扇区，磁头目前位于 ${s.track} 号磁道。` : `写入的目标是 ${b} 号盘块。`);

/* ── the bare machine ── */
const LOST = '磁盘处于忙碌状态，因此没有执行这条命令。';

export function look(s: State): State {
    const busy = Math.max(0, s.busy - 1);
    if (busy) return did(s, { busy, seen: '忙' }, s.sent === undefined ? '磁盘处于忙碌状态，它尚未完成先前的操作。' : '磁盘处于忙碌状态，写操作尚未完成。');
    if (s.sent === undefined) return did(s, { busy, seen: '闲' }, '磁盘处于空闲状态，可以接受命令。');
    return did(s, { busy, seen: '闲', won: true }, `写操作已经完成，「猫」字存放在 ${Math.floor(s.sent / SECTORS)} 号磁道 ${s.sent % SECTORS} 号扇区。`, 'good');
}
export function seek(s: State): State {
    if (s.busy) return did(s, {}, LOST, 'bad');
    const track = Math.floor((s.target ?? 0) / SECTORS);
    return did(s, { track }, `磁头已经移动到 ${track} 号磁道。`);
}
export function turn(s: State): State {
    if (s.busy) return did(s, {}, LOST, 'bad');
    const sector = (s.target ?? 0) % SECTORS;
    return did(s, { sector }, `控制器选定了 ${sector} 号扇区，等待它旋转到磁头下方。`);
}
export const load = (s: State): State => (s.busy ? did(s, {}, LOST, 'bad') : did(s, { loaded: true }, '「猫」字已经存入控制器的数据寄存器。'));
export function write(s: State): State {
    if (s.busy) return did(s, {}, LOST, 'bad');
    const b = s.track * SECTORS + s.sector;
    const hit = theirs(s.disk[b]);
    const change: Partial<State> = { disk: over(s.disk, b, s.loaded ? 'word' : 'zero'), busy: 2, seen: undefined, loaded: false, sent: s.loaded && free(s.disk[b]) ? b : undefined, spoilt: s.spoilt || !!hit };
    if (!s.loaded) return did(s, change, `数据寄存器中没有数据，磁盘因此把${hit ?? ` ${s.track} 号磁道 ${s.sector} 号扇区`}全部写为 0。`, 'bad');
    if (hit) return did(s, change, `「猫」字覆盖了${hit}。磁头停在何处，磁盘就把数据写在何处。`, 'bad');
    return did(s, change, '控制器已经接受写命令。程序必须查询状态，才能确定写操作是否完成。');
}

/* ── on the I/O software ── */
export function writeBlock(s: State): State {
    const b = s.target ?? 0;
    const hit = theirs(s.disk[b]);
    const change: Partial<State> = { disk: over(s.disk, b, 'word'), track: Math.floor(b / SECTORS), sector: b % SECTORS };
    if (hit) return did(s, { ...change, spoilt: true }, `「猫」字覆盖了${hit}。I/O 软件只依据盘块号写入数据，并不检查该盘块属于哪个文件。`, 'bad');
    return did(s, { ...change, won: true }, 'I/O 软件依次查询状态、寻道、选择扇区、传送数据，并等待写操作完成，用户无须关心这些步骤。', 'good');
}

/* ── on files ── */
export const create = (s: State): State => (s.named ? did(s, {}, '「猫.txt」已经存在，系统没有重复创建它。') : did(s, { named: true }, '系统在目录中创建了「猫.txt」，该文件目前没有内容。'));
export function writeFile(s: State): State {
    if (!s.named) return did(s, {}, '「猫.txt」尚不存在，系统因此无法写入数据。', 'bad');
    return put(s, b => `文件系统选取了空闲的 ${b} 号盘块，把它登记在「猫.txt」名下，再调用 I/O 软件写入数据。`);
}
function put(s: State, says: (b: number) => string): State {
    const b = s.disk.findIndex(free);
    return did(s, { disk: over(s.disk, b, 'word'), track: Math.floor(b / SECTORS), sector: b % SECTORS, named: true, won: true }, says(b), 'good');
}

/* ── in a window ── */
export const save = (s: State): State => put(s, () => '用户只需保存一次。窗口软件为文件命名，文件系统创建文件并分配盘块，I/O 软件控制磁盘写入数据。');
