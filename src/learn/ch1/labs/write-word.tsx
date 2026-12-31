import { useMemo, type CSSProperties } from 'react';
import { CodePad, ENTER, Foot, RUB, Rich, RunRow, ink, play, useDraft, useLevel, useReel, useSpoken, type PadKey, type Sound, type Speech } from '../../kit';
import { AFTER, BEFORE, FILES, HINTS, KNOWN_SAVE, SAVE, TEXT, WRITE, fresh, judge, type Frame } from './write-word.sim';

/* One disk, seen from two heights. For whoever writes write() it has tracks,
   a head and a sector it waits for; for whoever writes save() it's a row of
   numbered blocks, and what was under them isn't drawn any more. */

const [TRACK, SECTOR, WORD, CPU] = [2, 5, 6, 10];
const NAMES = { seek: TRACK, sector: SECTOR, data: WORD, c: WORD, text: WORD };
const WHILE: PadKey = { text: 'while (│);', show: 'while' };
const FOR: PadKey = { text: 'for (int b = 0; b < n; b++) ', show: 'for' };
const COMMANDS: readonly PadKey[] = [WHILE, 'status()', { text: 'seek(│);', show: 'seek' }, { text: 'sector(│);', show: 'sector' }, { text: 'data(│);', show: 'data' }, { text: 'go();', show: 'go' }];
const KEYS: readonly (readonly PadKey[])[] = [
    [...COMMANDS, 'c', ENTER, RUB],
    [...COMMANDS, 'b', 'c', ENTER, RUB],
    [FOR, { text: 'if (│) ', show: 'if' }, { text: 'return │;', show: 'return' }, { text: 'int ', show: 'int' }, { text: 'free(│)', show: 'free' }, { text: 'write(b, │);', show: 'write' }, { text: 'text[│]', show: 'text' }, 'b', 'k', 'len', ';', ENTER, RUB],
    [...COMMANDS, 'b', 'c', ENTER, RUB],
];

const LOW: readonly [string, string][] = [
    ['status()', '忙碌时为 1'],
    ['seek(t)', '磁头移到磁道 t'],
    ['sector(s)', '选定扇区 s'],
    ['data(c)', '送入一个字'],
    ['go()', '写入'],
];
const WORDS: readonly (readonly [string, string][])[] = [
    LOW,
    [...LOW, ['b', '盘块号'], ['c', '应当写入的字']],
    [
        ['free(b)', '盘块 b 空闲时为 1'],
        ['write(b, c)', '写入一个字'],
        ['text[i]', '第 i 个字'],
        ['len', '字数'],
        ['n', '盘块总数'],
        ['-1', '空间不足'],
    ],
    LOW.map(([name, says]) => (name === 'seek(t)' ? ['seek(d)', '磁头内移 d 道'] : [name, says])),
];
const DISK = {
    status: '磁盘忙碌',
    'seek;': '磁头移到磁道 ①',
    'sector;': '选定扇区 ①',
    'data;': '送入 ①',
    'go;': '写入',
    b: '盘块号 b',
    c: '字 c',
};
const CALLED = { write: '写入盘块的程序', save: '保存文字的程序' };
const ASKS = ['status', 'free'];
const SPEECH: readonly Speech[] = [
    { head: '把字 c 写入盘块', says: DISK, short: CALLED, asks: ASKS },
    { head: '把字 c 写入盘块 b', says: DISK, short: CALLED, asks: ASKS },
    {
        head: '保存文字',
        also: ['=', '+='],
        says: { free: '盘块 ① 空闲', 'write;': '在盘块 ① 写入 ②', text: '第 ① 个字', len: '字数', n: '盘块总数' },
        short: { save: '程序' },
        asks: ASKS,
    },
    { head: '把字 c 写入盘块 b', says: { ...DISK, 'seek;': '磁头内移 ① 道' }, short: CALLED, asks: ASKS },
];
const TITLES = ["程序执行 `write(10, '春')`", '程序依次写入二十四个字', '用户把「春眠不觉晓」存入磁盘', '新磁盘沿用 `save`'];

const color = (k: number) => `var(--curve-${k}-ink)`;
const tint = (k: number, by: number) => `color-mix(in oklab, var(--curve-${k}) ${by}%, var(--bg))`;
const ROW = 30;

