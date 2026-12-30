import { useMemo, useState, type CSSProperties } from 'react';
import { Bars, Lanes, Segmented, Stats, ink, reducedMotion, useGoal, useTicker } from '../../kit';
import { PROGRAMS, places, play, worked, type Place } from './run-three.sim';

/* The reader hands out the CPU, first with one program in memory at a time,
   then with all three. A program is a strip as long as its work, blocks for
   computing and a line for a device; the gaps in the CPU's lane are it doing
   nothing. */

const ALONE = 310;
const LONGEST = Math.max(...PROGRAMS.map(p => p.bursts.reduce((a, b) => a + b)));

export default function RunThree() {
    const [many, setMany] = useState(false);
    const [picks, setPicks] = useState<number[]>([]);
    const [now, setNow] = useState(0);
    const [best, setBest] = useState<{ one: number; many: number }>({ one: NaN, many: NaN });
    const p = useMemo(() => play(PROGRAMS, picks, many), [picks, many]);
    const going = now < p.t;
    useTicker(going, 60, () => setNow(t => Math.min(p.t, t + 5)));

    const over = p.over && !going;
    const idle = now - worked(p.runs, now);
    useGoal(0, over && !many);
    useGoal(1, over && many && p.t < 180);
    useGoal(2, over && many && idle === 0);

    const again = (next = many) => {
        setMany(next);
        setPicks([]);
        setNow(0);
    };
    const pick = (i: number) => {
        const after = play(PROGRAMS, [...picks, i], many);
        setPicks([...picks, i]);
        if (reducedMotion()) setNow(after.t);
        if (after.over) setBest(many ? { ...best, many: Math.min(best.many || Infinity, after.t) } : { ...best, one: after.t });
    };
    const at = places(PROGRAMS, p, now);
    const choose = !going && !p.over;
    const says: Record<Place, string> = { ready: many ? '就绪' : '未装入', cpu: 'CPU', io: 'I/O', done: '已完成' };
    return (
        <>
            <div className="flex items-center justify-between gap-3">
                <Segmented
                    aria-label="内存中的程序道数"
                    options={[
                        { id: 'one', label: '单道' },
                        { id: 'many', label: '多道' },
                    ]}
                    value={many ? 'many' : 'one'}
                    onChange={id => again(id === 'many')}
                />
                <button type="button" className="btn-secondary btn-sm" disabled={!picks.length} onClick={() => again()}>
                    重置
                </button>
            </div>
            <div className="grid gap-1.5">
                {PROGRAMS.map((x, i) => (
                    <button
                        key={x.name}
                        type="button"
                        className="job"
                        style={ink(i + 1)}
                        data-at={at[i]}
                        disabled={!choose || !p.ready.includes(i)}
                        aria-label={`${x.name}，${says[at[i]]}，${x.bursts.map((ms, n) => `${n % 2 ? 'I/O' : '计算'} ${ms} ms`).join('，')}`}
                        onClick={() => pick(i)}
                    >
                        <span className="job-name">{x.name}</span>
                        <span className="job-work">
                            {x.bursts.map((ms, n) => {
                                const run = p.runs.filter(r => r.i === i)[n];
                                const part = run ? Math.min(1, Math.max(0, (now - run.from) / ms)) : 0;
                                return (
                                    <span key={n} data-io={n % 2 ? '' : undefined} style={{ width: `${(ms / LONGEST) * 100}%`, '--part': part } as CSSProperties}>
                                        {ms}
                                    </span>
                                );
                            })}
                        </span>
                        <span className="job-at">{says[at[i]]}</span>
                    </button>
                ))}
            </div>
            <Lanes
                end={ALONE}
                now={now}
                unit="ms"
                nameWidth="2.25rem"
                lanes={[
                    { name: 'CPU', bars: p.runs.filter(r => !r.io).map(r => ({ from: r.from, to: r.to, k: r.i + 1, who: PROGRAMS[r.i].name })) },
                    ...PROGRAMS.map((x, i) => ({ name: x.name, k: i + 1, bars: p.runs.filter(r => r.i === i).map(r => ({ from: r.from, to: r.to, k: i + 1, wait: r.io })) })),
                ]}
            />
            <Stats
                items={[
                    { name: '用时', value: now, unit: 'ms' },
                    { name: 'CPU 空闲', value: idle, unit: 'ms', tone: over ? (idle ? 'bad' : 'good') : undefined },
                    { name: '利用率', value: now ? Math.round((worked(p.runs, now) / now) * 100) : NaN, unit: '%' },
                ]}
            />
            <Bars
                unit="ms"
                max={ALONE}
                items={[
                    { name: '单道', value: best.one },
                    { name: '多道最短', value: best.many, tone: 'on' },
                ]}
            />
        </>
    );
}
