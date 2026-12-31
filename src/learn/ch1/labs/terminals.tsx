import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { CodePad, ENTER, Foot, RUB, RunRow, ink, play, useDraft, useLevel, useReel, type PadKey, type Speech } from '../../kit';
import { before, CHANGE, judge, LEVELS, PAST, START, waitedFor, type Frame, type Level } from './terminals.sim';

/* The reader writes what the clock's interrupt does, and a room full of
   terminals lives by it. Whoever waits fills up; the CPU empties them as it
   comes by, so a wave goes after it round the room, and where the wave goes
   over the top somebody has waited too long. */

const [CPU, WAIT, ODD] = [2, 10, 5];
const NAMES = { cur: CPU, want: WAIT, key: ODD, mark: 6 };
const KEYS: readonly PadKey[] = [{ text: 'return │;', show: 'return' }, { text: 'if (│) ', show: 'if' }, { text: 'for (int i = 0; i < n; i++) ', show: 'for' }, 'cur', 'used', 'n', 'want[│]', 'i', { text: '(│)', show: '( )' }, { text: ' && ', show: '&&' }, ENTER, RUB];
const MORE: readonly PadKey[] = [...KEYS.slice(0, 7), 'key[│]', 'mark', ...KEYS.slice(7)];
const SAYS = { cur: '当前终端', used: '已连续执行的毫秒数', n: '终端总数', want: '终端 ① 有工作', '(cur + 1) % n': '下一个终端', return: '由 ① 占用 CPU', 'return -1;': '使 CPU 空闲' };
const SPEECH: Speech = { head: '时钟中断了 CPU', says: SAYS, short: { pick: '程序' }, also: ['return -1;', '(cur + 1) % n'], asks: ['want', 'key'] };
/** Round the room from where it stands: nobody who counts terminals counts them with a remainder. */
const ROUND: Speech = { ...SPEECH, says: { ...SAYS, '(cur + │) % n': '当前终端之后第 ① 个终端' }, also: [...SPEECH.also!, '(cur + │) % n'] };
const LAST_ONE: Speech = { ...ROUND, says: { ...ROUND.says, key: '终端 ① 有新字符', mark: '记住的终端号', '(mark + │) % n': '记住的终端之后第 ① 个终端' }, also: [...ROUND.also!, '(mark + │) % n', 'mark = │;'] };
const WORDS: readonly [string, string][] = [
    ['cur', '当前终端'],
    ['used', '它已连续执行的毫秒数'],
    ['n', '终端总数'],
    ['want[i]', '终端 i 有工作'],
    ['-1', 'CPU 空闲'],
];
const LAST: readonly [string, string][] = [
    ...WORDS.filter(([w]) => w !== 'n' && w !== '-1'),
    ['key[i]', '终端 i 有新字符'],
    ['mark', '记住的终端号'],
];

const color = (k: number) => `var(--curve-${k}-ink)`;
const secs = (ms: number) => (ms / 1000).toFixed(2);

