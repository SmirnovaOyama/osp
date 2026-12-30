import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from '../../../components/icons';
import { Board, Note, Segmented, Stage, Stats, Tok, ink, reducedMotion, useDrag, useGoal, useLab, useTicker } from '../../kit';
import { CARDS, CAT, FOLDERS, FRESH, POOL, SOURCE, WORDS, command, isLog, logs, nameOf, overnight, putBack, toBin, typed, type Card, type Disk, type Night } from './three-doors.sim';

/* The same files behind three doors: icons to press one at a time, a line of
   words that does many at once, and a sheet of steps for a night with nobody
   there. What's deleted behind one door is gone behind the others. */

type Door = 'gui' | 'cli' | 'job';
type Tell = (says: string, tone?: 'good' | 'bad') => void;
const TALL = 344;
const NONE = { gui: [0, 0], cli: [0, 0], job: [0, 0] } as Record<Door, [hand: number, system: number]>;

/* ── drawn in squares ── */
const FOLDER = ['.####.......', '######......', '############', '#++++++++++#', '#++++++++++#', '#++++++++++#', '#++++++++++#', '#++++++++++#', '############'];
const PAPER = ['#######..', '#+++++##.', '#+++++###', '#+++++++#', '#+#####+#', '#+++++++#', '#+#####+#', '#+++++++#', '#+###+++#', '#+++++++#', '#########'];
const PHOTO = ['###########', '#+++++++++#', '#+++++++#+#', '#+++++++++#', '#+++#+++++#', '#++###+#++#', '#+#######+#', '#+++++++++#', '###########'];
const KITTY = [
    'ssssssssssssssssssssssss',
    'sssss#ssssss#ssssssmmsss',
    'ssss###ssss###ssssmmmmss',
    'ssss#p######p#ssssmmmmss',
    'ssss##########sssssmmsss',
    'sss##d##dd##d##sssssssss',
    'sss##E######E##sssssssss',
    'sss##ww#NN#ww##sssssssss',
    'sss###wwwwww###sssssssss',
    'ssss##########ssssss##ss',
    'ssss###wwww####sssss###s',
    'sss####wwww#####sssss##s',
    'sss###wwwwww######s###ss',
    'fff###ww##ww#########fff',
    'ffffwwwffwwwffffffffffff',
    'ffffffffffffffffffffffff',
];
/** The scene goes with the page, day or night; the cat and the moon stay as they are. */
const mix = (color: string, part: number, into = 'white') => `color-mix(in oklab, ${color} ${part}%, ${into})`;
const PAINT: Record<string, string> = {
    s: mix('var(--curve-2)', 20, 'var(--bg)'),
    m: mix('var(--curve-1)', 30),
    f: mix('var(--curve-6)', 34, 'var(--bg)'),
    '#': mix('var(--curve-1)', 72),
    d: 'var(--curve-1)',
    p: mix('var(--curve-4)', 70),
    w: mix('var(--curve-1)', 10),
    E: mix('var(--curve-2)', 20, 'black'),
    N: 'var(--curve-4)',
};

/** Neighbours of one colour in a row are one strip. */
const Squares = ({ map, paint }: { map: readonly string[]; paint: Record<string, string> }) => map.flatMap((row, y) => [...row.matchAll(/([^.])\1*/g)].map(m => <rect key={`${m.index},${y}`} x={m.index} y={y} width={m[0].length} height={1} fill={paint[m[1]]} />));

const Pixels = ({ map, size }: { map: readonly string[]; /** How wide a square is. */ size: number }) => (
    <svg viewBox={`0 0 ${map[0].length} ${map.length}`} width={map[0].length * size} height={map.length * size} className="block" shapeRendering="crispEdges" aria-hidden="true">
        <Squares map={map} paint={{ '#': 'var(--c-ink)', '+': 'color-mix(in oklab, var(--c) 18%, var(--bg))' }} />
    </svg>
);
const look = (path: string) => (isLog(path) ? { map: PAPER, k: 1 } : path.endsWith('.jpg') ? { map: PHOTO, k: 4 } : { map: PAPER, k: 6 });

