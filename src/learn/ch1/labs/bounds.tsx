import { Fragment, useMemo } from 'react';
import { Foot, RunRow, Wires, ink, play, useDraft, useLevel, useReel, type Part, type Pin, type Wire } from '../../kit';
import { FRESH, LEVELS, OWNERS, ownerOf, PARTS, run, SIZE, spell, START, unspell, type Frame } from './bounds.sim';

/* The reader wires the piece of hardware that stands between a program and
   memory. Then everybody writes to every cell in turn, and each address goes
   down through the reader's own wires, until one is let through that
   shouldn't have been, or held up. */

const pin = (id: string, side: Pin['side'], way: Pin['way'], says: string, name?: string): Pin => ({ id, side, way, says, name });
const GATE = { ge: '≥', and: '与', or: '或' };
/** Where the gates are, across in % and down in px, in each level. */
const PLACE: Record<string, readonly [number, number]>[] = [
    { ge1: [50, 150] },
    { ge1: [30, 150], ge2: [73, 150], and1: [50, 214] },
    { and2: [47, 26], ge1: [31, 176], ge2: [74, 176], and1: [50, 240] },
    { and2: [47, 26], ge1: [31, 176], ge2: [74, 176], and1: [40, 240], or1: [70, 288] },
];
const HEIGHT = [226, 290, 316, 362];
const pace = (f: Frame, i: number, frames: readonly Frame[]) => (f.wrong ? 900 : f.at === undefined ? 900 : i < 4 || frames[i - 3]?.at === undefined ? 380 : 95);

function Play({ level }: { level: number }) {
    const [kept, keep] = useDraft('plan', START);
    const all = useMemo(() => unspell(kept), [kept]);
    const { frames, won, says } = useMemo(() => run(level, all), [level, all]);
    const reel = useReel(frames.length - 1, at => pace(frames[at], at, frames), at => play(frames[at].at === undefined ? 'switch' : 'tick'));
    const f = reel.at === undefined ? undefined : frames[reel.at];
    const there = (key: string) => {
        const [id, p] = key.split('.');
        return PARTS[id]?.pins[p] <= level;
    };
    const wires = all.filter(l => there(l.from) && there(l.to));
    const wide = level > 1;
    const [low, high] = f ? [f.low, f.high] : [OWNERS[1].from, OWNERS[2].from - 1];

    const parts: Part[] = [
        {
            id: 'cpu',
            name: 'CPU',
            sub: f ? f.who.name : '程序甲',
            k: (f?.who ?? OWNERS[1]).k,
            x: 14,
            y: 62,
            w: 82,
            pins: [
                ...(wide ? [pin('ask', 'right', 'out', 'CPU 请求改写界限', '改界'), pin('mode', 'right', 'out', 'CPU 处于内核态时为 1，处于用户态时为 0', '内核')] : []),
                pin('addr', 'right', 'out', 'CPU 送出的地址', f?.at === undefined ? '地址' : `地址 ${f.at}`),
            ],
        },
        {
            id: 'reg',
            name: '界限寄存器',
            x: 81,
            y: wide ? 58 : 33,
            w: 114,
            h: wide ? 88 : 62,
            pins: [...(wide ? [pin('let', 'left', 'in', '界限寄存器的改写端', '改写')] : []), pin('low', 'bottom', 'out', '下界', `下界 ${low}`), pin('high', 'bottom', 'out', '上界', `上界 ${high}`)],
        },
        ...Object.entries(PLACE[level]).map(([id, [x, y]]): Part => {
            const gate = PARTS[id].gate!;
            const across = id === 'and2';
            const lit = f && f.signals[`${id}.out`];
            return {
                id,
                name: GATE[gate],
                x,
                y,
                w: across ? 50 : 78,
                h: across ? 48 : 36,
                tone: lit ? 'on' : undefined,
                pins: [pin('a', across ? 'left' : 'top', 'in', `「${GATE[gate]}」的第一个输入`), pin('b', across ? 'left' : 'top', 'in', `「${GATE[gate]}」的第二个输入`), pin('out', across ? 'right' : 'bottom', 'out', `「${GATE[gate]}」的输出`)],
            };
        }),
        { id: 'mem', name: '放行', x: 50, y: HEIGHT[level] - 18, w: 96, h: 32, tone: f?.at === undefined ? undefined : f.wrong ? 'bad' : f.signals['mem.ok'] ? 'good' : undefined, pins: [pin('ok', 'top', 'in', '内存的放行端')] },
    ];
    const change = (next: Wire[]) => {
        reel.clear();
        const taken = new Set(next.map(l => l.to));
        // Wires of the later levels stay where they are, unless their place has been taken.
        keep(spell([...next, ...all.filter(l => !(there(l.from) && there(l.to)) && !taken.has(l.to))]));
    };
    const done = reel.over && won;
    return (
        <>
            <Wires
                h={HEIGHT[level]}
                label="内存保护的线路"
                parts={parts}
                wires={wires.map((l): Wire => {
                    const v = f?.signals[l.from];
                    const logic = l.from.endsWith('.out') || l.from.endsWith('.mode') || l.from.endsWith('.ask');
                    return { ...l, tone: v && logic ? 'on' : undefined, k: 0, name: v === undefined ? undefined : String(v) };
                })}
                onWires={reel.running ? undefined : change}
            />
            <Memory f={f} />
            <Foot won={done} says={reel.over ? says : undefined} tone={reel.over && !won ? 'bad' : undefined} hints={LEVELS[level].hints}>
                <RunRow reel={reel} disabled={!wires.length}>
                    执行
                </RunRow>
            </Foot>
        </>
    );
}

/** The strip of memory. What whoever is running has got through to is underlined in their colour. */
function Memory({ f }: { f?: Frame }) {
    return (
        <div className="grid text-[0.8125rem] leading-5" style={{ gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))` }} role="group" aria-label="内存">
            {OWNERS.map(o => {
                const over = { gridColumn: `${o.from + 1} / span ${o.text.length}`, ...ink(o.k) };
                return (
                    <Fragment key={o.id}>
                        <span className="row-start-1 text-center text-xs font-semibold whitespace-nowrap" style={{ ...over, color: o.k ? 'var(--c-ink)' : 'var(--text-muted)' }}>
                            {o.name}
                        </span>
                        <span className="row-start-2 rounded-[7px]" style={{ ...over, marginInline: 1, backgroundColor: 'color-mix(in oklab, var(--c, var(--text-muted)) 11%, var(--bg))' }} />
                    </Fragment>
                );
            })}
            {FRESH.map((c, i) => {
                const o = ownerOf(i);
                const [hurt, now] = [f?.hurt === i, f?.at === i];
                return (
                    <span key={i} className="row-start-2 mx-px grid h-7 place-items-center rounded-[5px] transition-colors duration-150" style={{ gridColumn: i + 1, ...ink(o.k), color: hurt ? 'var(--bg)' : now ? 'var(--text)' : o.k ? 'var(--c-ink)' : undefined, backgroundColor: hurt ? 'var(--danger)' : now ? 'color-mix(in oklab, var(--c, var(--text-muted)) 34%, var(--bg))' : 'transparent' }}>
                        {hurt ? '?' : c}
                    </span>
                );
            })}
            {FRESH.map((_, i) => (
                <i key={i} className="row-start-3 mt-1.5 -mx-[0.25px] h-1 transition-colors duration-150" style={{ gridColumn: i + 1, ...ink(f?.who.k), backgroundColor: !f?.tried[i] ? 'transparent' : f.wrong && f.at === i ? 'var(--danger)' : 'var(--c)' }} />
            ))}
        </div>
    );
}

export default function Bounds() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
