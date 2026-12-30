import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Rich } from '../../components/Rich';
import { reducedMotion } from '../../lib/spring';
import { useDrag } from '../kit/drag';
import { ink } from '../kit/figures';
import { useFlip } from '../kit/flip';
import { mixed, seedOf } from '../kit/rand';
import type { Cloze, Match, Order, Sort } from '../types';
import { Ask, SHOWN, Verdict, type PlayProps } from './play';

/* Things to be put where they belong. A right move settles at once and a
   wrong one goes back, so each ends with everything in its place; what's
   kept is whether it took any wrong ones. */

/** A wrong move: the thing says no, once, where it is. */
export function refuse(el: Element | null | undefined) {
    if (!el || reducedMotion()) return;
    el.animate([{ translate: '0' }, { translate: '-5px' }, { translate: '4px' }, { translate: '0' }], { duration: 260, easing: 'ease-out' });
}
/** How it went, from how many were wrong; less than none is one only looked at. */
const went = (n: number, all: string, some: string) => (n < 0 ? '答案' : n ? `${some} ${n} 次` : all);

/* ── sorting into bins ── */

export function SortBox({ q, id, mark, onDone, onAgain }: { q: Sort } & PlayProps) {
    const order = useMemo(() => mixed(q.items.length, seedOf(id)), [q, id]);
    const [placed, setPlaced] = useState<ReadonlySet<number>>(new Set());
    const [chosen, setChosen] = useState<number | null>(null);
    const [says, setSays] = useState('');
    const [misses, setMisses] = useState(0);
    const [fresh, setFresh] = useState(false);
    const solved = !!mark?.v;
    const box = useFlip();
    const inPlace = (i: number) => solved || placed.has(i);
    const now = chosen !== null && !inPlace(chosen) ? chosen : (order.find(i => !inPlace(i)) ?? null);

    const put = (i: number, bin: number) => {
        if (inPlace(i)) return;
        const [thing, home, why] = q.items[i];
        if (home !== bin) {
            setMisses(n => n + 1);
            setSays(`「${thing}」不属于「${q.bins[bin]}」。`);
            refuse(box.current?.querySelector(`[data-drag="${i}"]`));
            return;
        }
        const next = new Set(placed).add(i);
        setPlaced(next);
        setChosen(null);
        setSays(why ?? '');
        if (next.size === q.items.length) {
            setFresh(true);
            onDone({ ok: misses === 0, v: [misses] });
        }
    };
    const drag = useDrag({ drop: (i, bin) => put(Number(i), Number(bin)), tap: i => setChosen(Number(i)), can: i => !inPlace(Number(i)) });
    const chip = (i: number, there: boolean) => {
        const seen = inPlace(i) === there;
        const [thing, bin, why] = q.items[i];
        return (
            <button
                key={i}
                type="button"
                className="thing"
                data-k={there ? '' : undefined}
                data-on={(!there && i === now) || undefined}
                data-flip={seen ? `${id}${i}` : undefined}
                data-drag={!there && seen ? i : undefined}
                style={{ visibility: seen ? undefined : 'hidden', ...(there ? ink(bin + 1) : null) }}
                tabIndex={seen ? undefined : -1}
                aria-hidden={seen ? undefined : true}
                onClick={there ? () => setSays(why ? `${thing}：${why}` : '') : undefined}
            >
                <Rich text={thing} />
            </button>
        );
    };
    return (
        <div className="play" ref={box} {...drag.on}>
            <Ask>{q.ask}</Ask>
            <div className="disclosure" data-open={!solved}>
                <div className="play-tray" aria-hidden={solved || undefined}>
                    <div className="sort-tray">{order.map(i => chip(i, false))}</div>
                </div>
            </div>
            <div className="sort-bins" style={{ '--bins': q.bins.length } as CSSProperties}>
                {q.bins.map((name, b) => (
                    <div key={name} className="sort-bin" data-drop={b} data-over={drag.over === String(b) || undefined} style={ink(b + 1)}>
                        <button type="button" className="sort-name" disabled={solved || now === null} onClick={() => now !== null && put(now, b)}>
                            {name}
                        </button>
                        <div className="sort-in">{q.items.map(([, home], i) => home === b && chip(i, true))}</div>
                    </div>
                ))}
            </div>
            <p className="play-says" aria-live="polite">
                <Rich text={says} />
            </p>
            {solved && (
                <Verdict
                    ok={mark!.v![0] === 0}
                    says={went(mark!.v![0], '归类全部正确', '归类错误')}
                    fresh={fresh}
                    onAgain={
                        onAgain &&
                        (() => {
                            setPlaced(new Set());
                            setMisses(0);
                            setSays('');
                            onAgain();
                        })
                    }
                />
            )}
        </div>
    );
}

/* ── putting steps in order ── */

