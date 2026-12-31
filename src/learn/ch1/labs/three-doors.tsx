import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { CodePad, Console, ENTER, Foot, RUB, RunRow, ink, play, useDraft, useLevel, useReel, useSpoken, type PadKey, type Sound, type Speech } from '../../kit';
import { clock, FOLDERS, IDLE, judge, LEVELS, LOOSE, MORNING, MOST, NIGHTS, OTHERS, shell, START, type Doc, type Frame } from './three-doors.sim';

/* Two ways to have the same machine work. At the command line an answer comes
   at once, and the disk beside it shows what a line has cost. A job is left
   behind in the evening, and all its user ever sees is the paper that lies
   there in the morning. On a phone every level is as tall as the others. */

const [LOG, JOB, OTHER] = [2, 2, 6];
const color = (k: number) => `var(--curve-${k}-ink)`;
const LIT = 'var(--accent-ink)';
const tint = (k: number, by: number) => `color-mix(in oklab, var(--curve-${k}) ${by}%, var(--bg))`;

/* ── there ── */

const TYPED: readonly PadKey[] = [{ text: 'rm ', show: 'rm' }, { text: 'ls ', show: 'ls' }, { text: '-r ', show: '-r' }, '*', '?', '/', '.', 'log', ENTER, RUB];

/** `lit`: what's being typed fits it, as far as that goes. */
function File({ name, log, gone, lit }: { name: string; log?: boolean; gone: boolean; lit: boolean }) {
    const look: CSSProperties = gone ? { color: log ? 'var(--text-muted)' : 'var(--danger)', textDecoration: 'line-through' } : { color: lit ? LIT : log ? color(LOG) : 'var(--text)' };
    return (
        <span className="block truncate" style={look} aria-label={gone ? `${name}，已删除` : lit ? `${name}，与命令相符` : name}>
            {name}
        </span>
    );
}

/** The line that's being typed. The command line keeps it to itself until it's given, so it's read off the field: whichever
 *  way a sign got there, from a keyboard, a key on the page or an earlier command, the field's `value` has changed. */
function useTyped() {
    const box = useRef<HTMLDivElement>(null);
    const [typed, see] = useState('');
    useEffect(() => {
        const field = box.current!.querySelector('input')!;
        const watch = new MutationObserver(() => see(field.value));
        watch.observe(field, { attributes: true, attributeFilter: ['value'] });
        return () => watch.disconnect();
    }, []);
    return [box, typed] as const;
}

function There() {
    const [kept, keep] = useDraft('commands', '');
    const all = useMemo(() => (kept ? kept.split('\n') : []), [kept]);
    const s = useMemo(() => shell(all), [all]);
    const gone = (path: string) => s.gone.has(path);
    const [box, typed] = useTyped();
    const near = useMemo(() => s.meant(typed), [s, typed]);
    // A command to delete counts while it's typed, with the space behind `rm`: one at the very end is never given.
    const spent = s.spent + (/^\s*rm\s+\S/.test(typed) ? typed.trim() : /^\s*rm\b/.test(typed) ? typed.trimStart() : '').length;
    const left = FOLDERS.filter(([d, , log]) => !gone(`${d}/${log}`)).length;
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-3 @min-[38rem]:grid-cols-2">
                <div className="grid content-start gap-3">
                    <div className="grid grid-cols-4 gap-x-1.5 gap-y-3 text-[0.8125rem] leading-5">
                        {FOLDERS.map(([d, own, log]) => (
                            <div key={d} className="min-w-0 rounded-[8px] bg-[var(--surface-muted)] px-1.5 py-3">
                                <p className="font-semibold" style={near.has(d) ? { color: LIT } : undefined}>
                                    {d}/
                                </p>
                                <File name={own} gone={gone(`${d}/${own}`)} lit={near.has(`${d}/${own}`)} />
                                <File name={log} log gone={gone(`${d}/${log}`)} lit={near.has(`${d}/${log}`)} />
                            </div>
                        ))}
                    </div>
                    <div className="flex flex-wrap justify-between gap-x-4 text-[0.8125rem] leading-5 tabular-nums">
                        <span className="flex gap-3">
                            {LOOSE.map(f => (
                                <File key={f} name={f} gone={gone(f)} lit={near.has(f)} />
                            ))}
                        </span>
                        <span className="flex gap-3 text-[var(--text-muted)]">
                            <span>
                                <span style={{ color: color(LOG) }}>日志</span> {left} 个
                            </span>
                            <span style={spent > MOST ? { color: 'var(--danger)' } : undefined}>
                                删除命令 {spent} / {MOST} 字符
                            </span>
                        </span>
                    </div>
                </div>
                <div ref={box} className="contents">
                    <Console name="命令行" prompt={s.prompt} turns={s.turns} rows={10} keys={TYPED} names={s.names} onRun={c => keep([...all, c].join('\n'))} />
                </div>
            </div>
            <Foot won={s.won} says={s.says} turn={all.length} tone={s.says ? (s.won ? 'good' : 'bad') : undefined} hints={LEVELS[0].hints}>
                <button
                    type="button"
                    className="btn-secondary btn-sm"
                    disabled={!kept}
                    onClick={() => {
                        play('page');
                        keep('');
                    }}
                >
                    还原磁盘
                </button>
            </Foot>
        </div>
    );
}

