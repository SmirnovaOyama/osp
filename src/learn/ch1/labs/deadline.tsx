import { useMemo, useState, type CSSProperties } from 'react';
import { Label, Note, Row, Table, ink, reducedMotion, useGoal, useTicker } from '../../kit';
import { END, TASKS, fcfs, latest, missed, play, toll, type Move } from './deadline.sim';

/* The reader is the scheduler. Whatever waits is a block as long as its work,
   pushed along by the present towards the wall its deadline is: how much room
   is left is there to see, and one that runs into the wall is missed. */

const HARD = 2;
const SOFT = 3;
const TICK = 100;
/** Tasks by the lane they come in: what comes again comes in the same one. */
const LANES = [...new Set(TASKS.map(x => x.name))].map(name => ({ name, hard: TASKS.some(x => x.name === name && x.hard), who: TASKS.flatMap((x, i) => (x.name === name ? [i] : [])) }));
const FIRST = fcfs(TASKS);
const TIMES = [0, 30, 60, 90, 120];
const pct = (t: number) => `${(t / END) * 100}%`;
const BLOCK = 'absolute inset-y-1 grid place-items-center rounded-[6px] text-xs font-medium tabular-nums';
const names = (list: readonly number[]) => list.map(i => TASKS[i].name).join('、');

type Toll = [hard: number, soft: number];
const worse = (a: Toll, b: Toll) => a[0] - b[0] || a[1] - b[1];