export default function ThreeDoors() {
    const { reach } = useLab();
    const [door, setDoor] = useState<Door>('gui');
    const [run, setRun] = useState(0);
    const [disk, setDisk] = useState<Disk>(FRESH);
    const [count, setCount] = useState(NONE);
    const [note, setNote] = useState<{ says: string; tone?: 'good' | 'bad' }>();
    const tell: Tell = (says, tone) => setNote({ says, tone });
    const add = (hand: number, system: number) => setCount(c => ({ ...c, [door]: [c[door][0] + hand, c[door][1] + system] }));
    const [hand, system] = count[door];
    return (
        <>
            <div className="flex items-center justify-between gap-2">
                <Segmented
                    aria-label="接口"
                    options={[
                        { id: 'gui', label: '图形' },
                        { id: 'cli', label: '命令' },
                        { id: 'job', label: '作业' },
                    ]}
                    value={door}
                    onChange={d => {
                        setDoor(d);
                        setNote(undefined);
                    }}
                />
                <button
                    type="button"
                    className="btn-secondary btn-sm"
                    disabled={disk === FRESH && count === NONE}
                    onClick={() => {
                        setRun(run + 1);
                        setDisk(FRESH);
                        setCount(NONE);
                        setNote(undefined);
                    }}
                >
                    还原
                </button>
            </div>
            <Stage h={TALL} key={`${door}${run}`}>
                {door === 'gui' && (
                    <Desktop
                        disk={disk}
                        act={(next, says, tone) => {
                            if (next) setDisk(next);
                            add(1, 1);
                            setNote(says ? { says, tone } : undefined);
                        }}
                        onCat={() => {
                            if (!hand) reach(0);
                            tell(hand ? `用户打开了猫的照片，但总共操作了 ${hand + 1} 次。` : '用户只操作一次就打开了照片，既不必记忆命令，也不必了解文件的存放位置。', hand ? undefined : 'good');
                        }}
                        hand={hand}
                    />
                )}
                {door === 'cli' && (
                    <Shell
                        disk={disk}
                        enter={words => {
                            const t = command(disk, words);
                            setDisk(t.disk);
                            add(1, t.did);
                            tell(t.why, t.tone);
                            if (t.clean) reach(1);
                            return t.out;
                        }}
                    />
                )}
                {door === 'job' && <Batch disk={disk} onHand={() => add(1, 0)} onDone={n => (add(0, n.did), tell(n.why, n.done ? 'good' : 'bad'))} hush={() => setNote(undefined)} />}
            </Stage>
            <Stats
                cols={3}
                items={[
                    { name: { gui: '用户操作', cli: '用户键入', job: '用户提交' }[door], value: hand, unit: { gui: '次', cli: '行', job: '次' }[door] },
                    { name: '系统执行', value: system, unit: '项' },
                    { name: '剩余日志', value: logs(disk).length, unit: '个', k: 1 },
                ]}
            />
            {/* A line with code in it is a little taller. */}
            <div className="min-h-[6rem]">
                <Note lines={4} tone={note?.tone}>
                    {note?.says}
                </Note>
            </div>
        </>
    );
}