/** The last level has more to be told of, and its room gives way for it: every level is as tall as the others. */
function Room({ f, level }: { f: Frame; level: Level }) {
    const cols = level.n === 64 ? 16 : 20;
    const busy = f.waits.filter(w => w >= 0).length;
    return (
        <div role="img" aria-label={`${level.n} 个终端中有 ${busy} 个正在工作，CPU 位于 ${f.cur} 号终端`} className={`grid gap-[2px] @min-[38rem]:h-44 ${level.keyLimit ? 'h-28' : 'h-[8.3rem]'}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: 'minmax(0, 1fr)' }}>
            {f.waits.map((w, i) => {
                const most = i === level.odd && level.keyLimit ? level.keyLimit : level.limit;
                const here = i === f.cur && (f.doing !== 'idle' || !f.t);
                const late = w > most;
                const look: CSSProperties = {
                    backgroundColor: here && f.doing !== 'change' ? color(CPU) : late ? 'var(--danger)' : w >= 0 ? `color-mix(in oklab, var(--curve-${WAIT}) 20%, var(--bg))` : 'var(--surface-muted)',
                    boxShadow: i === level.odd ? `inset 0 0 0 2px ${color(ODD)}` : here ? `inset 0 0 0 2px ${color(CPU)}` : undefined,
                };
                return (
                    <span key={i} className="relative overflow-hidden rounded-[3px]" style={look}>
                        {!here && !late && w > 0 && <i className="absolute inset-x-0 bottom-0 -z-0" style={{ height: `${(w / most) * 100}%`, backgroundColor: `var(--curve-${WAIT})`, opacity: i === level.odd ? 0.8 : 1 }} />}
                    </span>
                );
            })}
        </div>
    );
}

/** What the last moments of the CPU went into, the latest at the right. */
function Past({ past }: { past: readonly number[] }) {
    const runs: { what: number; from: number; len: number }[] = [];
    past.forEach((what, i) => {
        const last = runs[runs.length - 1];
        if (last?.what === what) last.len++;
        else runs.push({ what, from: PAST - past.length + i, len: 1 });
    });
    return (
        <div className="relative h-3.5 overflow-hidden rounded-[4px] bg-[var(--surface-muted)]">
            {runs.map(r => (r.what >= 0 || r.what === CHANGE) && <i key={r.from} className="absolute inset-y-0" style={{ left: `${(r.from / PAST) * 100}%`, width: `calc(${(r.len / PAST) * 100}% - 1px)`, backgroundColor: r.what === CHANGE ? 'var(--text-muted)' : color(CPU) }} />)}
        </div>
    );
}

const Reading = ({ name, value, most, unit, bad }: { name: string; value: string; most: string; unit: string; bad: boolean }) => (
    <div className="min-w-0">
        <dt className="text-[var(--text-muted)]">{name}</dt>
        <dd className="whitespace-nowrap" style={bad ? { color: 'var(--danger)' } : undefined}>
            <span className="text-sm font-semibold">{value}</span> {most} {unit}
        </dd>
    </div>
);
/** What the program has written down, in the colour it has there. It's a long name over a short number, and
 *  the one beside it is the other way round: on a phone each makes room for the other. */
const Kept = ({ mark }: { mark: number }) => (
    <div className="-ml-6 whitespace-nowrap text-right">
        <dt style={{ color: color(NAMES.mark) }}>记住的终端号</dt>
        <dd className="text-sm font-semibold leading-5">{mark}</dd>
    </div>
);

function Play({ level }: { level: number }) {
    const task = LEVELS[level];
    // One program for all the levels: each asks more of the one that held before.
    const [code, setCode] = useDraft('pick', START);
    // The last one that solved a level: that's what a spoilt one goes back to.
    const [held, hold] = useDraft('held', START);
    const [sent, send] = useState<{ code: string }>();
    // Some programs take a while to be tried, so they're tried when they're sent, not as they're typed.
    const run = useMemo(() => judge(level, sent?.code ?? 'return cur;'), [level, sent]);
    const { frames } = run;
    const heard = useMemo(() => {
        let last = 0;
        return frames.map((f, i) => {
            if (f.typed) return 'key' as const;
            if (!i || f.cur === frames[i - 1].cur || i - last < 5) return undefined;
            last = i;
            return 'tick' as const;
        });
    }, [frames]);
    const reel = useReel(
        frames.length - 1,
        at => (at < 30 ? 75 : at < 60 ? 55 : 42),
        at => {
            const sound = heard[at];
            if (sound) play(sound);
        },
    );
    const start = useRef(reel.start);
    start.current = reel.start;
    useEffect(() => {
        if (sent) start.current();
    }, [sent]);
    const { over } = reel;
    const at = reel.at ?? 0;
    const f = frames[at];
    const won = over && run.won;
    useEffect(() => {
        if (won) hold(code);
    }, [won, code, hold]);
    const edit = (next: string) => {
        setCode(next);
        reel.clear();
    };
    const go = () => send({ code });
    const busy = f.waits.filter(w => w >= 0).length;
    const words = level === 3 ? LAST : WORDS;
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-3 @min-[38rem]:grid-cols-[19rem_minmax(0,1fr)]">
                <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-2">
                    <CodePad name="时钟中断处理程序" title="时钟每 1 ms（毫秒）中断一次，系统随即调用 `pick`" value={code} onChange={edit} before={before(level)} after={['}']} rows={5} names={NAMES} keys={level === 3 ? MORE : KEYS} speech={[SPEECH, SPEECH, ROUND, LAST_ONE][level]} fault={over ? run.line : undefined} locked={reel.running} onRun={go} />
                    <dl className="flex flex-wrap content-start gap-x-3.5 text-[0.8125rem] leading-5 text-[var(--text-muted)] @min-[38rem]:min-h-[3.9rem]">
                        {words.map(([name, says]) => (
                            <div key={name} className="flex gap-1.5">
                                <dt>
                                    <code style={name.replace('[i]', '') in NAMES ? { ...ink(1), color: color(NAMES[name.replace('[i]', '') as keyof typeof NAMES]) } : { color: 'var(--text)' }}>{name}</code>
                                </dt>
                                <dd>{says}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-2 text-[0.8125rem] leading-5 tabular-nums">
                    <p className="flex justify-between text-[var(--text-muted)]">
                        {task.odd === undefined ? (
                            <span>
                                <span style={{ color: color(WAIT) }}>忙碌的终端</span> {busy} / {task.n}
                            </span>
                        ) : (
                            <span style={{ color: color(ODD) }}>{level ? `${task.odd} 号终端的用户正在键入字符` : `${task.odd} 号终端的程序陷入死循环`}</span>
                        )}
                        <span>{secs(f.t)} 秒</span>
                    </p>
                    <Room f={f} level={task} />
                    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5" role="img" aria-label={`CPU 最近 ${PAST} ms 的去向`}>
                        <span className="flex gap-2">
                            <span style={{ color: color(CPU) }}>执行</span>
                            {task.change > 0 && <span className="text-[var(--text-muted)]">切换</span>}
                        </span>
                        <Past past={f.past} />
                    </div>
                    <dl className={`flex justify-between ${level === 3 ? 'gap-1 [word-spacing:-0.05em]' : 'gap-3'}`}>
                        {task.keyLimit && <Reading name="按键等待" value={waitedFor(f.keyWorst, task.keyLimit)} most={`≤ ${task.keyLimit / 1000}`} unit="秒" bad={f.keyWorst > task.keyLimit} />}
                        <Reading name="最长等待" value={waitedFor(f.worst, task.limit)} most={`≤ ${task.limit / 1000}`} unit="秒" bad={f.worst > task.limit} />
                        {task.useful && <Reading name="有效时间" value={(Math.floor(f.useful * 10) / 10).toFixed(1)} most={`≥ ${task.useful}`} unit="%" bad={over && f.useful < task.useful} />}
                        {level === 3 && <Kept mark={f.mark} />}
                    </dl>
                </div>
            </div>
            <Foot won={won} says={over ? run.says : undefined} tone={over ? (won ? 'good' : 'bad') : undefined} hints={task.hints}>
                <RunRow reel={{ ...reel, start: go }}>执行</RunRow>
                <button type="button" data-undo="" className="btn-ghost btn-sm" disabled={code === held || reel.running} onClick={() => edit(held)}>
                    还原
                </button>
            </Foot>
        </div>
    );
}

export default function Terminals() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
