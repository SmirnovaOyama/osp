import { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { Foot, RunRow, Stats, ink, play, reducedMotion, useDraft, useDrag, useLab, useLevel, useReel, useWidth } from '../../kit';
import { arrange, burden, CHIP, circle, FAMILY, GROUND, H, judge, LEVELS, MOST, move, NAMES, pack, same, stack, START, unpack, WEIGHT, type Shown, type Spot } from './regroup.sim';

/* What a division costs is drawn as it is: a thin line for each two that share
   a module, an arrow for each call, a thick one if it leaves its own. The lines
   go with the finger, so a function can be held over a module to see what comes
   of it. A division that passes its test from the ground up is built up in its
   layers, by the very same functions and arrows; one that doesn't stays as it
   is, with the calls in red that go round in a ring. */

const [INSIDE, LINK] = [5, 2];
/** As parts of the drawing, which may change its width. */
const FIRST = circle([0, 4, 2, 5, 9, 1, 3, 7, 8, 6], 1, 1).map(p => ({ x: 0.5 + (p.x - 0.5) / 300, y: 0.5 + (p.y - 0.5) / H }));

/** What stands somewhere else than it did goes there, its lines with it. */
function useGlide(to: Shown, w: number) {
    const now = useRef(to);
    const wide = useRef(w);
    // The drawing itself has changed its width: nobody goes anywhere.
    if (wide.current !== w) {
        wide.current = w;
        now.current = to;
    }
    const [, draw] = useState(0);
    useEffect(() => {
        const from = now.current;
        const start = performance.now();
        // A page nobody sees is given no frames.
        const at = reducedMotion() || document.hidden;
        const mix = (a: number, b: number, t: number) => a + (b - a) * t;
        let id = 0;
        const step = (time: number) => {
            const t = at ? 1 : Math.min(1, Math.max(0, time - start) / 520);
            const e = 1 - (1 - t) ** 3;
            now.current = {
                spots: to.spots.map((p, i) => ({ x: mix(from.spots[i].x, p.x, e), y: mix(from.spots[i].y, p.y, e) })),
                // A module that wasn't there opens where it's going to be; an emptied one closes where it was.
                boxes: to.boxes.map((c, i) => {
                    const f = from.boxes[i];
                    const [a, b] = [f.w ? f : { ...c, w: 0, h: 0 }, c.w ? c : { ...f, w: 0, h: 0 }];
                    return { x: mix(a.x, b.x, e), y: mix(a.y, b.y, e), w: mix(a.w, b.w, e), h: mix(a.h, b.h, e), r: mix(a.r, b.r, e) };
                }),
                tall: mix(from.tall, to.tall, e),
            };
            draw(n => n + 1);
            if (t < 1) id = requestAnimationFrame(step);
        };
        if (at) step(start);
        else id = requestAnimationFrame(step);
        return () => cancelAnimationFrame(id);
    }, [to]);
    return now;
}

/** From under one function to the rim of the other, and the arrowhead there. */
function arrow(p: Spot, q: Spot, tall: number) {
    const [dx, dy] = [q.x - p.x, q.y - p.y];
    const d = Math.hypot(dx, dy) || 1;
    // Its corners are round.
    const rim = Math.min(d / 2, ((((2 * dx) / d / CHIP) ** 4 + ((2 * dy) / d / tall) ** 4) || 1) ** -0.25);
    const end = { x: q.x - (dx / d) * (rim + 2), y: q.y - (dy / d) * (rim + 2) };
    const back = Math.atan2(-dy, -dx);
    const head = [0.5, -0.5].map(t => `${(end.x + Math.cos(back + t) * 8).toFixed(1)} ${(end.y + Math.sin(back + t) * 8).toFixed(1)}`);
    return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}L${end.x.toFixed(1)} ${end.y.toFixed(1)}M${head[0]}L${end.x.toFixed(1)} ${end.y.toFixed(1)}L${head[1]}`;
}

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    const [box, w] = useWidth();
    const { goals } = useLab();
    // Each level finds the division as the one before it left it. The first has
    // but one answer: whoever has found it isn't asked for it again.
    const [one] = useDraft('0', pack(START));
    const solved = goals.includes(0) ? pack(FAMILY) : one;
    const [two] = useDraft('1', solved);
    const [text, keep] = useDraft(String(level), [pack(START), solved, two][level]);
    const groups = useMemo(() => unpack(text), [text]);
    const [at, setAt] = useState<Spot[]>(FIRST);
    const [picked, setPicked] = useState<number | null>(null);
    const [pull, setPull] = useState<Spot>({ x: 0, y: 0 });
    const press = useRef<Spot>({ x: 0, y: 0 });
    const run = useMemo(() => judge(l, groups), [l, groups]);
    const count = run.order.length;
    // One frame for each module that passes, and a last one for what comes of it.
    const reel = useReel(count + 1, 700, n => n <= count && play('place'));
    const passed = run.order.slice(0, reel.at ?? 0);
    const ended = reel.at === count + 1;
    const built = ended && !run.ring.length;

    const rings = useMemo(
        () =>
            arrange(
                groups,
                at.map(p => ({ x: p.x * w, y: p.y * H })),
                w,
                H,
            ),
        [groups, at, w],
    );
    const tower = useMemo(() => (w && !run.ring.length ? stack(l, groups, run.layers, w, GROUND) : rings), [l, groups, run, rings, w]);
    const shown = useGlide(built ? tower : rings, w);

    /** `own` is where the one that moves is let go, if it's at a place of its own. */
    const settle = (next: readonly number[], i: number, own: Spot) => {
        setAt(rings.spots.map((p, n) => (n === i ? own : p)).map(p => ({ x: p.x / w, y: p.y / H })));
        setPicked(null);
        reel.clear();
        if (!same(next, groups)) keep(pack(next));
    };
    const join = (i: number, id: number) => {
        if (groups[i] === id) return setPicked(null);
        const [c, p] = [rings.boxes[id], rings.spots[i]];
        const d = Math.hypot(p.x - c.x, p.y - c.y) || 1;
        settle(move(groups, i, id), i, { x: c.x + ((p.x - c.x) / d) * 30, y: c.y + ((p.y - c.y) / d) * 30 });
    };
    const d = useDrag({
        can: () => !reel.running,
        drop: (name, place) => {
            const i = Number(name);
            const p = shown.current.spots[i];
            const letGo = { x: p.x + pull.x, y: p.y + pull.y };
            shown.current.spots[i] = letGo;
            settle(move(groups, i, place === 'out' ? null : Number(place)), i, letGo);
        },
        tap: name => {
            const i = Number(name);
            if (picked === null || picked === i || groups[picked] === groups[i]) setPicked(picked === i ? null : i);
            else join(picked, groups[i]);
        },
    });
    const held = d.held === null ? null : Number(d.held);
    const live = held === null || d.over === null ? groups : move(groups, held, d.over === 'out' ? null : Number(d.over));
    const now = burden(l, live);
    const won = reel.over && run.won;

    const { spots, boxes, tall } = shown.current;
    const place = (i: number) => (i === held ? { x: spots[i].x + pull.x, y: spots[i].y + pull.y } : spots[i]);
    const eye = held ?? picked;
    const lines = [
        ...NAMES.flatMap((_, a) => NAMES.flatMap((_, b) => (a < b && live[a] === live[b] && !l.calls.some(c => c.includes(a) && c.includes(b)) ? [{ a, b, call: false }] : []))),
        ...l.calls.map(([a, b]) => ({ a, b, call: true })),
    ];
    const alone = (e: MouseEvent<HTMLElement>) => {
        if (picked === null) return;
        const r = e.currentTarget.getBoundingClientRect();
        // Pressed from the keyboard it has no place of its own.
        settle(move(groups, picked, null), picked, e.detail ? { x: e.clientX - r.left, y: e.clientY - r.top } : { x: w / 2, y: H / 2 });
    };
    return (
        <>
            <div
                ref={box}
                className="relative min-w-0 select-none"
                style={{ height: H }}
                {...d.on}
                onPointerDown={(e: PointerEvent<HTMLElement>) => {
                    press.current = { x: e.clientX, y: e.clientY };
                    setPull({ x: 0, y: 0 });
                    d.on.onPointerDown(e);
                }}
                onPointerMove={(e: PointerEvent<HTMLElement>) => {
                    d.on.onPointerMove(e);
                    if (e.buttons) setPull({ x: e.clientX - press.current.x, y: e.clientY - press.current.y });
                }}
            >
                {w > 0 && (
                    <>
                        <button type="button" data-drop="out" className="absolute inset-0 rounded-[14px] transition-[box-shadow] duration-300" aria-label="单独组成一个模块" disabled={picked === null} style={{ boxShadow: picked !== null && groups.filter(id => id === groups[picked]).length > 1 ? 'inset 0 0 0 1px var(--border-strong)' : undefined }} onClick={alone} />
                        <span className="pointer-events-none absolute inset-x-0 bottom-0 grid place-items-center rounded-[8px] bg-[var(--surface-muted)] text-xs text-[var(--text-muted)] transition-opacity duration-300" style={{ height: H - GROUND - 6, opacity: built ? 1 : 0 }} aria-hidden={!built}>
                            裸机
                        </span>
                        {boxes.map((c, id) => {
                            const ok = passed.includes(id);
                            const bad = ended && run.ring.includes(id);
                            return (
                                c.w > 1 && (
                                    <button
                                        key={id}
                                        type="button"
                                        data-drop={id}
                                        disabled={picked === null}
                                        aria-label={`${ok ? '已经通过验收的模块' : '模块'}：${NAMES.filter((_, i) => groups[i] === id).join('、')}`}
                                        className="absolute transition-[background-color,box-shadow] duration-300"
                                        style={{
                                            left: c.x - c.w / 2,
                                            top: c.y - c.h / 2,
                                            width: c.w,
                                            height: c.h,
                                            borderRadius: c.r,
                                            backgroundColor: `color-mix(in oklab, var(--${ok ? 'status-positive' : bad ? 'danger' : 'text-muted'}) ${d.over === String(id) ? 22 : ok ? 16 : 9}%, transparent)`,
                                            boxShadow: picked !== null && groups[picked] !== id ? 'inset 0 0 0 1.5px var(--text-muted)' : ok ? 'inset 0 0 0 1.5px var(--status-positive)' : undefined,
                                        }}
                                        onClick={() => picked !== null && join(picked, id)}
                                    />
                                )
                            );
                        })}
                        <svg width={w} height={H} className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden="true">
                            {lines.map(({ a, b, call }) => {
                                const [p, q] = [place(a), place(b)];
                                const inside = live[a] === live[b];
                                const red = ended && run.loop.some(([x, y]) => x === a && y === b);
                                // Of a module that has been built in, only what it calls is left to be seen.
                                const opacity = built && inside ? 0 : eye !== null && eye !== a && eye !== b ? 0.2 : 1;
                                return <path key={`${call}${a}-${b}`} d={call ? arrow(p, q, tall) : `M${p.x} ${p.y}L${q.x} ${q.y}`} fill="none" stroke={red ? 'var(--danger)' : 'var(--c)'} strokeWidth={red ? 3 : !call ? 1 : inside ? 1.5 : 2.25} strokeLinecap="round" strokeLinejoin="round" style={{ ...ink(inside ? INSIDE : LINK), opacity, transition: 'opacity 200ms' }} />;
                            })}
                        </svg>
                        {NAMES.map((name, i) => (
                            <button
                                key={name}
                                type="button"
                                data-drag={i}
                                aria-pressed={picked === i}
                                disabled={reel.running}
                                className="absolute grid touch-none place-items-center rounded-[14px] border bg-[var(--bg)] p-0 text-xs leading-4 font-medium text-[var(--text)]"
                                style={{ left: spots[i].x - CHIP / 2, top: spots[i].y - tall / 2, width: CHIP, height: tall, zIndex: held === i ? 2 : 1, borderColor: eye === i ? 'var(--text)' : 'var(--border-strong)', boxShadow: picked === i ? 'inset 0 0 0 1px var(--text)' : undefined }}
                            >
                                <span>
                                    {name.slice(0, 2)}
                                    <br />
                                    {name.slice(2)}
                                </span>
                            </button>
                        ))}
                    </>
                )}
            </div>
            <div className="relative flex h-3 gap-0.5" role="img" aria-label={`总负担 ${now.total}，上限 ${l.limit}`}>
                {[
                    [INSIDE, now.inside],
                    [LINK, now.links * WEIGHT],
                ].map(([k, v]) => (
                    <i key={k} className="h-full rounded-[3px] transition-[width] duration-300" style={{ ...ink(k), width: `${(v / MOST) * 100}%`, backgroundColor: 'var(--c)' }} />
                ))}
                <span className="absolute -inset-y-1 w-[2px] bg-[var(--text)]" style={{ left: `calc(${(l.limit / MOST) * 100}% + 1px)` }} />
            </div>
            <Stats
                cols={4}
                items={[
                    { name: '内部', value: now.inside, unit: '对', k: INSIDE },
                    { name: `接口 × ${WEIGHT}`, value: now.links, unit: '条', k: LINK },
                    { name: '总负担', value: now.total },
                    { name: '上限', value: l.limit },
                ]}
            />
            <Foot won={won} says={reel.over ? run.says : reel.at === undefined ? l.opens : undefined} tried={reel.over} tone={reel.over && !won ? 'bad' : undefined} hints={l.hints}>
                <RunRow reel={reel}>验收</RunRow>
            </Foot>
        </>
    );
}

export default function Regroup() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
