import { useEffect, useMemo, type ReactNode } from 'react';
import { CodePad, ENTER, Foot, RUB, RunRow, ink, play, useDraft, useLevel, useReel, useSpoken, type PadKey, type Sound, type Speech } from '../../kit';
import { BEFORE, BUFFER, COPY, LEVELS, PHOTO, START, fresh, judge, sizeOf, type Frame, type Slice } from './copy-file.sim';

/* The reader writes the program that copies a photograph. What's copied can be
   seen: lying on the disk, going through the buffer 64 KB at a time, cut off
   where the disk was full, and gone where the power failed before its time. */

const [NEW, OLD, TEMP, CPU] = [1, 5, 6, 10];
const NAMES = { in: NEW };
/** Among the pieces what's written stands in a condition as well, and it's no less a call there. */
const DEEDS = { ...NAMES, write: 2 };
const WHILE: PadKey = { text: 'while (│) ', show: 'while' };
const IF: PadKey = { text: 'if (│) ', show: 'if' };
const READ: PadKey = { text: 'read(in)', show: 'read' };
const WRITE: PadKey = { text: 'write(out, │)', show: 'write' };
const call = (name: string, args = '│'): PadKey => ({ text: `${name}(${args});`, show: name });
const file = (name: string): PadKey => ({ text: `"${name}"`, show: name });
const BLOCK: PadKey = { text: '{│}', show: '{ }' };
const COMMA: PadKey = { text: ', ', show: ',' };
const LAST: readonly PadKey[] = [BLOCK, ';', ENTER, RUB];
const KEYS: readonly (readonly PadKey[])[] = [
    [WHILE, READ, WRITE, call('creat'), file(COPY), 'out', 'n', ...LAST],
    [WHILE, IF, READ, WRITE, call('unlink'), call('exit'), file(COPY), 'n', ...LAST],
    // By now there's a loop that reads, and then a test of what was written: without their keys the others fit into two rows.
    [IF, WRITE, call('unlink'), call('rename'), call('exit'), file(COPY), file('临时'), COMMA, 'n', BLOCK, ENTER, RUB],
    [WRITE, call('unlink'), call('rename'), call('fsync', 'out'), call('exit'), file(COPY), file('临时'), COMMA, 'n', BLOCK, ENTER, RUB],
];
const ENDS: readonly (readonly [string, string])[] = [
    ['unlink(x)', '删除'],
    ['exit(0)', '成功'],
    ['exit(1)', '失败'],
];
const WORDS: readonly (readonly (readonly [string, string])[])[] = [
    [
        ['creat(x)', '新建文件 x'],
        ['read(in)', '至多 64 KB，结果为实际读出的数量'],
        ['write(out, n)', '结果为实际写入的数量'],
    ],
    [['write(out, n)', '结果为实际数量'], ['-1', '调用失败'], ...ENDS],
    [...ENDS, ['rename(x, y)', 'x 改名为 y'], ['-1', '调用失败']],
    [...ENDS, ['rename(x, y)', '改名'], ['fsync(out)', '数据到达磁盘']],
];

/** A call whose outcome is asked for is still a call: it's told of as the deed it is, and then as what came of it. */
const SAYS = {
    creat: '新建文件 ①，结果',
    '=creat': '新建文件 ②',
    'read(in)': '从照片读出一段，实际数量',
    'read(in);': '从照片读出一段',
    '=read(in)': '从照片读出 ① KB',
    write: '向新文件写入 ② KB，实际数量',
    'write;': '向新文件写入 ② KB',
    '=write': '向新文件写入 ③ KB，实际数量为 ①',
    unlink: '删除 ①，结果',
    'unlink;': '删除 ①',
    rename: '把 ① 改名为 ②，结果',
    'rename;': '把 ① 改名为 ②',
    'fsync(out);': '使新文件到达磁盘',
    'exit(0);': '报告成功并结束',
    'exit(1);': '报告失败并结束',
};
const CALLED = { creat: '「新建文件」', read: '「从照片读出」', write: '「向新文件写入」', unlink: '「删除」', rename: '「改名」', fsync: '「使新文件到达磁盘」', exit: '「结束」' };
/** The pieces, in the order they come into use: on a later level, or another day, each lies where it lay. The keys
 *  come in an order of their own, so none of theirs is taken; the space in front is what tells these from those. */