/* ── the first door ── */
function Desktop({ disk, hand, act, onCat }: { disk: Disk; hand: number; act: (next?: Disk, says?: string, tone?: 'good' | 'bad') => void; onCat: () => void }) {
    const [dir, setDir] = useState<string>();
    const [open, setOpen] = useState<string>();
    const bin = dir === 'bin';
    const here = bin ? disk.bin : disk.files.filter(f => (dir ? f.startsWith(`${dir}/`) : !f.includes('/')));
    const drop = (path: string) => {
        const next = toBin(disk, path);
        const left = logs(next).length;
        setOpen(undefined);
        act(next, !isLog(path) ? `${nameOf(path)} 已经移入废纸篓，用户仍然可以恢复它。` : left ? `用户删除了一个日志，磁盘上还剩 ${left} 个。系统每次只处理用户选中的一个文件。` : `用户删除了全部日志，共操作了 ${hand + 1} 次。如果文件夹增加到八百个，操作的次数也将成倍增加。`);
    };
    const d = useDrag({ drop, can: () => !bin });
    const icon = 'grid justify-items-center gap-1.5 content-center rounded-[10px] px-0.5 h-[5.25rem] w-full text-xs text-[var(--text)] hover:bg-[var(--surface-hover)]';
    // One opens at a press; the second press of a double one would fall on whatever has come up there.
    return (
        <div className="flex h-full flex-col overflow-hidden rounded-[12px] border border-[var(--border)]" {...d.on} onClickCapture={e => e.detail > 1 && e.stopPropagation()}>
            <div className="flex h-12 flex-none items-center gap-2 border-b border-[var(--border)] px-2">
                {(dir || open) && (
                    <button
                        type="button"
                        className="lab-key"
                        aria-label="返回"
                        onClick={() => {
                            if (open) setOpen(undefined);
                            else setDir(undefined);
                            act();
                        }}
                    >
                        <ArrowLeft size={16} />
                    </button>
                )}
                <span className="min-w-0 flex-1 truncate px-1.5 text-sm font-semibold">{open ? nameOf(open) : bin ? '废纸篓' : (dir ?? '桌面')}</span>
                {open ? (
                    <button type="button" className="btn-secondary btn-sm" onClick={() => drop(open)}>
                        删除
                    </button>
                ) : (
                    !bin && (
                        <button
                            type="button"
                            data-drop="bin"
                            className="h-9 rounded-[10px] px-3 text-sm"
                            style={{ background: d.over ? 'var(--accent-subtle)' : 'var(--surface-muted)', color: d.over ? 'var(--accent-ink)' : 'var(--text)' }}
                            onClick={() => {
                                setDir('bin');
                                act();
                            }}
                        >
                            废纸篓 {disk.bin.length || ''}
                        </button>
                    )
                )}
            </div>
            {open ? (
                <Opened path={open} />
            ) : (
                <div className={`scrollbar-hide grid min-h-0 flex-1 grid-cols-4 content-start gap-1 p-2 @min-[30rem]:grid-cols-5 ${bin ? 'overflow-y-auto' : ''}`}>
                    {!dir &&
                        disk.dirs.map(name => (
                            <button
                                key={name}
                                type="button"
                                className={icon}
                                style={ink(2)}
                                onClick={() => {
                                    setDir(name);
                                    act();
                                }}
                            >
                                <Pixels map={FOLDER} size={3} />
                                {name}
                            </button>
                        ))}
                    {here.map(path => (
                        <button
                            key={path}
                            type="button"
                            data-drag={path}
                            className={`${icon} ${bin ? '' : 'touch-none'} data-held:z-1`}
                            style={ink(look(path).k)}
                            aria-label={bin ? `恢复 ${nameOf(path)}` : nameOf(path)}
                            onClick={() => {
                                if (bin) return act(putBack(disk, path), `${nameOf(path)} 已经恢复到原来的位置。`);
                                setOpen(path);
                                act();
                                if (path === CAT) onCat();
                            }}
                        >
                            <Pixels map={look(path).map} size={3} />
                            <span className="max-w-full truncate">{nameOf(path)}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

function Opened({ path }: { path: string }) {
    const box = useRef<HTMLDivElement>(null);
    // A picture comes in from the top, a row of squares at a time.
    useEffect(() => {
        if (path === CAT && !reducedMotion()) box.current?.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0)' }], { duration: 480, easing: `steps(${KITTY.length})` });
    }, [path]);
    if (path === CAT)
        return (
            <div ref={box} role="img" aria-label="一只橘猫坐在窗边，窗外有一轮月亮" className="min-h-0 flex-1 overflow-hidden">
                <svg viewBox="0 0 24 16" preserveAspectRatio="xMidYMax" className="block h-full w-full overflow-visible" shapeRendering="crispEdges" aria-hidden="true">
                    {/* The sky and the floor go on past the squares, whatever the window's shape. */}
                    <rect x={-40} y={-40} width={104} height={53} fill={PAINT.s} />
                    <rect x={-40} y={13} width={104} height={3} fill={PAINT.f} />
                    <Squares map={KITTY} paint={PAINT} />
                </svg>
            </div>
        );
    const text = isLog(path) ? ['08:00 程序开始运行', '08:01 没有异常', '08:02 没有异常', '08:03 程序运行结束'] : path === SOURCE ? ['int main() {', '    int s = 0;', '    for (int i = 1; i <= 100; i++)', '        s += i;', '    printf("%d", s);', '}'] : path.endsWith('周一.txt') ? ['周一上午八时有操作系统课。', '天气预报称当日有雨。'] : path.endsWith('.txt') ? ['第一百零二章', '（未完待续）'] : path.endsWith('.jpg') ? ['图片已经损坏，系统无法显示它。'] : ['系统没有安装能够打开该文件的程序。'];
    return <pre className="scrollbar-hide min-h-0 flex-1 overflow-auto p-4 font-mono text-xs leading-6">{text.join('\n')}</pre>;
}

/* ── the second ── */
function Shell({ disk, enter }: { disk: Disk; enter: (words: string[]) => string }) {
    const [words, setWords] = useState<string[]>([]);
    const [past, setPast] = useState<{ line: string; out: string }[]>([]);
    const screen = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (screen.current) screen.current.scrollTop = screen.current.scrollHeight;
    }, [past]);
    const there = (path: string) => disk.files.includes(path);
    const fade = (on: boolean) => ({ opacity: on ? 1 : 0, transition: reducedMotion() ? 'none' : 'opacity 0.3s' });
    return (
        <div className="flex h-full flex-col gap-2.5">
            <div className="grid flex-none gap-2" role="img" aria-label={`磁盘上现有 ${disk.dirs.length} 个文件夹和 ${disk.files.length} 个文件`}>
                <div className="grid grid-cols-8">
                    {FOLDERS.map(f => (
                        <div key={f.name} className="grid justify-items-center gap-1.5 text-xs" style={{ ...ink(2), color: 'var(--c-ink)', ...fade(disk.dirs.includes(f.name)) }}>
                            {f.name}
                            {[...f.files].reverse().map(x => (
                                <span key={x} style={{ ...ink(look(x).k), ...fade(there(`${f.name}/${x}`)) }}>
                                    <Pixels map={PAPER} size={1.75} />
                                </span>
                            ))}
                        </div>
                    ))}
                </div>
                <div className="flex justify-center gap-5 text-xs">
                    {[CAT, SOURCE].map(x => (
                        <span key={x} className="flex items-center gap-1.5" style={{ ...ink(look(x).k), color: 'var(--c-ink)', ...fade(there(x)) }}>
                            <Pixels map={look(x).map} size={1.75} />
                            {x}
                        </span>
                    ))}
                </div>
            </div>
            <div ref={screen} className="scrollbar-hide min-h-0 flex-1 overflow-y-auto rounded-[12px] bg-[var(--surface-muted)] px-3 py-2 font-mono text-xs leading-5" aria-live="polite">
                {past.map((p, i) => (
                    <div key={i}>
                        <p className="font-semibold">$ {p.line}</p>
                        <p className="break-words text-[var(--text-muted)]">{p.out}</p>
                    </div>
                ))}
            </div>
            <div className="flex flex-none items-center gap-2">
                <div className="scrollbar-hide flex h-10 min-w-0 flex-1 items-center gap-1.5 overflow-x-auto rounded-[10px] border border-[var(--border-strong)] px-3 font-mono">
                    <span>$</span>
                    {words.map((w, i) => (
                        // What follows a slash is stuck to it, as it is when typed.
                        <span key={i} className={i && words[i - 1].endsWith('/') ? '-ml-1.5' : ''}>
                            <Tok k={i ? 6 : 2} label={`删去 ${w}`} onClick={() => setWords(words.filter((_, n) => n !== i))}>
                                {w}
                            </Tok>
                        </span>
                    ))}
                </div>
                <button
                    type="button"
                    className="btn-primary btn-sm"
                    disabled={!words.length}
                    onClick={() => {
                        setPast([...past.slice(-9), { line: typed(words), out: enter(words) }]);
                        setWords([]);
                    }}
                >
                    回车
                </button>
            </div>
            <div className="flex flex-none flex-wrap gap-x-1.5 gap-y-2 font-mono">
                {WORDS.map((w, i) => (
                    <Tok key={w} k={i < 2 ? 2 : 6} label={`添加 ${w}`} onClick={() => words.length < 6 && setWords([...words, w])}>
                        {w}
                    </Tok>
                ))}
            </div>
        </div>
    );
}

/* ── the third ── */
function Batch({ disk, onHand, onDone, hush }: { disk: Disk; onHand: () => void; onDone: (n: Night) => void; hush: () => void }) {
    const [sheet, setSheet] = useState<Card[]>([]);
    const [night, setNight] = useState<Night>();
    const [shown, setShown] = useState(0);
    const over = !!night && shown >= night.lines.length;
    useGoal(2, over && night.done);
    useTicker(!!night && !over, 650, () => {
        setShown(shown + 1);
        if (shown + 1 === night!.lines.length) onDone(night!);
    });
    const put = (card: string, place: string) => {
        const rest = sheet.filter(c => c !== card);
        if (place === 'pool') return setSheet(rest);
        const at = Math.min(Number(place), rest.length);
        setSheet([...rest.slice(0, at), card as Card, ...rest.slice(at)]);
    };
    const d = useDrag({ drop: put, can: () => !night });
    // One picked up lets what's under it be found: it sits in a place of its own.
    const card = (c: Card, to: string) => (
        <span data-drag={c} data-flip={c} className="block touch-none data-held:pointer-events-none data-held:z-1 [&>.tok]:w-full [&>.tok]:justify-items-start! [&>.tok]:px-1.5!">
            {night ? (
                <Tok k={c === 'WAIT' ? 5 : 2}>{CARDS[c]}</Tok>
            ) : (
                <Tok k={c === 'WAIT' ? 5 : 2} onClick={() => put(c, to)}>
                    {CARDS[c]}
                </Tok>
            )}
        </span>
    );
    return (
        <Board className="h-full">
            <div className="grid h-full grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] gap-3" {...d.on}>
                <div className="grid content-start gap-1 rounded-[12px] border border-[var(--border-strong)] p-2.5 font-mono">
                    <p className="mb-1 font-sans text-sm font-semibold">作业说明书</p>
                    {POOL.map((_, i) => (
                        <div key={i} data-drop={i} className="grid h-9 grid-cols-[0.875rem_minmax(0,1fr)] items-center gap-1.5 border-b text-xs text-[var(--text-muted)]" style={{ borderColor: d.over === String(i) ? 'var(--accent)' : 'var(--border)' }}>
                            {i + 1}
                            {sheet[i] && card(sheet[i], 'pool')}
                        </div>
                    ))}
                </div>
                {night ? (
                    <ol className="grid content-start gap-2 rounded-[12px] bg-[var(--surface-muted)] p-3 text-xs" aria-live="polite">
                        {night.lines.slice(0, shown).map(l => (
                            <li key={l.at + l.says} style={{ color: l.bad ? 'var(--danger)' : 'var(--text)' }}>
                                <span className="block text-[var(--text-muted)] tabular-nums">{l.at}</span>
                                {l.says}
                            </li>
                        ))}
                    </ol>
                ) : (
                    <div data-drop="pool" className="grid content-start gap-2 pt-10 font-mono">
                        {POOL.filter(c => !sheet.includes(c)).map(c => (
                            <div key={c}>{card(c, String(sheet.length))}</div>
                        ))}
                    </div>
                )}
                <div className="col-span-2">
                    {night ? (
                        <button
                            type="button"
                            className="btn-secondary btn-sm"
                            disabled={!over}
                            onClick={() => {
                                setNight(undefined);
                                hush();
                            }}
                        >
                            {over ? '修改作业' : '用户离开'}
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="btn-primary btn-sm"
                            disabled={!sheet.length}
                            onClick={() => {
                                setNight(overnight(sheet, disk));
                                setShown(1);
                                onHand();
                                hush();
                            }}
                        >
                            提交并离开
                        </button>
                    )}
                </div>
            </div>
        </Board>
    );
}