/* ── gone home ── */

const KEYS: readonly PadKey[] = [{ text: 'compile()', show: 'compile' }, { text: 'run(│)', show: 'run' }, { text: 'print(│)', show: 'print' }, 'result', 'errors', { text: 'if (│) ', show: 'if' }, { text: 'else ', show: 'else' }, '{', '}', ';', ENTER, RUB];
const MORE: readonly PadKey[] = [...KEYS.slice(0, 7), { text: 'while (│) ', show: 'while' }, { text: 'for (int i = 0; i < 10; i++) ', show: 'for' }, { text: 'break;', show: 'break' }, { text: ' || ', show: '||' }, ...KEYS.slice(7)];
const SPEECH: Speech = {
    head: '作业开始',
    // What a condition asks about is done there and then: it's told of as the deed it is, and then as what came of it.
    says: { compile: '编译程序，结果', 'compile;': '编译程序', 'run()': '运行程序，结果', 'run();': '运行程序', run: '运行程序，至多 ① 分钟，结果', 'run;': '运行程序，至多 ① 分钟', print: '打印 ①，结果', 'print;': '打印 ①', result: '程序的输出', errors: '错误记录' },
    also: ['compile();', 'run();', 'run(│);', 'print(│);'],
    asks: [],
};
const WORDS: readonly [string, string][] = [
    ['compile()', '编译'],
    ['run(m)', '至多运行 m 分钟'],
    ['print(x)', '打印'],
    ['result', '程序的输出'],
    ['errors', '错误记录'],
];
const NAMES = { result: 5, errors: 10 };
/** Among the pieces they're calls in a condition too, and look it. */
const DEEDS = { ...NAMES, compile: JOB, run: JOB, print: JOB };
const STEPS: Record<string, string> = { compile: '编译程序', run: '运行程序', print: '打印' };
/** A step that has just been done, and the number a condition goes by. The limit it had can be read where it was laid. */
function told(call: string) {
    const [, name, back] = /^(\w+)\(\d*\)(?: = (-?\d+))?$/.exec(call) ?? [];
    return name ? `${STEPS[name]}${back === undefined ? '' : `，结果 = ${back}`}` : call;
}
const TICKS = [0, 120, 240, 360, 480, 600];
const COUNT = [...'一二三四五六'];
const part = (t: number) => `${(t / MORNING) * 100}%`;
const good = (d: Doc, f: Frame) => (NIGHTS[f.night].wrong ? d === '有错' : NIGHTS[f.night].endless ? d === '超时' : d === '5050');

