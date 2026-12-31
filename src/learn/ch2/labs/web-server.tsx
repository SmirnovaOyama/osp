import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { useRailPress } from '../../../hooks/useRailPress';
import { Foot, RunRow, Slider, ink, play, reducedMotion, rem, useDraft, useLevel, useReel, useUnit } from '../../kit';
import { judge, LATEST, LEVELS, LONGEST, NAMES, named, pack, set, START, STEP, tidy, unpack, works, type Piece, type Request, type Run } from './web-server.sim';

/* The reader shapes four requests and says when each comes. Then servers of
   different makes serve the same four side by side, on one time axis with the
   requests themselves: full is computing, hollow is the database, a line is
   waiting, grey is what the server's make costs. */

const HUES = [2, 3, 5, 10];
const NAME = 32;
const BESIDE = rem(NAME);
const ROW = 28;
const across = (ms: number, axis: number) => `(100% - ${BESIDE}) * ${ms / axis}`;
const spanned = (from: number, to: number, axis: number): CSSProperties => ({ left: `calc(${BESIDE} + ${across(from, axis)})`, width: `calc(${across(to - from, axis)})` });

/** One request before it's sent: taken hold of anywhere, it goes along the axis. */
function Sent({ i, r, axis, on, locked, mark, onPick, onAt }: { i: number; r: Request; axis: number; on: boolean; locked: boolean; mark?: { text: string; bad: boolean }; onPick: () => void; onAt: (at: number) => void }) {
    const hold = useRef<{ x: number; at: number }>();
    const u = useUnit();
    const press = useRailPress({
        begin: () => (hold.current = undefined),
        to: (el, x) => {
            hold.current ??= { x, at: r.at };
            const ms = ((x - hold.current.x) / (el.getBoundingClientRect().width - NAME * u)) * axis;
            const at = Math.min(LATEST, Math.max(0, Math.round((hold.current.at + ms) / STEP) * STEP));
            if (locked || !i || at === r.at) return;
            play('notch');
            onAt(at);
        },
        undo: () => hold.current && onAt(hold.current.at),
        tap: false,
    });
    const end = r.at + r.cpu + r.db;
    return (
        <button
            type="button"
            className="relative block w-full touch-pan-y text-left select-none"
            style={{ ...ink(HUES[i]), height: ROW }}
            aria-pressed={on}
            aria-label={`请求 ${NAMES[i]}，${r.at} ms 到达，计算 ${r.cpu} ms，查询 ${r.db} ms`}
            disabled={locked}
            onClick={() => {
                if (!on) play('key');
                onPick();
            }}
            {...press}
        >
            <span className="lane-name absolute left-0" data-k="" style={{ top: `calc(${ROW / 2}px - 0.5625rem)`, padding: 0 }}>
                {NAMES[i]}
            </span>
            <span className="absolute inset-y-0 right-0 rounded-[6px] bg-[var(--surface-muted)]" style={{ left: BESIDE, boxShadow: on ? 'inset 0 0 0 1.5px var(--c)' : undefined }} />
            <span className="absolute inset-y-[5px] flex overflow-hidden rounded-[4px] bg-[var(--bg)]" style={{ ...spanned(r.at, end, axis), boxShadow: 'inset 0 0 0 1.5px var(--c)' }}>
                <span className="bg-[var(--c)]" style={{ width: `${(r.cpu / (r.cpu + r.db)) * 100}%` }} />
            </span>
            {mark && (
                <span className="absolute text-[0.8125rem] leading-[18px] whitespace-nowrap tabular-nums" style={{ left: `calc(${BESIDE} + 8px + ${across(end, axis)})`, top: (ROW - 18) / 2, color: mark.bad ? 'var(--danger)' : 'var(--text)' }}>
                    {mark.text}
                </span>
            )}
        </button>
    );
}

const CPU = 14;
const THIN = 7;
const GAP = 4;

