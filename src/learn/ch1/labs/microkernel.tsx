import { useMemo, useState, type CSSProperties } from 'react';
import { Foot, Panel, RunRow, Stats, Stepper, ink, play, reducedMotion, useDraft, useDrag, useLevel, useReel, useUnit, useWidth } from '../../kit';
import { ALL, BLOCKS, columns, CORE, isPlan, kernelSize, LEVELS, mates, move, ROOM, run, SERVICES, START, type Frame, type Plan, type Stop } from './microkernel.sim';

/* The reader puts five services into the kernel or into processes outside it.
   Then a client reads a file, and its request is a thread that leaves a number
   each time it goes through the line between them; meanwhile some service
   crashes, and takes along whoever stands in the same place. */

const COLUMNS = SERVICES.length + 1;
/** Down the drawing in px: the services outside, the line, those in the kernel, its core with its name, and the tracks for asking and for answering. */
const DOWN = { up: 32, line: 106, down: 124, box: 52, core: 192, name: 50, ask: 201, answer: 211, h: 264 };
const down = (u: number) => Object.fromEntries(Object.entries(DOWN).map(([k, v]) => [k, v * u])) as typeof DOWN;
const EASE = 'left 320ms ease-out, top 320ms ease-out, width 320ms ease-out';
const STILL: CSSProperties = { transition: 'none' };

/* ── the thread ── */

interface Thread {
    d: string;
    /** How long it is when it comes to each stop. */
    upto: number[];
    /** Where it goes through the line, and at which stop it has. */
    crossings: { x: number; stop: number }[];
}
/** `x` is the middle of each one's column, `out` who stands over the line. */
function thread(path: readonly Stop[], x: Record<'client' | 'file' | 'disk', number>, out: Record<'client' | 'file' | 'disk', boolean>, Y: typeof DOWN): Thread {
    const foot = (s: 'client' | 'file' | 'disk') => (out[s] ? Y.up : Y.down) + Y.box;
    const at: [number, number][] = [[x.client + 8, foot('client') - 6]];
    const upto = [0];
    const crossings: Thread['crossings'] = [];
    let length = 0;
    const to = (px: number, py: number) => {
        const [a, b] = at[at.length - 1];
        length += Math.abs(px - a) + Math.abs(py - b);
        if (b < Y.line !== py < Y.line) crossings.push({ x: px, stop: upto.length });
        at.push([px, py]);
    };
    for (let i = 1; i < path.length; i++) {
        const [from, here, next] = [path[i - 1], path[i], path[i + 1]];
        // Whatever comes from the disk, or goes on to the client, is an answer.
        const answer = here === 'client' || next === 'client' || from === 'disk' || (from === 'core' && path[i - 2] === 'disk');
        const track = answer ? Y.answer : Y.ask;
        if (here === 'core') {
            const side = from === 'client' ? 8 : from === 'disk' ? 8 : next === 'client' ? -6 : 18;
            const who = from as 'client' | 'file' | 'disk';
            to(x[who] + side, at[at.length - 1][1]);
            to(x[who] + side, track);
        } else if (from === 'core') {
            const side = here === 'client' ? -8 : here === 'disk' ? -8 : answer ? 6 : -18;
            to(x[here] + side, track);
            to(x[here] + side, foot(here) - (here === 'file' && answer ? 11 : 6));
        } else {
            // In the same place: straight across, one line to go and one to come back.
            to(at[at.length - 1][0], foot(here) - (here === 'disk' ? 6 : 11));
            to(x[here as 'file' | 'disk'] + (here === 'disk' ? 0 : 6), at[at.length - 1][1]);
        }
        upto.push(length);
    }
    return { d: `M${at.map(p => p.join(' ')).join('L')}`, upto, crossings };
}

