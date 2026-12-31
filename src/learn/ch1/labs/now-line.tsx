import { useMemo, useState } from 'react';
import { Foot, RunRow, Slider, ink, play, reducedMotion, useDraft, useLevel, useReel } from '../../kit';
import { axis, box, choices, go, judge, LEVELS, mean, MOST, NAMES, read, total, write, type Machine, type Part, type Ran } from './now-line.sim';

/* Two machines on one axis: over it the box, which shows its programs all
   going on at once and only says when each is done, and under it the reader's
   own, open from the start. The box's times stand as strokes in the reader's
   lanes, to be met by turning what the machine is made of. When a conclusion
   is put to the test the box opens, and its bars come apart into turns. */

const HUES = [2, 3, 5, 10];
const NAME = 18;
const TIME = 34;
const LANE = 20;
const BAR = 14;
const HEAD = 24;
const BLOCK = HEAD + LANE * NAMES.length;
const GAP = 10;
const PARTS: readonly { part: Part; name: string; unit?: string }[] = [
    { part: 'cpus', name: 'CPU' },
    { part: 'slice', name: '时间片', unit: 'ms' },
    { part: 'cost', name: '开销', unit: 'ms' },
];
const FRAMES = 40;
const PACE = 150;

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    // The programs that did for one level are found again in the next, except in the last.
    const [first] = useDraft('0', l.start);
    const [second] = useDraft('1', first);
    const [text, keep] = useDraft(String(level), level === 2 ? second : level === 1 ? first : l.start);
    const work = useMemo(() => read(text, l), [text, l]);
    const [meant, setMeant] = useDraft(`mine-${level}`, write(l.first));
    const mine = useMemo(() => mean(meant, l), [meant, l]);
    const [nth, setNth] = useState(1);

    const fits = useMemo(() => box(l, work, nth), [l, work, nth]);
    const verdict = useMemo(() => judge(l, work, fits, mine), [l, work, fits, mine]);
    const own = useMemo(() => go(work, mine), [work, mine]);
    const shut = useMemo(() => go(work, fits[0]), [work, fits]);

    const run = useReel(FRAMES, PACE, () => play('tick'));
    const test = useReel(FRAMES, PACE, () => play('tick'));
    /** The box has run these programs to the end. Nothing is judged yet, but for the guide it's an attempt that was seen. */
    const seen = run.over;
    const testing = !l.rival && seen;
    const reel = testing ? test : run;
    const open = l.rival ?? (test.at === undefined ? undefined : verdict.inside);
    const above = useMemo(() => (open ? go(work, open) : shut), [work, open, shut]);

    const length = Math.max(shut.end, l.rival || testing ? own.end : 0);
    const now = reel.at === undefined ? undefined : (reel.at / FRAMES) * length;
    const end = axis(Math.max(shut.end, own.end));
    const judged = l.rival ? run.over : test.over;
    const won = judged && verdict.won;

    const turn = (part: Part, v: number) => {
        test.clear();
        if (l.rival) run.clear();
        setMeant(write({ ...mine, [part]: v }));
    };
    const cut = (i: number, ms: number) => {
        run.clear();
        test.clear();
        if (seen) setNth(nth + 1);
        keep(work.map((was, n) => (n === i ? ms : was)).join());
    };

    const left = (ms: number) => `calc(${NAME}px + (100% - ${NAME + TIME}px) * ${ms / end})`;
    const wide = (ms: number) => `calc((100% - ${NAME + TIME}px) * ${ms / end})`;
    const moves = reel.running && !reducedMotion() ? { transitionDuration: `${PACE}ms`, transitionTimingFunction: 'linear' } : { transitionDuration: '0ms' };
    /** Whether the box has said when this program was done. */
    const told = (i: number) => !!work[i] && (!!l.rival || seen || (now !== undefined && now >= shut.done[i]));

    const machine = (top: number, name: string, made: string, ran: Ran, mode: 'box' | 'own', closed?: boolean) => {
        const until = now ?? (mode === 'own' || !closed || seen ? ran.end : 0);
        const says = work.flatMap((ms, i) => (ms && (mode === 'own' || told(i)) ? [`程序 ${NAMES[i]} 在 ${ran.done[i]} ms 完成`] : [])).join('，');
        return (
            <div role="img" aria-label={`${name}，${made}：${says || '尚未运行'}`} className="absolute inset-x-0" style={{ top, height: BLOCK }}>
                <p className="flex items-baseline justify-between gap-2 text-[0.8125rem] leading-[1.125rem] whitespace-nowrap text-[var(--text-muted)] tabular-nums">
                    <span className="font-semibold">{name}</span>
                    <span>{made}</span>
                </p>
                {work.map((ms, i) => {
                    const y = HEAD + i * LANE + (LANE - BAR) / 2;
                    const met = told(i) && ran.done[i] === shut.done[i];
                    return (
                        <div key={i} style={ink(HUES[i])}>
                            <span className="absolute left-0 text-[0.8125rem] leading-[1.125rem] font-semibold text-[var(--c-ink)]" style={{ top: y - 2 }}>
                                {NAMES[i]}
                            </span>
                            <span className="absolute rounded-[3px] bg-[var(--surface-muted)]" style={{ left: NAME, right: TIME, top: y, height: BAR }} />
                            {closed ? (
                                <span className="absolute rounded-[3px] bg-[var(--c)] transition-[width]" style={{ left: NAME, width: wide(Math.min(until, ran.done[i])), top: y, height: BAR, ...moves }} />
                            ) : (
                                ran.turns
                                    .filter(t => t.who === i && t.since < until)
                                    .map(t => (
                                        <span key={t.since}>
                                            {t.from > t.since && <span className="absolute bg-[var(--danger)]" style={{ left: left(t.since), width: wide(Math.min(until, t.from) - t.since), top: y + BAR / 2 - 1, height: 2 }} />}
                                            {until > t.from && <span className="absolute bg-[var(--c)]" style={{ left: left(t.from), width: wide(Math.min(until, t.to) - t.from), top: y, height: BAR }} />}
                                        </span>
                                    ))
                            )}
                            {mode === 'own' && told(i) && <span className="absolute w-[2px] bg-[var(--text)]" style={{ left: `calc(${left(shut.done[i])} - 1px)`, top: y - 2, height: BAR + 4 }} />}
                            {!!ms && (mode === 'own' || told(i)) && (
                                <span
                                    className="absolute right-0 text-[0.8125rem] leading-[1.125rem] tabular-nums"
                                    style={{ top: y - 2, color: mode === 'box' ? 'var(--text)' : met ? 'var(--status-positive)' : told(i) ? 'var(--danger)' : 'var(--text-muted)', fontWeight: mode === 'box' || met ? 600 : 400 }}
                                >
                                    {ran.done[i]}
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>
        );
    };
    const made = (m?: Machine) =>
        PARTS.map(({ part, name, unit }) => {
            const v = m ? m[part] : choices(l, part).length === 1 ? choices(l, part)[0] : '?';
            return unit ? `${name} ${v} ${unit}` : `${v} 个 ${name}`;
        }).join('，');
    const below = BLOCK + GAP;
    const foot = below + BLOCK + 2;
    const sum = total(work);
    return (
        <>
            <div className="grid gap-1.5">
                <p className="flex justify-between gap-2 text-[0.8125rem] leading-[1.125rem] text-[var(--text-muted)] tabular-nums">
                    <span className="font-semibold">四道程序的长度</span>
                    <span style={{ color: l.budget && sum > l.budget ? 'var(--danger)' : undefined }}>
                        合计 {sum}
                        {l.budget && ` / ${l.budget}`} ms
                    </span>
                </p>
                <div className="grid grid-cols-2 gap-x-6 @min-[30rem]:grid-cols-4">
                    {work.map((ms, i) => (
                        <Slider key={i} name={NAMES[i]} k={HUES[i]} value={ms} min={l.least} max={MOST} unit={ms ? 'ms' : undefined} show={ms ? undefined : () => '无'} onChange={v => cut(i, v)} />
                    ))}
                </div>
            </div>

            <div className="relative select-none" style={{ height: foot + 16 }}>
                {machine(0, l.rival ? '甲机' : `第 ${nth} 台机器`, made(open), above, 'box', !open)}
                {machine(below, l.rival ? '乙机' : '读者的推断', made(mine), own, 'own')}
                {[0, 1, 2, 3, 4].map(n => (
                    <span key={n} className="absolute -translate-x-1/2 text-xs leading-4 text-[var(--text-muted)] tabular-nums" style={{ left: left((end / 4) * n), top: foot }}>
                        {(end / 4) * n}
                    </span>
                ))}
                <span className="absolute right-0 text-xs leading-4 text-[var(--text-muted)]" style={{ top: foot }}>
                    ms
                </span>
                {now !== undefined &&
                    now < length &&
                    [0, below].map(top => <span key={top} className="pointer-events-none absolute w-[1.5px] bg-[var(--text)] transition-[left]" style={{ left: `calc(${left(now)} - 0.75px)`, top: top + HEAD, height: BLOCK - HEAD, ...moves }} />)}
            </div>

            <div className="grid grid-cols-3 gap-x-5">
                {PARTS.map(({ part, name, unit }) => {
                    const of = choices(l, part);
                    return of.length > 1 ? (
                        <Slider key={part} name={name} value={mine[part]} min={of[0]} max={of[of.length - 1]} unit={unit} onChange={v => turn(part, v)} />
                    ) : (
                        <div key={part} className="slider-head self-start">
                            <span>{name}</span>
                            <span className="slider-value">
                                {of[0]}
                                {unit && <small>{unit}</small>}
                            </span>
                        </div>
                    );
                })}
            </div>

            <Foot won={won} says={judged ? verdict.says : undefined} tried={seen} tone={judged && !won ? 'bad' : undefined} hints={l.hints}>
                <RunRow reel={reel} disabled={!sum}>
                    {testing ? '核对' : '运行'}
                </RunRow>
            </Foot>
        </>
    );
}

export default function NowLine() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