const shownCell = (word: string, b: number, f: Frame): CSSProperties => {
    if (f.bad === b) return { color: 'var(--danger)', boxShadow: 'inset 0 0 0 1.5px var(--danger)' };
    const ring = f.asked === b ? `inset 0 0 0 1.5px ${color(CPU)}` : undefined;
    if (word && !FILES.has(word)) return { color: color(WORD), backgroundColor: tint(WORD, 16), fontWeight: 600, boxShadow: ring };
    if (ring) return { boxShadow: ring, backgroundColor: word ? 'var(--surface-muted)' : undefined };
    if (f.target === b) return { color: color(WORD), boxShadow: `inset 0 0 0 1.5px ${color(WORD)}` };
    return word ? { backgroundColor: 'var(--surface-muted)' } : { color: 'var(--text-muted)', boxShadow: 'inset 0 0 0 1px var(--border)' };
};

/** `inside`: with its tracks and sectors, and the head over one of them. */
function Disk({ f, sectors, inside }: { f: Frame; sectors: number; inside: boolean }) {
    const tracks = f.disk.length / sectors;
    const cols: CSSProperties = { gridTemplateColumns: `${inside ? '2.875rem ' : ''}repeat(${sectors}, minmax(0, 1fr))`, columnGap: sectors > 6 ? 2 : 4 };
    return (
        <div className="text-[0.8125rem] leading-5 tabular-nums" style={{ minHeight: inside ? undefined : 4 * ROW }}>
            {inside && (
                <div className="grid h-6 px-1 text-center text-[var(--text-muted)]" style={cols}>
                    <span className="text-start">扇区</span>
                    {Array.from({ length: sectors }, (_, s) => (
                        <span key={s} style={s === f.sector ? { color: color(SECTOR), fontWeight: 600 } : undefined}>
                            {s}
                        </span>
                    ))}
                </div>
            )}
            <div className="relative">
                {inside && <i className="absolute inset-x-0 top-0 rounded-[9px] transition-transform duration-300 motion-reduce:transition-none" style={{ height: ROW, transform: `translateY(${f.track * ROW}px)`, backgroundColor: tint(TRACK, 14) }} />}
                {Array.from({ length: tracks }, (_, t) => (
                    <div key={t} className="relative grid items-center px-1" style={{ ...cols, height: ROW, marginInline: inside ? undefined : '-4px' }}>
                        {inside && <span style={{ color: t === f.track ? color(TRACK) : 'var(--text-muted)', fontWeight: t === f.track ? 600 : undefined }}>磁道 {t}</span>}
                        {f.disk.slice(t * sectors, (t + 1) * sectors).map((word, s) => {
                            const b = t * sectors + s;
                            return (
                                <span key={b} aria-label={`${b} 号盘块，${word || '空闲'}`} className="grid h-[1.625rem] place-items-center overflow-hidden rounded-[6px] bg-[var(--bg)] whitespace-nowrap" style={shownCell(word, b, f)}>
                                    {word || b}
                                </span>
                            );
                        })}
                    </div>
                ))}
            </div>
        </div>
    );
}

const Reading = ({ name, children, k, bad }: { name: string; children: string; k?: number; bad?: boolean }) => (
    <div className="min-w-0">
        <dt className="text-[var(--text-muted)]">{name}</dt>
        <dd className="text-sm font-semibold whitespace-nowrap" style={{ color: bad ? 'var(--danger)' : k ? color(k) : undefined }}>
            {children}
        </dd>
    </div>
);
/** What a command came to: whoever doesn't read code is told yes or no. */
const reply = (f: Frame, plain: boolean) => (f.reply === 'lost' ? ' 丢失' : f.reply === 'done' ? '' : plain ? `：${f.reply ? '是' : '否'}` : ` = ${f.reply}`);
/** The words that got to the disk, with a gap for each that didn't; as they lie there, where they're out of order. */
function gapped(put: string) {
    let i = 0;
    const all = [...TEXT].map(c => (put[i] === c ? (i++, c) : '□')).join('');
    return i === put.length ? all : put;
}

const heard = (f: Frame): Sound => (f.reply === 'lost' ? 'unplug' : f.cmd === 'go()' || f.cmd.startsWith('write') ? 'place' : f.cmd.startsWith('seek') ? 'flow' : 'tick');