/** Slowly at first; then everybody knows the way. */
const pace = (f: Frame, i: number) => (f.dead.length ? 1300 : i === 0 ? 250 : f.failed ? 420 : i <= 8 ? 300 : i <= 17 ? 160 : 70);

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    const [kept, keep] = useDraft('plan', START);
    const plan: Plan = isPlan(kept) ? kept : START;
    const [askText, setAsk] = useDraft('ask', '1');
    const [aheadText, setAhead] = useDraft('ahead', '1');
    const [ask, ahead] = [Number(askText), Number(aheadText)];
    const { frames, won, says } = useMemo(() => run(level, plan, ask, ahead), [level, plan, ask, ahead]);
    const reel = useReel(
        frames.length - 1,
        at => pace(frames[at], at),
        at => {
            const [was, f] = [frames[at - 1], frames[at]];
            if (f.dead.length) play('unplug');
            else if (was.dead.length) play('plug');
            else if (f.crossed > was.crossed) play('tick');
        },
    );
    const f = reel.at === undefined ? undefined : frames[reel.at];
    const [picked, pick] = useState<number>();
    const [box, w] = useWidth();
    const u = useUnit();
    const Y = down(u);

    const put = (i: number, to: 'kernel' | 'alone' | number) => {
        pick(undefined);
        const next = move(plan, i, to);
        if (next === plan) return;
        reel.clear();
        keep(next);
    };
    const drag = useDrag({
        can: () => !reel.running,
        drop: (thing, place) => put(Number(thing), place === 'kernel' || place === 'alone' ? place : Number(place)),
    });
    const tap = (i: number) => {
        // Another one from the same place isn't somewhere to go: it's picked instead.
        if (picked === undefined || plan[picked] === plan[i]) {
            play('lift');
            pick(picked === i ? undefined : i);
        } else {
            play('place');
            put(picked, plan[i] === '0' ? 'kernel' : i);
        }
    };
    const hand = drag.held === null ? picked : Number(drag.held);
    const canLeave = hand !== undefined && (plan[hand] === '0' || mates(plan, hand).length > 1);
    /** Where the one in hand could go is drawn in the accent, and stronger under the finger. */
    const lit = (place: string, fits: boolean) => (!fits ? undefined : drag.over === place ? 'var(--accent)' : 'color-mix(in oklab, var(--accent) 55%, var(--bg))');

    const cols = columns(plan);
    const col = w / COLUMNS;
    const wide = Math.min(92 * u, col - 4);
    const x = (i: number) => (i + 0.5) * col;
    const line = f && f.path.length > 1 ? thread(f.path, { client: x(0), file: x(cols[0] + 1), disk: x(cols[1] + 1) }, { client: true, file: plan[0] !== '0', disk: plan[1] !== '0' }, Y) : undefined;
    const crossed = line && f ? line.crossings.map((c, n) => ({ ...c, n: n + 1 })).filter(c => c.stop <= f.upto) : [];
    // One that goes through at the same place again takes the place of the last.
    const numbers = line && line.crossings.length < 10 ? crossed : [];
    const processes = SERVICES.flatMap((_, i) => (plan[i] !== '0' && mates(plan, i)[0] === i ? [i] : []));
    const size = kernelSize(plan);
    const all = f?.got === BLOCKS;
    const each = f && all && reel.over ? f.crossed / BLOCKS : NaN;
    const smooth: CSSProperties = reducedMotion() ? STILL : { transition: EASE };
    const look = 'absolute grid content-start justify-items-center p-0 pt-[3px] text-center text-xs leading-[1.0625rem] font-medium';
    return (
        <>
            <div ref={box} className="relative min-w-0 select-none" style={{ height: Y.h }} role="group" aria-label="各项服务的位置" {...drag.on}>
                <div data-drop="alone" className="absolute inset-x-0 top-0" style={{ height: Y.line }}>
                    <span className="absolute top-0.5 left-1 text-xs text-[var(--text-muted)]">用户态</span>
                </div>
                <button
                    type="button"
                    data-drop="kernel"
                    aria-label={hand === undefined ? '内核' : `把${SERVICES[hand].name}移入内核`}
                    disabled={reel.running || picked === undefined || plan[picked] === '0'}
                    className="absolute inset-x-0 bottom-0 cursor-default rounded-b-[var(--radius-md)] border-t-[1.5px] border-[var(--text)] transition-colors"
                    style={{
                        top: Y.line,
                        backgroundColor: f?.halted ? 'color-mix(in oklab, var(--danger) 18%, var(--bg))' : 'var(--surface-muted)',
                        boxShadow: hand !== undefined && plan[hand] !== '0' ? `inset 0 0 0 ${drag.over === 'kernel' ? 2 : 1.5}px ${lit('kernel', true)}` : undefined,
                    }}
                    onClick={() => {
                        play('place');
                        put(picked!, 'kernel');
                    }}
                >
                    <span className="absolute bottom-0.5 left-2 text-xs" style={{ color: f?.halted ? 'var(--danger)' : 'var(--text-muted)' }}>
                        {f?.halted ? '停机' : '内核态'}
                    </span>
                </button>
                <div className="pointer-events-none absolute inset-x-1.5 flex items-end rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg)] px-2 pb-1 text-xs" style={{ top: Y.core, height: Y.name }}>
                    进程间通信、中断、底层存储管理
                </div>
                {canLeave && (
                    <button
                        type="button"
                        data-drop="alone"
                        className="absolute top-0 right-0.5 h-7 rounded-[9px] border border-dashed bg-[var(--bg)] text-xs text-[var(--accent-ink)]"
                        style={{ left: 2 * col, borderColor: lit('alone', true) }}
                        onClick={() => {
                            play('place');
                            put(picked!, 'alone');
                        }}
                    >
                        单独的进程
                    </button>
                )}
                {w > 0 && (
                    <>
                        <span className={`${look} rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg)]`} style={{ left: x(0) - wide / 2, top: Y.up, width: wide, height: Y.box }}>
                            <span>客户</span>
                            <span className="text-[var(--text-muted)] tabular-nums">{f?.got ?? 0} 块</span>
                        </span>
                        {SERVICES.map((s, i) => {
                            const [inside, dead, halted] = [plan[i] === '0', !!f?.dead.includes(i), !!f?.halted];
                            const group = mates(plan, i);
                            const [first, last] = inside ? [true, true] : [cols[i] === Math.min(...group.map(m => cols[m])), cols[i] === Math.max(...group.map(m => cols[m]))];
                            const held = drag.held === String(i);
                            // The tiles of one process touch, so that there's one box around them all.
                            const [left, right] = [x(cols[i] + 1) - (first ? wide / 2 : col / 2), x(cols[i] + 1) + (last ? wide / 2 : col / 2)];
                            return (
                                <button
                                    key={s.name}
                                    type="button"
                                    data-drag={i}
                                    disabled={reel.running}
                                    aria-pressed={picked === i}
                                    aria-label={`${s.name}，${s.size} 千行，位于${inside ? '内核' : group.length > 1 ? `用户态，与${group.filter(m => m !== i).map(m => SERVICES[m].name).join('、')}同属一个进程` : '用户态，单独成为一个进程'}`}
                                    className={`${look} touch-none data-held:z-10`}
                                    style={{
                                        ...ink(dead || halted ? undefined : s.k),
                                        ...(held ? STILL : smooth),
                                        left,
                                        top: inside ? Y.down : Y.up,
                                        width: right - left,
                                        height: Y.box,
                                        color: dead ? 'var(--danger)' : halted ? 'var(--text-muted)' : 'var(--c-ink)',
                                        backgroundColor: dead || halted ? 'var(--bg)' : 'color-mix(in oklab, var(--c) 15%, var(--bg))',
                                        borderRadius: `${first ? 10 : 0}px ${last ? 10 : 0}px ${last ? 10 : 0}px ${first ? 10 : 0}px`,
                                        boxShadow: picked === i ? 'inset 0 0 0 2px var(--c-ink)' : undefined,
                                    }}
                                    onClick={() => tap(i)}
                                >
                                    <span>
                                        {s.lines[0]}
                                        <br />
                                        {s.lines[1]}
                                    </span>
                                </button>
                            );
                        })}
                        {processes.map(i => {
                            const group = mates(plan, i);
                            const from = Math.min(...group.map(m => cols[m]));
                            const dead = !!f?.dead.includes(i);
                            const fits = hand !== undefined && !group.includes(hand);
                            const place = { left: x(from + 1) - wide / 2, top: Y.up, width: (group.length - 1) * col + wide, height: Y.box };
                            return (
                                <span
                                    key={i}
                                    data-drop={i}
                                    className={`absolute rounded-[10px] border-[1.5px] ${drag.held === null ? 'pointer-events-none' : ''}`}
                                    style={{ ...place, ...smooth, borderStyle: dead ? 'dashed' : 'solid', borderColor: dead ? 'var(--danger)' : lit(String(i), fits) ?? 'var(--text-muted)' }}
                                />
                            );
                        })}
                        {line && f && (
                            <svg width={w} height={Y.h} className="pointer-events-none absolute inset-0" aria-hidden="true">
                                <path
                                    key={f.ask}
                                    d={line.d}
                                    fill="none"
                                    stroke={f.failed ? 'var(--danger)' : 'var(--text)'}
                                    strokeWidth={1.75}
                                    strokeLinejoin="round"
                                    strokeDasharray={`${line.upto[f.upto]} ${line.upto[line.upto.length - 1] + 9}`}
                                    style={{ transition: reducedMotion() || !reel.running ? 'none' : `stroke-dasharray ${pace(f, reel.at!)}ms linear` }}
                                />
                            </svg>
                        )}
                        {numbers.map(c => (
                            <span key={c.n} className="pointer-events-none absolute grid h-4 w-3 -translate-x-1/2 -translate-y-1/2 place-items-center bg-[var(--bg)] text-xs leading-4 font-semibold tabular-nums" style={{ left: c.x, top: Y.line }} aria-hidden="true">
                                {c.n}
                            </span>
                        ))}
                    </>
                )}
            </div>
            <Size plan={plan} limit={l.size} />
            <Stats
                cols={3}
                items={[
                    { name: '内核', value: size, unit: `/ ${l.size} 千行`, tone: reel.over && !f?.halted && size > l.size ? 'bad' : undefined },
                    { name: '切换', value: f?.crossed ?? NaN, unit: '次' },
                    { name: '平均每块', value: each, decimals: Number.isInteger(each) || Number.isNaN(each) ? 0 : Number.isInteger(each * 2) ? 1 : 2, unit: `/ ${l.cost} 次`, tone: each > l.cost ? 'bad' : undefined },
                ]}
            />
            {l.groups && (
                <>
                    <Blocks f={f} ask={ask} ahead={ahead} />
                    <Panel>
                        <Stepper name="客户每次请求" unit="块" value={ask} min={1} max={BLOCKS} locked={reel.running} onChange={v => (reel.clear(), setAsk(String(v)))} />
                        <Stepper name="文件服务每次预读" unit="块" k={SERVICES[0].k} value={ahead} min={1} max={BLOCKS} locked={reel.running} onChange={v => (reel.clear(), setAhead(String(v)))} />
                    </Panel>
                </>
            )}
            <Foot won={reel.over && won} says={reel.over ? says : undefined} tone={reel.over && !won ? 'bad' : undefined} hints={l.hints}>
                <RunRow reel={reel}>运行</RunRow>
            </Foot>
        </>
    );
}