/** What the machine did all night, and until when the printer had no paper. */
function Hours({ f, printer }: { f: Frame; printer: boolean }) {
    const { paper } = NIGHTS[f.night];
    const dry = f.call || f.over ? Math.min(paper, f.t) : 0;
    let nth = 0;
    return (
        <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5">
            <span className="text-[var(--text-muted)]">机器</span>
            <div className="relative h-6 overflow-hidden rounded-[5px] bg-[var(--surface-muted)]">
                {f.segs.map(s => (
                    <span
                        key={s.from}
                        className="absolute inset-y-0 grid place-items-center overflow-hidden"
                        style={{
                            left: part(s.from),
                            width: `calc(${part(s.to - s.from)} - 1px)`,
                            backgroundColor: s.what === 'other' ? tint(OTHER, 26) : s.what === 'wait' ? tint(JOB, 32) : `var(--curve-${JOB})`,
                            color: color(OTHER),
                        }}
                    >
                        {s.what === 'other' && '甲乙丙'[nth++]}
                    </span>
                ))}
            </div>
            {printer && (
                <>
                    <span className="text-[var(--text-muted)]">打印机</span>
                    <div className="relative h-6 overflow-hidden rounded-[5px] bg-[var(--surface-muted)]">
                        {dry > 0 && (
                            <span className="absolute inset-y-0 left-0 grid place-items-center overflow-hidden whitespace-nowrap" style={{ width: part(dry), backgroundColor: 'color-mix(in oklab, var(--danger) 14%, var(--bg))', color: 'var(--danger)' }}>
                                {dry >= 90 && '缺纸'}
                            </span>
                        )}
                    </div>
                </>
            )}
            <span />
            <div className="relative h-4 text-xs leading-4 text-[var(--text-muted)]" aria-hidden="true">
                {TICKS.map(t => (
                    <span key={t} className="absolute whitespace-nowrap" style={{ left: part(t), transform: `translateX(${t === 0 ? 0 : t === MORNING ? -100 : -50}%)` }}>
                        {TICKS.indexOf(t) % 5 ? (22 + t / 60) % 24 : `${(22 + t / 60) % 24} 时`}
                    </span>
                ))}
            </div>
        </div>
    );
}

const Reading = ({ name, children, k, bad }: { name: string; children: string; k?: number; bad?: boolean }) => (
    <div className="min-w-0">
        <dt className="text-[var(--text-muted)]" style={k ? { color: color(k) } : undefined}>
            {name}
        </dt>
        <dd className="text-sm font-semibold whitespace-nowrap" style={bad ? { color: 'var(--danger)' } : undefined}>
            {children}
        </dd>
    </div>
);