function Play({ level }: { level: number }) {
    // The first two levels are one program: what's right for one block is then asked of all of them.
    const [write, setWrite] = useDraft('write', WRITE);
    const [save, setSave] = useDraft('save', SAVE);
    const [other, setOther] = useDraft('new', write);
    // The last save() that held: that's the one the new disk is given.
    const [held, hold] = useDraft('held', KNOWN_SAVE);
    const [code, setCode, first] = level < 2 ? ([write, setWrite, WRITE] as const) : level === 2 ? ([save, setSave, SAVE] as const) : ([other, setOther, write] as const);
    const run = useMemo(() => judge(level, code, held), [level, code, held]);
    const { frames } = run;
    const say = useSpoken();
    const start = useMemo(() => fresh(level), [level]);
    const reel = useReel(
        frames.length - 1,
        // However long the program's way is, it's walked in some fifteen seconds.
        at => (at < 14 ? (level === 2 ? 260 : 420) : at < 30 ? 260 : 150) * Math.min(1, 75 / frames.length),
        at => play(heard(frames[at])),
    );
    const { over } = reel;
    const idle: Frame = { line: 0, cmd: '', reply: 'done', disk: start.disk, track: start.track, sector: start.sector, data: '', busy: start.busy > 0, call: 0, target: level ? undefined : 10 };
    const f = reel.at === undefined ? idle : frames[reel.at];
    const won = over && run.won;
    const edit = (next: string) => {
        setCode(next);
        reel.clear();
    };
    const go = () => {
        if (level === 2 && run.won) hold(code);
        reel.start();
    };
    const inside = level !== 2;
    const put = f.disk.filter((x, b) => x && x !== start.disk[b] && !FILES.has(x)).join('');
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-2.5 @min-[38rem]:grid-cols-2">
                <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-2">
                    <CodePad
                        name={level === 2 ? '存入文字的函数' : '写入盘块的函数'}
                        title={
                            <span className="flex justify-between gap-2">
                                <Rich text={say && !level ? '程序把「春」字写入 10 号盘块' : TITLES[level]} />
                                <span className="font-normal whitespace-nowrap tabular-nums">{reel.at === undefined ? `共 ${run.of} 张磁盘` : won ? `${run.of} 张磁盘全部成功` : `第 ${run.nth + 1} 张磁盘，共 ${run.of} 张`}</span>
                            </span>
                        }
                        value={code}
                        onChange={edit}
                        before={BEFORE[level]}
                        after={AFTER[level]}
                        rows={6}
                        names={NAMES}
                        keys={KEYS[level]}
                        speech={SPEECH[level]}
                        at={reel.at !== undefined && f.cmd ? [{ line: f.line, name: 'CPU', k: CPU }] : []}
                        fault={over ? run.line : undefined}
                        locked={reel.running}
                        onRun={go}
                    />
                    <dl className="flex flex-wrap content-start gap-x-3.5 text-[0.8125rem] leading-5 text-[var(--text-muted)]">
                        {WORDS[level].map(([name, says]) => {
                            const k = NAMES[name.replace(/[([].*/, '') as keyof typeof NAMES];
                            return (
                                <div key={name} className="flex gap-1.5">
                                    <dt>
                                        <code style={k ? { ...ink(k), color: color(k) } : { color: 'var(--text)' }}>{name}</code>
                                    </dt>
                                    <dd>{says}</dd>
                                </div>
                            );
                        })}
                    </dl>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-2 text-[0.8125rem] leading-5 tabular-nums">
                    <Disk f={f} sectors={start.sectors} inside={inside} />
                    <dl className={`grid gap-2 ${inside ? 'grid-cols-[minmax(0,1fr)_2.25rem_2.25rem_2.25rem_2.25rem]' : 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'}`}>
                        <Reading name="命令" bad={f.reply === 'lost'}>
                            {f.cmd ? `${say?.(f.cmd) ?? f.cmd}${reply(f, !!say)}` : '—'}
                        </Reading>
                        {inside ? (
                            <>
                                <Reading name="状态">{f.busy ? '忙' : '闲'}</Reading>
                                <Reading name="磁道" k={TRACK}>{String(f.track)}</Reading>
                                <Reading name="扇区" k={SECTOR}>{String(f.sector)}</Reading>
                                <Reading name="数据" k={WORD}>{f.data || '空'}</Reading>
                            </>
                        ) : (
                            <Reading name="已写入的文字" k={WORD}>{gapped(put)}</Reading>
                        )}
                    </dl>
                </div>
            </div>
            <Foot won={won} says={over ? run.says : undefined} tone={over ? (won ? 'good' : 'bad') : undefined} hints={HINTS[level]}>
                <RunRow reel={{ ...reel, start: go }}>执行</RunRow>
                <button type="button" data-undo="" className="btn-ghost btn-sm" disabled={code === first || reel.running} onClick={() => edit(first)}>
                    还原
                </button>
            </Foot>
        </div>
    );
}

export default function WriteWord() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