/** All the code there is: what's in the kernel is filled, up to the mark it has to stay under. */
function Size({ plan, limit }: { plan: Plan; limit: number }) {
    const order = [...SERVICES.keys()].sort((a, b) => Number(plan[a] !== '0') - Number(plan[b] !== '0') || a - b);
    const from = (i: number) => order.slice(0, order.indexOf(i)).reduce((sum, n) => sum + SERVICES[n].size, CORE);
    const part = (n: number) => `${(n / ALL) * 100}%`;
    const look = 'absolute inset-y-0 grid place-items-center rounded-[5px] text-xs tabular-nums';
    return (
        <div className="relative h-6" role="img" aria-label={`内核 ${kernelSize(plan)} 千行，限度为 ${limit} 千行`}>
            <span className={look} style={{ left: 0, width: `calc(${part(CORE)} - 2px)`, backgroundColor: 'color-mix(in oklab, var(--text-muted) 28%, var(--bg))' }}>
                {CORE}
            </span>
            {SERVICES.map((s, i) => (
                <span
                    key={s.name}
                    className={look}
                    style={{
                        ...ink(s.k),
                        left: part(from(i)),
                        width: `calc(${part(s.size)} - 2px)`,
                        color: 'var(--c-ink)',
                        backgroundColor: plan[i] === '0' ? 'color-mix(in oklab, var(--c) 20%, var(--bg))' : 'var(--bg)',
                        boxShadow: plan[i] === '0' ? undefined : 'inset 0 0 0 1px var(--c)',
                        transition: reducedMotion() ? 'none' : `${EASE}, background-color 320ms`,
                    }}
                >
                    {s.size}
                </span>
            ))}
            <i className="absolute -inset-y-1 w-[2px] bg-[var(--text)]" style={{ left: `calc(${part(limit)} - 2px)` }} />
        </div>
    );
}