const PIECES = ['while (│)', 'n = read(in);', 'write(out, │);', 'out = creat(│);', 'if (│)', 'unlink(│);', 'exit(1);', 'rename(│, │);', 'fsync(out);'];
const speech = (known: number): Speech => ({ head: '照片已经打开', says: SAYS, short: CALLED, but: ['in', 'out', 'read(in)', 'while (│) ', 'if (│) ', 'creat(│);', 'unlink(│);', 'rename(│);', 'fsync(out);', 'exit(│);'], also: PIECES.slice(0, known).map(p => ` ${p}`), asks: [] });
const SPEECH: readonly Speech[] = [speech(4), speech(7), speech(8), speech(9)];

const color = (k: number) => `var(--curve-${k}-ink)`;
const tint = (k: number, by: number) => `color-mix(in oklab, var(--curve-${k}) ${by}%, var(--bg))`;

const CAT = ['................', '..##........##..', '..###......###..', '..####....####..', '..############..', '.##############.', '.##############.', '.###..####..###.', '.###..####..###.', '.##############.', '.######..######.', '.#####.##.#####.', '.##############.', '..####....####..', '...##########...', '....########....'];
const FISH = ['................', '.....######..##.', '..##########.##.', '.###.##########.', '.##############.', '..##########.##.', '.....######..##.', '................'];
const path = (rows: readonly string[]) => rows.flatMap((row, y) => [...row.matchAll(/#+/g)].map(m => `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`)).join('');
const PICTURES = { new: { k: NEW, d: path(CAT), rows: CAT.length }, old: { k: OLD, d: path(FISH), rows: FISH.length } };

/** Rows of a photograph there's room for: it is sixteen of them, and a spoilt copy may be longer. */
const TALL = 20.5;

/** `safe`: how much of it doesn't depend on the power. */
function Picture({ data, photo, safe = Infinity, most }: { data: readonly Slice[]; photo: number; safe?: number; most?: number }) {
    const rows = CAT.length / photo;
    let at = 0;
    const frame = most ? most * rows : sizeOf(data) * rows;
    return (
        <svg viewBox={`0 0 16 ${TALL}`} className="mx-auto block w-full max-w-14 @min-[38rem]:max-w-16" shapeRendering="crispEdges" aria-hidden="true">
            {data.flatMap(s => {
                const from = at;
                at += s.len;
                // What has reached the disk, and what hasn't.
                const parts = [
                    [from, Math.min(at, Math.max(from, safe)), 1],
                    [Math.max(from, Math.min(at, safe)), at, 0.32],
                ].filter(([a, b]) => b > a);
                return parts.map(([a, b, opacity]) => {
                    const [y, h] = [a * rows, (b - a) * rows];
                    if (s.of === 'zero') return <rect key={a} y={y} width={16} height={h} fill="var(--surface-pressed)" opacity={opacity} />;
                    const { k, d } = PICTURES[s.of];
                    return (
                        <svg key={a} y={y} width={16} height={h} viewBox={`0 ${(s.from + a - from) * rows} 16 ${h}`} opacity={opacity}>
                            <rect y={0} width={16} height={TALL} fill={tint(k, 18)} />
                            <path d={d} fill={`var(--curve-${k})`} />
                        </svg>
                    );
                });
            })}
            {frame > 0 && <rect x={0.12} y={0.12} width={15.76} height={Math.min(frame, TALL) - 0.24} fill="none" stroke="var(--text-muted)" strokeWidth={0.24} shapeRendering="auto" />}
        </svg>
    );
}

function Place({ name, k, size, children }: { name: string; k?: number; size: string; children: ReactNode }) {
    return (
        <figure className="grid min-w-0 content-start gap-1 text-center">
            <figcaption>
                <span className="block truncate font-semibold" style={{ color: k ? color(k) : 'var(--text)' }}>
                    {name}
                </span>
                <span className="block whitespace-nowrap text-[var(--text-muted)]">{size}</span>
            </figcaption>
            {children}
        </figure>
    );
}

function Scene({ f, photo, more }: { f: Frame; photo: number; more: boolean }) {
    const other = f.files.filter(x => x.name !== PHOTO && x.name !== COPY).pop();
    const files: { name: string; k: number; is?: (typeof f.files)[number] }[] = [
        { name: PHOTO, k: NEW, is: f.files.find(x => x.name === PHOTO) },
        { name: COPY, k: OLD, is: f.files.find(x => x.name === COPY) },
        ...(more ? [{ name: other?.name ?? '临时', k: TEMP, is: other }] : []),
    ];
    return (
        <div className="grid gap-3" style={{ gridTemplateColumns: `minmax(0, 1fr) minmax(0, ${files.length}.35fr)` }}>
            <div className="grid content-start gap-1.5 py-2">
                <p className="flex justify-between gap-2 whitespace-nowrap text-[var(--text-muted)]">
                    内存 {f.n !== undefined && <span style={{ color: 'var(--text)' }}>n = {f.n}</span>}
                </p>
                <Place name="缓冲区" size={f.buf.length ? `${BUFFER} KB` : '断电'}>
                    <Picture data={f.buf} photo={photo} most={BUFFER} />
                </Place>
            </div>
            <div className="grid content-start gap-1.5 rounded-[12px] bg-[var(--surface-muted)] px-2.5 py-2">
                <p className="flex justify-between gap-2 text-[var(--text-muted)]">
                    磁盘 <span>剩余 {f.room} KB</span>
                </p>
                <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${files.length}, minmax(0, 1fr))` }}>
                    {files.map(({ name, k, is }) => (
                        <Place key={k} name={name} k={is ? k : undefined} size={is ? `${sizeOf(is.data)} KB` : '不存在'}>
                            <Picture data={is?.data ?? []} photo={photo} safe={is?.safe} />
                        </Place>
                    ))}
                </div>
            </div>
        </div>
    );
}

/** A call in words, for those who have the program in pieces. What a file goes by in the kernel is no concern of theirs. */
function told({ call, ret }: Frame) {
    const [, name, args = ''] = /^(\w+)\((.*)\)$/.exec(call) ?? [];
    const [a, b] = args.replace(/"/g, '').split(', ');
    if (name === 'read' && ret !== -1) return `从照片读出 ${ret} KB`;
    if (name === 'write' && ret !== -1) return `写入 ${b} KB，实际数量为 ${ret} KB`;
    const words: Record<string, string> = { open: `打开「${a}」`, creat: `新建「${a}」`, read: '从照片读出', write: `写入 ${b} KB`, unlink: `删除「${a}」`, rename: `把「${a}」改名为「${b}」`, close: '关闭文件', fsync: '使新文件到达磁盘', exit: '程序结束' };
    return `${words[name] ?? call}${ret === -1 ? '，没有成功' : ''}`;
}

const ROWS = 2;
/** The latest calls, the last one under the others. */
function Calls({ frames, at }: { frames: readonly Frame[]; at?: number }) {
    const seen = at === undefined ? [] : frames.slice(0, at + 1).slice(-ROWS);
    const say = useSpoken();
    return (
        <ol className="grid content-start" style={{ height: `${ROWS * 1.375}rem` }} aria-label="系统调用的记录">
            {seen.map((f, i) => (
                <li key={(at ?? 0) - seen.length + i} className="flex h-[1.375rem] items-center justify-between gap-2 whitespace-nowrap" style={{ color: f.bad ? 'var(--danger)' : i < seen.length - 1 ? 'var(--text-muted)' : undefined }}>
                    {say ? (
                        <span>{told(f)}</span>
                    ) : (
                        <span className="font-mono">
                            {f.call}
                            {f.ret !== undefined && ` = ${f.ret}`}
                        </span>
                    )}
                    <span>{f.note}</span>
                </li>
            ))}
        </ol>
    );
}

const SOUND: Record<string, Sound> = { read: 'lift', write: 'place', unlink: 'unplug', rename: 'page', fsync: 'flow', 断电: 'switch' };
const heard = (f: Frame): Sound => (f.bad && f.call.includes('(') ? 'unplug' : SOUND[f.call.replace(/\(.*/, '')] ?? 'tick');

function Play({ level }: { level: number }) {
    const { disks, dark, hints } = LEVELS[level];
    const say = useSpoken();
    // One program for all the levels: each asks more of the one that held before.
    const [code, setCode] = useDraft('copy', START);
    // The last one that solved a level: that's what a spoilt one goes back to.
    const [held, hold] = useDraft('held', START);
    const run = useMemo(() => judge(level, code), [level, code]);
    const start = useMemo(() => fresh(level), [level]);
    const { frames } = run;
    const reel = useReel(
        frames.length - 1,
        at => (at < 12 ? 620 : 320),
        at => play(heard(frames[at])),
    );
    const { at, over } = reel;
    const won = over && run.won;
    useEffect(() => {
        if (won) hold(code);
    }, [won, code, hold]);
    const edit = (next: string) => {
        setCode(next);
        reel.clear();
    };
    const f = at === undefined ? start : frames[at];
    // A third file gets its place once the program makes one: before that, it would give the third level away.
    const more = level > 2 || frames.some(x => x.files.some(y => y.name !== PHOTO && y.name !== COPY));
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-2.5 @min-[38rem]:grid-cols-2">
                <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-2">
                    <CodePad
                        name="复制程序"
                        title={
                            <span className="flex justify-between gap-2">
                                程序把「照片」复制为「备份」
                                <span className="font-normal whitespace-nowrap tabular-nums">{at === undefined ? `共 ${disks.length} 张磁盘` : `第 ${run.nth + 1} 张，共 ${disks.length} 张`}</span>
                            </span>
                        }
                        value={code}
                        onChange={edit}
                        before={[BEFORE]}
                        rows={6}
                        names={say ? DEEDS : NAMES}
                        keys={KEYS[level]}
                        speech={SPEECH[level]}
                        at={at !== undefined && f.line && f.call ? [{ line: f.line, name: 'CPU', k: CPU }] : []}
                        fault={over ? run.line : undefined}
                        locked={reel.running}
                        onRun={reel.start}
                    />
                    <dl className="flex flex-wrap content-start gap-x-3.5 text-[0.8125rem] leading-5 text-[var(--text-muted)]">
                        {WORDS[level].map(([name, says]) => (
                            <div key={name} className="flex gap-1.5">
                                <dt>
                                    <code style={{ ...ink(1), color: 'var(--text)' }}>{name}</code>
                                </dt>
                                <dd>{says}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-2 text-[0.8125rem] leading-5 tabular-nums">
                    <Scene f={dark ? f : { ...f, files: f.files.map(x => ({ ...x, safe: Infinity })) }} photo={at === undefined ? disks[0].photo : run.photo} more={more} />
                    <Calls frames={frames} at={at} />
                </div>
            </div>
            <Foot won={won} says={over ? run.says : undefined} tone={over ? (won ? 'good' : 'bad') : undefined} hints={hints}>
                <RunRow reel={reel}>执行</RunRow>
                <button type="button" data-undo="" className="btn-ghost btn-sm" disabled={code === held || reel.running} onClick={() => edit(held)}>
                    还原
                </button>
            </Foot>
        </div>
    );
}

export default function CopyFile() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
