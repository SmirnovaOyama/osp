import { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { Note, Row, Stats, ink, reducedMotion, useBest, useDrag, useGoal, useWidth } from '../../kit';
import { APART, CALLS, NAMES, START, TOGETHER, WEIGHT, arrange, burden, circle, isCall, move, type Groups, type Ring, type Spot } from './regroup.sim';

/* What a division costs is drawn as it is: a thin line for each two that share
   a module, a thick one for each call that leaves its own. The lines go with
   the finger, so a function can be held over a module to see what comes of it. */

const H = 300;
const MOST = 45;
const [INSIDE, LINK] = [2, 1];
const FIRST = circle([0, 4, 2, 5, 1, 3, 7, 8, 6], 1, 1).map(p => ({ x: 0.5 + (p.x - 0.5) / 300, y: 0.5 + (p.y - 0.5) / 300 }));

interface Shown {
    spots: Spot[];
    rings: Ring[];
}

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
        const mix = (a: number, b: number, t: number) => a + (b - a) * t;
        let id = 0;
        const step = (time: number) => {
            const t = reducedMotion() ? 1 : Math.min(1, Math.max(0, time - start) / 460);
            const e = 1 - (1 - t) ** 3;
            now.current = {
                spots: to.spots.map((p, i) => ({ x: mix(from.spots[i].x, p.x, e), y: mix(from.spots[i].y, p.y, e) })),
                // A module that wasn't there opens where it's going to be; an emptied one closes where it was.
                rings: to.rings.map((c, i) => {
                    const f = from.rings[i];
                    const [a, b] = [f.r ? f : c, c.r ? c : f];
                    return { x: mix(a.x, b.x, e), y: mix(a.y, b.y, e), r: mix(f.r, c.r, e) };
                }),
            };
            draw(n => n + 1);
            if (t < 1) id = requestAnimationFrame(step);
        };
        id = requestAnimationFrame(step);
        return () => cancelAnimationFrame(id);
    }, [to]);
    return now;
}

function outcome(before: Groups, after: Groups, i: number): string {
    const b = burden(after);
    if (b.total === 18) return '进程、内存、文件三类函数各成一个模块，内部共有 9 对牵连，模块之间只剩 3 条调用，总负担为 $9 + 3 \\times 3 = 18$。';
    if (b.modules === 1) return '九个函数合为一个模块，接口全部消失，但任意两个函数都可能互相牵连，共有 36 对。';
    if (b.modules === NAMES.length) return '每个函数自成一个模块，模块内部没有牵连，但 12 条调用都必须经过接口，每条计 3，共计 36。';
    const a = burden(before);
    const friends = (g: Groups) => CALLS.filter(c => c.includes(i) && g[c[0]] === g[c[1]]).length;
    const [had, has] = [friends(before), friends(after)];
    const links = has > had ? `「${NAMES[i]}」与有调用关系的函数归入同一模块，接口减少了 ${has - had} 条` : has < had ? `「${NAMES[i]}」离开了有调用关系的函数，接口增加了 ${had - has} 条` : `「${NAMES[i]}」改换了模块，接口的数目没有变化`;
    const d = b.inside - a.inside;
    return `${links}，${d ? `模块内部的牵连${d > 0 ? '增加' : '减少'}了 ${Math.abs(d)} 对` : '模块内部的牵连数目不变'}。`;
}