/** The eight blocks as the client asks for them and as the disk is asked for them, and what the file service holds between the two. */
function Blocks({ f, ask, ahead }: { f?: Frame; ask: number; ahead: number }) {
    const row = (name: string, k: number | undefined, group: number, done: number) => (
        <>
            <span className="text-xs" style={{ ...ink(k), color: k ? 'var(--c-ink)' : undefined }}>
                {name}
            </span>
            {Array.from({ length: BLOCKS }, (_, i) => {
                const [first, last] = [i % group === 0, i % group === group - 1 || i === BLOCKS - 1];
                return (
                    <span
                        key={i}
                        className="grid h-6 place-items-center text-xs tabular-nums transition-[margin,background-color] duration-200"
                        style={{ ...ink(k), marginLeft: first ? 3 : 0, marginRight: last ? 3 : -0.75, borderRadius: `${first ? 6 : 0}px ${last ? 6 : 0}px ${last ? 6 : 0}px ${first ? 6 : 0}px`, color: k ? 'var(--c-ink)' : undefined, backgroundColor: `color-mix(in oklab, var(--c, var(--text-muted)) ${i < done ? 20 : 7}%, var(--bg))` }}
                    >
                        {i + 1}
                    </span>
                );
            })}
        </>
    );
    return (
        <div className="grid items-center gap-y-1.5" style={{ gridTemplateColumns: `2.75rem repeat(${BLOCKS}, minmax(0, 1fr))` }} role="group" aria-label="八块数据">
            {row('客户', undefined, ask, f?.got ?? 0)}
            <span className="text-xs" style={{ ...ink(SERVICES[0].k), color: 'var(--c-ink)' }}>
                缓冲区
            </span>
            {Array.from({ length: ROOM }, (_, i) => {
                const b = f?.held[i];
                const bad = b !== undefined && b === f?.spilt;
                return (
                    <span key={i} className="mx-[3px] grid h-6 place-items-center rounded-[6px] text-xs tabular-nums" style={{ ...ink(SERVICES[0].k), color: bad ? 'var(--bg)' : 'var(--c-ink)', backgroundColor: bad ? 'var(--danger)' : b ? 'color-mix(in oklab, var(--c) 20%, var(--bg))' : undefined, boxShadow: bad ? undefined : 'inset 0 0 0 1px var(--c)' }}>
                        {b}
                    </span>
                );
            })}
            <span className="col-span-4" />
            {row('磁盘', SERVICES[1].k, ahead, f?.fetched ?? 0)}
        </div>
    );
}

export default function Microkernel() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