/** The paper of every morning there has been. Of a night nobody has lived through nothing is known. */
function Mornings({ frames, at, count, known }: { frames: readonly Frame[]; at?: number; count: number; known: number }) {
    const now = at === undefined ? -1 : frames[at].night;
    // So many sheets can lie side by side; of more, the one that tells most is named, and how many there are.
    const room = count > 3 ? 1 : count > 2 ? 2 : 3;
    return (
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
            {NIGHTS.slice(0, count).map((n, i) => {
                const dawn = at === undefined ? undefined : frames.slice(0, at + 1).find(f => f.over && f.night === i);
                const last = dawn?.papers.find(d => d === '4950') ?? dawn?.papers.find(d => good(d, dawn)) ?? dawn?.papers[0];
                const bad = !!dawn && (dawn.others < OTHERS || (last ? !good(last, dawn) : n.paper < Infinity));
                const seen = i < known || i <= now;
                const papers = dawn?.papers ?? [];
                const all = !last ? [] : papers.length > room ? [last] : papers;
                return (
                    <div key={n.name} className="grid content-between justify-items-center rounded-[8px] px-0.5 py-1.5 text-center" style={{ boxShadow: bad ? 'inset 0 0 0 1.5px var(--danger)' : i === now ? `inset 0 0 0 1.5px ${color(JOB)}` : 'inset 0 0 0 1px var(--border)', minHeight: count > 3 ? '4.5rem' : '3.875rem' }}>
                        <span className="text-[var(--text-muted)]">
                            {seen ? n.parts.map(p => <span key={p} className="inline-block whitespace-nowrap">{p}</span>) : `第${COUNT[i]}夜`}
                        </span>
                        <span className="h-5 font-semibold whitespace-nowrap" style={{ color: bad ? 'var(--danger)' : 'var(--text)' }}>
                            {dawn && !last && '未印出'}
                            {all.map((d, k) => (
                                <Fragment key={k}>
                                    {k > 0 && <span className="font-normal text-[var(--text-muted)]">、</span>}
                                    <span style={all.length > 1 && good(d, dawn!) ? { color: 'var(--text)' } : undefined}>{d}</span>
                                </Fragment>
                            ))}
                            {papers.length > room && room > 1 && <span className="font-normal">{papers.every(d => d === last) ? `，共 ${papers.length} 份` : ` 等 ${papers.length} 份`}</span>}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}

const heard: Record<Frame['kind'], Sound> = { dusk: 'switch', compile: 'tick', run: 'flow', print: 'page', wait: 'tick', dawn: 'place' };
const LONG: Record<Frame['kind'], number> = { dusk: 500, compile: 550, run: 700, print: 550, wait: 90, dawn: 800 };

function Away({ level }: { level: number }) {
    const { nights } = LEVELS[level];
    // One job for all the levels: each asks more of the one that held before.
    const say = useSpoken();
    const [code, setCode] = useDraft('job', START);
    const [held, hold] = useDraft('held', START);
    const [known, know] = useDraft('known', '0');
    const run = useMemo(() => judge(level, code), [level, code]);
    const { frames } = run;
    const whole = useMemo(() => frames.reduce((sum, f) => sum + LONG[f.kind], 0), [frames]);
    const reel = useReel(
        frames.length - 1,
        at => LONG[frames[at].kind] * Math.min(1, 13000 / whole),
        at => (frames[at].kind !== 'wait' || at % 3 === 0) && play(heard[frames[at].kind]),
    );
    const { over } = reel;
    const f = reel.at === undefined ? IDLE : frames[reel.at];
    const won = over && run.won;
    const lived = over ? frames[frames.length - 1].night + 1 : 0;
    useEffect(() => {
        if (won) hold(code);
    }, [won, code, hold]);
    useEffect(() => {
        if (lived > +known) know(String(lived));
    }, [lived, known, know]);
    const edit = (next: string) => {
        setCode(next);
        reel.clear();
    };
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-3 @min-[38rem]:grid-cols-2">
                <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-2">
                    <CodePad name="作业说明书" title="每一步成功时结果为 0，失败时结果为 -1" value={code} onChange={edit} rows={level === 3 ? 5 : 6} names={say ? DEEDS : NAMES} keys={level === 3 ? MORE : KEYS} speech={SPEECH} at={reel.at !== undefined && f.line ? [{ line: f.line, name: '作业', k: JOB }] : []} fault={over ? run.line : undefined} locked={reel.running} onRun={reel.start} />
                    <dl className="flex flex-wrap content-start gap-x-3.5 text-[0.8125rem] leading-5 text-[var(--text-muted)]">
                        {WORDS.map(([name, says]) => {
                            const k = NAMES[name as keyof typeof NAMES];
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
                <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-2.5 text-[0.8125rem] leading-5 tabular-nums">
                    <p className="flex justify-between gap-2 whitespace-nowrap">
                        <span className="font-semibold">{reel.at === undefined ? '昨天留下的磁盘' : `第${COUNT[f.night]}夜，${NIGHTS[f.night].name}`}</span>
                        <span className="flex gap-2 text-[var(--text-muted)]">
                            {say ? <span style={{ color: f.call.endsWith('-1') ? 'var(--danger)' : 'var(--text)' }}>{told(f.call)}</span> : <code style={{ color: f.call.endsWith('-1') ? 'var(--danger)' : 'var(--text)' }}>{f.call}</code>}
                            {clock(f.t)}
                        </span>
                    </p>
                    <Hours f={f} printer={level === 3} />
                    {level < 3 && (
                        <dl className="grid grid-cols-4 gap-2">
                            <Reading name="程序">{f.program === '今天' ? '今天的' : '昨天的'}</Reading>
                            <Reading name={say ? '程序的输出' : 'result'} k={NAMES.result}>{f.result}</Reading>
                            <Reading name={say ? '错误记录' : 'errors'} k={NAMES.errors}>{f.errors}</Reading>
                            <Reading name="他人作业" bad={f.over && f.others < OTHERS}>{`${f.others} / ${OTHERS}`}</Reading>
                        </dl>
                    )}
                    <Mornings frames={frames} at={reel.at} count={nights} known={+known} />
                </div>
            </div>
            <Foot won={won} says={over ? run.says : undefined} tone={over ? (won ? 'good' : 'bad') : undefined} hints={LEVELS[level].hints}>
                <RunRow reel={reel} disabled={!code.trim()}>
                    执行
                </RunRow>
                <button type="button" data-undo="" className="btn-ghost btn-sm" disabled={code === held || reel.running} onClick={() => edit(held)}>
                    还原
                </button>
            </Foot>
        </div>
    );
}

export default function ThreeDoors() {
    const [level] = useLevel();
    return level ? <Away key={level} level={level} /> : <There />;
}