export function OrderBox({ q, id, mark, onDone, onAgain }: { q: Order } & PlayProps) {
    const order = useMemo(() => mixed(q.steps.length, seedOf(id)), [q, id]);
    const [at, setAt] = useState(0);
    const [misses, setMisses] = useState(0);
    const [fresh, setFresh] = useState(false);
    const [wrong, setWrong] = useState(false);
    const solved = !!mark?.v;
    const count = solved ? q.steps.length : at;
    const box = useFlip();
    const rows = [...q.steps.keys()].filter(i => i < count).concat(order.filter(i => i >= count));
    const press = (i: number, el: Element) => {
        if (solved || i < at) return;
        if (i !== at) {
            setMisses(n => n + 1);
            setWrong(true);
            refuse(el);
            return;
        }
        setWrong(false);
        setAt(at + 1);
        if (at + 1 === q.steps.length) {
            setFresh(true);
            onDone({ ok: misses === 0, v: [misses] });
        }
    };
    return (
        <div className="play" ref={box}>
            <Ask>{q.ask}</Ask>
            <div className="order">
                {rows.map(i => (
                    <button key={i} type="button" className="order-row" data-flip={`${id}${i}`} data-done={i < count || undefined} aria-disabled={i < count || undefined} onClick={e => press(i, e.currentTarget)}>
                        <span className="order-no">{i < count ? i + 1 : ''}</span>
                        <span>
                            <Rich text={q.steps[i]} />
                        </span>
                    </button>
                ))}
            </div>
            {!solved && (
                <p className="play-says" aria-live="polite">
                    {wrong ? '前面的步骤尚未完成。' : ''}
                </p>
            )}
            {solved && (
                <Verdict
                    ok={mark!.v![0] === 0}
                    says={went(mark!.v![0], '次序全部正确', '次序错误')}
                    why={q.why}
                    fresh={fresh}
                    onAgain={
                        onAgain &&
                        (() => {
                            setAt(0);
                            setMisses(0);
                            setWrong(false);
                            onAgain();
                        })
                    }
                />
            )}
        </div>
    );
}

/* ── joining what belongs together ── */