export default function Regroup() {
    const [box, w] = useWidth();
    const [groups, setGroups] = useState<Groups>(START);
    /** Where they stand, as parts of the drawing: it may change its width. */
    const [at, setAt] = useState<Spot[]>(FIRST);
    const [picked, setPicked] = useState<number | null>(null);
    const [pull, setPull] = useState<Spot>({ x: 0, y: 0 });
    const [says, setSays] = useState('');
    const [seen, setSeen] = useState({ one: false, nine: false });
    const [best, record] = useBest('low');
    const press = useRef<Spot>({ x: 0, y: 0 });

    const to = useMemo(
        () =>
            arrange(
                groups,
                at.map(p => ({ x: p.x * w, y: p.y * H })),
                w,
                H,
            ),
        [groups, at, w],
    );
    const shown = useGlide(to, w);

    /** `own` is where the one that moves is let go, if it's at a place of its own. */
    const settle = (next: Groups, i: number, own?: Spot, places = to.spots) => {
        const b = burden(next);
        setAt(places.map((p, n) => (n === i && own ? own : p)).map(p => ({ x: p.x / w, y: p.y / H })));
        setGroups(next);
        setPicked(null);
        setSays(outcome(groups, next, i));
        setSeen({ one: seen.one || b.modules === 1, nine: seen.nine || b.modules === NAMES.length });
        record(b.total);
    };
    const join = (i: number, id: number) => {
        if (groups[i] === id) return setPicked(null);
        const [c, p] = [to.rings[id], to.spots[i]];
        const d = Math.hypot(p.x - c.x, p.y - c.y) || 1;
        settle(move(groups, i, id), i, { x: c.x + ((p.x - c.x) / d) * 30, y: c.y + ((p.y - c.y) / d) * 30 });
    };
    const d = useDrag({
        drop: (name, place) => {
            const i = Number(name);
            const p = shown.current.spots[i];
            const letGo = { x: p.x + pull.x, y: p.y + pull.y };
            shown.current.spots[i] = letGo;
            const next = move(groups, i, place === 'out' ? null : Number(place));
            if (burden(next).modules === burden(groups).modules && next.every((id, n) => (id === next[i]) === (groups[n] === groups[i]))) {
                setAt(to.spots.map((q, n) => (n === i ? letGo : q)).map(q => ({ x: q.x / w, y: q.y / H })));
                return setPicked(null);
            }
            settle(next, i, letGo);
        },
        tap: name => {
            const i = Number(name);
            if (picked === null || picked === i || groups[picked] === groups[i]) setPicked(picked === i ? null : i);
            else join(picked, groups[i]);
        },
    });
    const held = d.held === null ? null : Number(d.held);
    const live = held === null || d.over === null ? groups : move(groups, held, d.over === 'out' ? null : Number(d.over));
    const now = burden(live);
    useGoal(0, seen.one && seen.nine);
    useGoal(1, held === null && burden(groups).total === 18);

    const { spots, rings } = shown.current;
    const place = (i: number) => (i === held ? { x: spots[i].x + pull.x, y: spots[i].y + pull.y } : spots[i]);
    const eye = held ?? picked;
    const lines = NAMES.flatMap((_, a) =>
        NAMES.flatMap((_, b) => {
            if (b <= a) return [];
            const [same, call] = [live[a] === live[b], isCall(a, b)];
            return same || call ? [{ a, b, same, call }] : [];
        }),
    );
    const alone = (e: MouseEvent<HTMLElement>) => {
        if (picked === null) return;
        const r = e.currentTarget.getBoundingClientRect();
        // Pressed from the keyboard it has no place of its own.
        settle(move(groups, picked, null), picked, e.detail ? { x: e.clientX - r.left, y: e.clientY - r.top } : { x: w / 2, y: H / 2 });
    };
    return (
        <div className="grid gap-3.5 @min-[34rem]:grid-cols-[minmax(0,1fr)_15.5rem] @min-[34rem]:items-center @min-[34rem]:gap-6">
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
                        <button type="button" data-drop="out" className="absolute inset-0 rounded-[var(--radius-md)]" aria-label="单独组成一个模块" disabled={picked === null} onClick={alone} />
                        {rings.map(
                            (c, id) =>
                                c.r > 1 && (
                                    <button
                                        key={id}
                                        type="button"
                                        data-drop={id}
                                        disabled={picked === null}
                                        aria-label={`移入包含${NAMES.filter((_, i) => groups[i] === id).join('、')}的模块`}
                                        className="absolute rounded-full transition-[background-color,box-shadow]"
                                        style={{
                                            left: c.x - c.r,
                                            top: c.y - c.r,
                                            width: c.r * 2,
                                            height: c.r * 2,
                                            backgroundColor: `color-mix(in oklch, var(--text-muted) ${d.over === String(id) ? 20 : 9}%, transparent)`,
                                            boxShadow: picked !== null && groups[picked] !== id ? 'inset 0 0 0 1.5px var(--text-muted)' : undefined,
                                        }}
                                        onClick={() => picked !== null && join(picked, id)}
                                    />
                                ),
                        )}
                        <svg width={w} height={H} className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden="true">
                            {lines.map(l => {
                                const [p, q] = [place(l.a), place(l.b)];
                                const off = eye !== null && eye !== l.a && eye !== l.b;
                                return <line key={`${l.a}-${l.b}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="var(--c)" strokeWidth={l.same ? (l.call ? 2 : 1) : 2.5} strokeLinecap="round" style={{ ...ink(l.same ? INSIDE : LINK), opacity: off ? 0.25 : 1, transition: 'opacity 200ms' }} />;
                            })}
                        </svg>
                        {NAMES.map((name, i) => (
                            <button
                                key={name}
                                type="button"
                                data-drag={i}
                                aria-pressed={picked === i}
                                className="absolute grid h-11 w-11 touch-none place-items-center p-0 rounded-[14px] border bg-[var(--bg)] text-xs leading-[1.0625rem] font-medium"
                                style={{ left: spots[i].x - 22, top: spots[i].y - 22, zIndex: held === i ? 2 : 1, borderColor: picked === i || held === i ? 'var(--text)' : 'var(--border-strong)', boxShadow: picked === i ? 'inset 0 0 0 1px var(--text)' : undefined }}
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
            <div className="grid gap-3.5">
                <div className="flex h-3 w-full gap-0.5" aria-hidden="true">
                    {[
                        [INSIDE, now.inside],
                        [LINK, now.links * WEIGHT],
                    ].map(([k, v]) => (
                        <i key={k} className="h-full rounded-[3px] transition-[width] duration-300" style={{ ...ink(k), width: `${(v / MOST) * 100}%`, backgroundColor: 'var(--c)' }} />
                    ))}
                </div>
                <Stats
                    cols={4}
                    items={[
                        { name: '内部', value: now.inside, unit: '对', k: INSIDE },
                        { name: `接口 × ${WEIGHT}`, value: now.links, unit: '条', k: LINK },
                        { name: '总负担', value: now.total },
                        { name: '最低', value: best ?? NaN },
                    ]}
                />
                <Note lines={4} tone={burden(groups).total === 18 ? 'good' : undefined}>
                    {says}
                </Note>
                <Row>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => settle(TOGETHER, 0)}>
                        全部合并
                    </button>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => settle(APART, 0)}>
                        全部拆分
                    </button>
                </Row>
            </div>
        </div>
    );
}