export default function Deadline() {
    const [auto, setAuto] = useState(false);
    const [moves, setMoves] = useState<Move[]>([]);
    const [now, setNow] = useState(0);
    const [scores, setScores] = useState<{ first?: Toll; mine?: Toll }>({});
    const p = useMemo(() => play(TASKS, moves), [moves]);
    const going = now < p.t;
    const over = p.over && !going;

    const settle = (done: readonly Move[], byRule: boolean) => {
        const got = toll(TASKS, done);
        if (byRule) setScores(s => ({ ...s, first: got }));
        else setScores(s => ({ ...s, mine: s.mine && worse(s.mine, got) < 0 ? s.mine : got }));
    };
    useTicker(going, TICK, () => {
        setNow(now + 5);
        if (now + 5 >= p.t && p.over) settle(moves, auto);
    });
    const [hard, soft] = toll(TASKS, moves);
    useGoal(0, over && auto);
    useGoal(1, over && !auto && hard === 0);
    useGoal(2, over && !auto && hard === 0 && soft === 1);

    const begin = (next: Move[], byRule: boolean, from: number) => {
        const after = play(TASKS, next);
        setAuto(byRule);
        setMoves(next);
        setNow(reducedMotion() ? after.t : from);
        if (reducedMotion() && after.over) settle(next, byRule);
    };
    const choose = !going && !p.over;
    const move = (m: Move) => begin([...moves, m], false, now);

    // What has gone wrong since the last choice, and at the end what it came to.
    const since = auto || !moves.length ? 0 : play(TASKS, moves.slice(0, -1)).t;
    const lost = missed(TASKS, p.runs, over ? Infinity : now);
    const [lostHard, lostSoft] = [lost.filter(i => TASKS[i].hard), lost.filter(i => !TASKS[i].hard)];
    const fresh = lost.filter(i => auto || latest(TASKS[i]) >= since);
    const harms = (list: readonly number[]) => [...new Set(list.map(i => TASKS[i].harm))].join('');
    const says = !over
        ? harms(fresh)
        : lostHard.length
          ? `${harms(lostHard.slice(0, 3))}${lostSoft.length ? `软实时任务也有 ${lostSoft.length} 个误时。` : '软实时任务则全部按时完成。'}`
          : lostSoft.length > 1
            ? `硬实时任务全部按时完成，软实时任务中有 ${lostSoft.length} 个误时：${names(lostSoft)}。`
            : `只有「${names(lostSoft)}」误时，其余 ${TASKS.length - 1} 个任务全部按时完成。`;
    const bad = (over ? lostHard : fresh.filter(i => TASKS[i].hard)).length > 0;
    const running = going ? p.runs.find(r => r.from <= now && now < r.to) : undefined;

    const glide = (going && now > 0 ? { transition: `left ${TICK}ms linear, clip-path ${TICK}ms linear` } : { transition: 'none' }) as CSSProperties;
    const block = (i: number) => {
        const x = TASKS[i];
        const run = p.runs.find(r => r.i === i && r.from <= now);
        const gone = !run && lost.includes(i);
        const from = run ? run.from : Math.min(latest(x), Math.max(x.at, now));
        const part = run ? Math.min(1, (now - run.from) / x.need) : 0;
        return (
            <span key={i}>
                <span className="absolute inset-y-1 rounded-l-[6px] bg-[var(--surface-muted)]" style={{ left: pct(x.at), width: pct(x.by - x.at) }} />
                <span className={BLOCK} style={{ left: pct(from), width: pct(x.need), ...glide, color: gone ? 'var(--bg)' : 'var(--c-ink)', backgroundColor: gone ? (x.hard ? 'var(--danger)' : 'var(--text-muted)') : 'color-mix(in oklab, var(--c) 20%, var(--bg))' }}>
                    {gone ? '误' : x.need}
                </span>
                {run && (
                    <span className={BLOCK} aria-hidden="true" style={{ left: pct(from), width: pct(x.need), ...glide, clipPath: `inset(0 ${(1 - part) * 100}% 0 0)`, color: 'var(--bg)', backgroundColor: 'var(--c-ink)' }}>
                        {x.need}
                    </span>
                )}
                <i className="absolute inset-y-0 w-[2px] bg-[var(--c-ink)]" style={{ left: pct(x.by) }} />
            </span>
        );
    };
    const lane = ({ name, hard, who }: (typeof LANES)[number]) => {
        const up = choose ? who.find(i => p.ready.includes(i)) : undefined;
        const x = TASKS[up ?? who.find(i => TASKS[i].by >= now) ?? who[0]];
        return (
            <button key={name} type="button" className="job" style={{ ...ink(hard ? HARD : SOFT), gridTemplateColumns: '3rem minmax(0, 1fr)', minHeight: '2.5rem', paddingBlock: '0.125rem' }} disabled={up === undefined} aria-label={`${name}，${x.at} ms 到达，需要 ${x.need} ms，截止时间为 ${x.by} ms`} onClick={() => up !== undefined && move(up)}>
                <span className="job-name">{name}</span>
                <span className="relative h-8">{who.map(block)}</span>
            </button>
        );
    };
    const row = (name: string, got?: Toll) => ({ cells: [name, got ? `${got[0]}` : '–', got ? `${got[1]}` : '–'] });
    return (
        <>
            <div className="flex items-baseline justify-between text-sm">
                <span>{running ? `CPU 正在执行「${TASKS[running.i].name}」` : over ? '全部任务都已有结果' : going ? 'CPU 空闲，等待下一个任务' : 'CPU 空闲，等待调度'}</span>
                <span className="tabular-nums">
                    <span className="font-display text-lg">{now}</span> ms
                </span>
            </div>
            <div className="relative grid gap-1">
                <Label>硬实时</Label>
                {LANES.filter(l => l.hard).map(lane)}
                <Label>软实时</Label>
                {LANES.filter(l => !l.hard).map(lane)}
                <div className="pointer-events-none absolute inset-y-0 right-[calc(0.625rem+1px)] left-[calc(4.25rem+1px)]" aria-hidden="true">
                    <i className="absolute top-0 bottom-5 -ml-[0.75px] w-[1.5px] bg-[var(--text)]" style={{ left: pct(now), ...glide }} />
                </div>
                <div className="relative mr-[calc(0.625rem+1px)] ml-[calc(4.25rem+1px)] h-4 text-xs text-[var(--text-muted)] tabular-nums" aria-hidden="true">
                    {TIMES.map(t => (
                        <span key={t} className="absolute -translate-x-1/2" style={{ left: pct(t) }}>
                            {t}
                        </span>
                    ))}
                </div>
            </div>
            <Note lines={4} tone={bad ? 'bad' : undefined}>
                {says}
            </Note>
            <Row>
                <button type="button" className={`${over ? 'btn-primary' : 'btn-secondary'} btn-sm`} disabled={!moves.length} onClick={() => begin([], false, 0)}>
                    重排
                </button>
                <button type="button" className="btn-secondary btn-sm" disabled={!choose || p.next === undefined} onClick={() => move('wait')}>
                    {choose && p.next !== undefined ? `等到 ${p.next} ms` : '等待任务'}
                </button>
                <button type="button" className="btn-secondary btn-sm" disabled={going && auto} onClick={() => begin(FIRST, true, 0)}>
                    先来先服务
                </button>
            </Row>
            <Table dense head={['误时个数', '硬实时', '软实时']} rows={[row('先来先服务', scores.first), row('读者最好成绩', scores.mine)]} />
        </>
    );
}