function Server({ run, now, axis, pace }: { run: Run; now?: number; axis: number; pace: number }) {
    const { name, about } = named(run.kind);
    const till = Math.min(now ?? 0, run.end);
    const bar = (key: string, i: number, p: Piece, top: number, h: number) => {
        const c = p.what === 'cost' ? 'var(--text-muted)' : 'var(--c)';
        const look: CSSProperties = p.what === 'wait' ? { top: top + h / 2 - 0.75, height: 1.5, backgroundColor: c } : { top, height: h, ...(p.what === 'db' ? { boxShadow: `inset 0 0 0 1.5px ${c}`, borderRadius: 2 } : { backgroundColor: c }) };
        return (
            <span
                key={key}
                className="absolute transition-[width] ease-linear"
                hidden={now === undefined || p.from >= till}
                style={{ ...ink(HUES[i]), ...spanned(p.from, Math.max(p.from, Math.min(p.to, till)), axis), ...look, transitionDuration: `${pace}ms` }}
            />
        );
    };
    const pieces = run.rows.flatMap((row, i) => row.map((p, n) => ({ p, i, key: `${i}-${n}` })));
    return (
        <div role="img" aria-label={`${name}服务器：${now === undefined ? '尚未处理请求' : run.took.map((t, i) => `请求 ${NAMES[i]} 用时 ${t} ms`).join('，')}`}>
            <p className="flex items-baseline gap-2 text-[0.8125rem] leading-[1.375rem] text-[var(--text-muted)]">
                <span className="font-semibold text-[var(--text)]">{name}</span>
                <span>{about}</span>
                <span className="ml-auto text-sm leading-none font-semibold text-[var(--text)] tabular-nums">{now !== undefined && `${tidy(till)} ms`}</span>
            </p>
            <div className="relative" style={{ height: CPU + NAMES.length * (THIN + GAP) }}>
                <span className="lane-name absolute left-0" style={{ top: `calc(${CPU / 2}px - 0.5625rem)`, padding: 0 }}>
                    CPU
                </span>
                <span className="absolute right-0 rounded-[4px] bg-[var(--surface-muted)]" style={{ left: BESIDE, top: 0, height: CPU }} />
                {pieces.filter(({ p }) => works(p)).map(({ p, i, key }) => bar(`cpu-${key}`, i, p, 0, CPU))}
                {pieces.map(({ p, i, key }) => bar(key, i, p, CPU + GAP + i * (THIN + GAP), THIN))}
            </div>
        </div>
    );
}

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    // What was sent in an earlier level is found here, and fails here.
    const [first] = useDraft('0', START);
    const [third] = useDraft('2', first);
    const [text, keep] = useDraft(String(level), l.from === undefined ? START : l.from ? third : first);
    const all = useMemo(() => unpack(text), [text]);
    const run = useMemo(() => judge(level, all), [level, all]);
    const [on, pick] = useState(1);
    const last = Math.ceil(run.end);
    const pace = Math.min(260, Math.max(130, Math.round(8000 / last)));
    const reel = useReel(last, pace, at => {
        const starts = (what: Piece['what']) => run.runs.some(r => r.rows.flat().some(p => p.what === what && p.from >= at - 1 && p.from < at));
        if (starts('db')) play('flow');
        else if (starts('cpu')) play('tick');
    });
    const now = reel.at;
    const won = reel.over && run.won;
    const change = (who: number, what: keyof Request, v: number) => {
        reel.clear();
        keep(pack(set(all, who, what, v)));
    };
    const ended = (i: number) => now !== undefined && run.runs.every(r => now >= all[i].at + r.took[i]);
    const r = all[on];
    const slide = { k: HUES[on], locked: reel.running, unit: 'ms' };
    const ticks = Array.from({ length: Math.floor(l.axis / 10) + 1 }, (_, i) => i * 10);
    return (
        <>
            <div className="grid gap-3">
                <div className="grid gap-1.5" role="group" aria-label="四个请求">
                    {all.map((q, i) => (
                        <Sent key={i} i={i} r={q} axis={l.axis} on={i === on} locked={reel.running} mark={ended(i) ? run.marks[i] : undefined} onPick={() => pick(i)} onAt={at => { pick(i); change(i, 'at', at); }} />
                    ))}
                </div>
                <div className="grid grid-cols-3 gap-4" role="group" aria-label={`请求 ${NAMES[on]}`}>
                    <Slider {...slide} name="到达" value={r.at} min={0} max={LATEST} step={STEP} locked={reel.running || !on} onChange={v => change(on, 'at', v)} />
                    <Slider {...slide} name="计算" value={r.cpu} min={1} max={LONGEST} onChange={v => change(on, 'cpu', v)} />
                    <Slider {...slide} name="查询" value={r.db} min={0} max={LONGEST - 1} onChange={v => change(on, 'db', v)} />
                </div>
            </div>
            <div className="relative grid gap-2">
                {run.runs.map(s => (
                    <Server key={s.kind} run={s} now={now} axis={l.axis} pace={reel.running && !reducedMotion() ? pace : 0} />
                ))}
                <div className="relative h-[18px]" aria-hidden="true">
                    <span className="lane-name absolute left-0" style={{ padding: 0 }}>
                        ms
                    </span>
                    {ticks.map(t => (
                        <span key={t} className="absolute -translate-x-1/2 text-xs leading-[18px] text-[var(--text-muted)] tabular-nums" style={{ left: `calc(${BESIDE} + ${across(t, l.axis)})` }}>
                            {t}
                        </span>
                    ))}
                </div>
            </div>
            <Foot won={won} says={reel.over ? run.says : undefined} tone={reel.over && !won ? 'bad' : undefined} hints={l.hints}>
                <RunRow reel={reel}>发送</RunRow>
            </Foot>
        </>
    );
}

export default function WebServer() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