export function MatchBox({ q, id, mark, onDone, onAgain }: { q: Match } & PlayProps) {
    const right = useMemo(() => mixed(q.pairs.length, seedOf(id)), [q, id]);
    const [joined, setJoined] = useState<readonly number[]>([]);
    const [held, setHeld] = useState<{ side: 'l' | 'r'; i: number } | null>(null);
    const [misses, setMisses] = useState(0);
    const [fresh, setFresh] = useState(false);
    const solved = !!mark?.v;
    const done = (i: number) => solved || joined.includes(i);
    const box = useRef<HTMLDivElement>(null);
    const [lines, setLines] = useState<{ w: number; h: number; y: Map<string, number> } | null>(null);
    useLayoutEffect(() => {
        const el = box.current;
        if (!el) return;
        const measure = () => {
            const y = new Map([...el.querySelectorAll<HTMLElement>('[data-end]')].map(x => [x.dataset.end!, x.offsetTop + x.offsetHeight / 2]));
            const gap = el.querySelector<HTMLElement>('.match-gap')!;
            setLines({ w: gap.offsetWidth, h: el.offsetHeight, y });
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [q, right]);

    const press = (side: 'l' | 'r', i: number, el: Element) => {
        if (done(i)) return;
        if (!held || held.side === side) return setHeld(held?.side === side && held.i === i ? null : { side, i });
        if (held.i !== i) {
            setMisses(n => n + 1);
            refuse(el);
            return;
        }
        setHeld(null);
        const next = [...joined, i];
        setJoined(next);
        if (next.length === q.pairs.length) {
            setFresh(true);
            onDone({ ok: misses === 0, v: [misses] });
        }
    };
    const end = (side: 'l' | 'r', i: number) => (
        <button
            key={i}
            type="button"
            className="match-end"
            data-end={`${side}${i}`}
            data-k={done(i) ? '' : undefined}
            data-on={(held?.side === side && held.i === i) || undefined}
            aria-pressed={held?.side === side && held.i === i}
            aria-disabled={done(i) || undefined}
            style={done(i) ? ink(i + 1) : undefined}
            onClick={e => press(side, i, e.currentTarget)}
        >
            <Rich text={q.pairs[i][side === 'l' ? 0 : 1]} />
        </button>
    );
    return (
        <div className="play">
            <Ask>{q.ask}</Ask>
            <div ref={box} className="match">
                <div className="match-side">{q.pairs.map((_, i) => end('l', i))}</div>
                <div className="match-gap">
                    {lines && (
                        <svg width={lines.w} height={lines.h} aria-hidden="true">
                            {q.pairs.map((_, i) => {
                                if (!done(i)) return null;
                                const [a, b] = [lines.y.get(`l${i}`) ?? 0, lines.y.get(`r${i}`) ?? 0];
                                return <path key={i} pathLength={1} className={joined.includes(i) ? 'ink-draw' : undefined} style={ink(i + 1)} d={`M2 ${a}C${lines.w * 0.5} ${a} ${lines.w * 0.5} ${b} ${lines.w - 2} ${b}`} />;
                            })}
                        </svg>
                    )}
                </div>
                <div className="match-side">{right.map(i => end('r', i))}</div>
            </div>
            {solved && (
                <Verdict
                    ok={mark!.v![0] === 0}
                    says={went(mark!.v![0], '连线全部正确', '连线错误')}
                    why={q.why}
                    fresh={fresh}
                    onAgain={
                        onAgain &&
                        (() => {
                            setJoined([]);
                            setHeld(null);
                            setMisses(0);
                            onAgain();
                        })
                    }
                />
            )}
        </div>
    );
}

/* ── filling the gaps in code ── */

/** The code cut at its gaps: a string, or what fits a gap (the first is written there). */
export const gapsOf = (code: string): (string | string[])[] => code.split(/(\{\{.*?\}\})/).map(p => (p.startsWith('{{') ? p.slice(2, -2).split('|').map(x => x.trim()) : p));

export function ClozeBox({ q, id, mark, onDone, onAgain }: { q: Cloze } & PlayProps) {
    const cut = useMemo(() => gapsOf(q.code), [q]);
    const gaps = useMemo(() => cut.filter((p): p is string[] => Array.isArray(p)), [cut]);
    const pieces = useMemo(() => {
        const all = [...gaps.map(g => g[0]), ...(q.also ?? [])];
        return mixed(all.length, seedOf(id)).map(i => all[i]);
    }, [gaps, q, id]);
    const [filled, setFilled] = useState<(number | null)[]>(() => gaps.map(() => null));
    const [at, setAt] = useState(0);
    const [checked, setChecked] = useState<(number | null)[] | null>(null);
    const [misses, setMisses] = useState(0);
    const [fresh, setFresh] = useState(false);
    const solved = !!mark?.v;
    const good = (g: number, p: number | null) => p !== null && gaps[g].includes(pieces[p]);
    const locked = (g: number) => checked !== null && checked[g] === filled[g] && good(g, filled[g]);
    const full = filled.every(p => p !== null);

    const lay = (p: number) => {
        if (solved || filled.includes(p)) return;
        const g = filled[at] === null || !locked(at) ? at : filled.indexOf(null);
        if (g < 0) return;
        const next = filled.map((x, i) => (i === g ? p : x));
        setFilled(next);
        const after = next.indexOf(null, g + 1);
        setAt(after >= 0 ? after : next.indexOf(null) >= 0 ? next.indexOf(null) : g);
    };
    const check = () => {
        setChecked(filled);
        const bad = filled.filter((p, g) => !good(g, p)).length;
        if (bad) {
            setMisses(n => n + 1);
            setAt(filled.findIndex((p, g) => !good(g, p)));
            return;
        }
        setFresh(true);
        onDone({ ok: misses === 0, v: [misses] });
    };
    let g = -1;
    return (
        <div className="play">
            <Ask>{q.ask}</Ask>
            <pre className="q-code cloze">
                <code>
                    {cut.map((p, i) => {
                        if (!Array.isArray(p)) return p;
                        g += 1;
                        const k = g;
                        const piece = filled[k];
                        const state = solved ? 'right' : checked && checked[k] === piece && piece !== null ? (good(k, piece) ? 'right' : 'wrong') : undefined;
                        return (
                            <button
                                key={i}
                                type="button"
                                className="gap"
                                data-state={state}
                                data-on={(!solved && k === at && !full) || undefined}
                                disabled={solved || state === 'right'}
                                aria-label={`第 ${k + 1} 空${piece !== null ? `，${pieces[piece]}` : ''}`}
                                onClick={() => {
                                    setAt(k);
                                    if (piece !== null) setFilled(old => old.map((x, n) => (n === k ? null : x)));
                                }}
                            >
                                {solved ? p[0] : piece === null ? ' ' : pieces[piece]}
                            </button>
                        );
                    })}
                </code>
            </pre>
            {!solved && (
                <>
                    <div className="sort-tray mt-3">
                        {pieces.map((p, i) => (
                            <button key={i} type="button" className="thing thing-code" disabled={filled.includes(i)} onClick={() => lay(i)}>
                                {p}
                            </button>
                        ))}
                    </div>
                    <div className="play-go flex gap-2">
                        <button type="button" className={full ? 'btn-primary' : 'btn-secondary'} disabled={!full} onClick={check}>
                            核对答案
                        </button>
                        {misses > 0 && (
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => {
                                    setFresh(true);
                                    onDone(SHOWN);
                                }}
                            >
                                查看答案
                            </button>
                        )}
                    </div>
                </>
            )}
            {solved && (
                <Verdict
                    ok={mark!.v![0] === 0}
                    says={went(mark!.v![0], '填写全部正确', '填写错误')}
                    why={q.why}
                    fresh={fresh}
                    onAgain={
                        onAgain &&
                        (() => {
                            setFilled(gaps.map(() => null));
                            setChecked(null);
                            setMisses(0);
                            setAt(0);
                            onAgain();
                        })
                    }
                />
            )}
        </div>
    );
}
