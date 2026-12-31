import { useMemo, type ReactNode } from 'react';
import { Foot, RunRow, Wires, ink, play, useDraft, useLevel, useReel, type Part, type Pin, type Wire } from '../../kit';
import { back, DOCS, ended, front, KITS, LEVELS, mixed, most, PAGE, pins, ROOM, spell, START, stopped, unspell, type Back, type Front, type Run, type Sheet } from './one-printer.sim';

/* The reader wires processes, files and printers together, and somebody else
   says who goes on when. Text goes along the wires a line at a time and comes
   out on paper; whatever the worst order spoils can be read there. */

type Side = Pin['side'];
type Spec = Omit<Part, 'pins' | 'name' | 'id'> & { pins: Partial<Record<Side, string>> };

/** Which side of a part its sockets are on, in their order. */
const WRITERS: Record<string, Spec> = {
    a: { x: 23, y: 37, w: 132, h: 74, k: 1, pins: { bottom: 'text ask done' } },
    b: { x: 77, y: 37, w: 132, h: 74, k: 2, pins: { bottom: 'done ask text' } },
};
const PLACE: readonly Record<string, Spec>[] = [
    {
        ...WRITERS,
        lock: { x: 50, y: 143, w: 92, h: 62, pins: { top: 'take free' } },
        p1: { x: 50, y: 270, w: 108, h: 36, pins: { top: 'in' } },
    },
    {
        ...WRITERS,
        f1: { x: 13, y: 148, w: 76, h: 48, pins: { top: 'in', bottom: 'out' } },
        queue: { x: 50, y: 148, w: 84, h: 48, pins: { top: 'in', bottom: 'out' } },
        f2: { x: 87, y: 148, w: 76, h: 48, pins: { top: 'in', bottom: 'out' } },
        lock: { x: 15, y: 249, w: 86, h: 62, pins: { top: 'take free' } },
        w1: { x: 57, y: 249, w: 108, h: 62, pins: { top: 'take read', bottom: 'out' } },
        p1: { x: 57, y: 334, w: 108, h: 36, pins: { top: 'in' } },
    },
    {
        disk: { x: 23, y: 37, w: 140, h: 74, pins: { bottom: 'text drop' } },
        queue: { x: 77, y: 37, w: 140, h: 74, pins: { bottom: 'in out' } },
        w1: { x: 18, y: 160, w: 104, h: 84, pins: { top: 'read take', bottom: 'out got' } },
        w2: { x: 82, y: 160, w: 104, h: 84, pins: { top: 'read take', bottom: 'got out' } },
        p1: { x: 18, y: 290, w: 104, h: 96, pins: { top: 'in', right: 'done fail' } },
        p2: { x: 82, y: 290, w: 104, h: 96, pins: { top: 'in', left: 'done fail' } },
    },
];
const named = (row?: string) => !!row?.includes(' ');
const HEIGHT = [290, 354, 340];

function sockets(level: number, id: string, spec: Spec): Pin[] {
    const part = KITS[level][id];
    return Object.entries(spec.pins).flatMap(([side, names]) => {
        const all = names.split(' ');
        return all.map((pin): Pin => {
            const [way, name] = part.in?.[pin] ? (['in', part.in[pin]] as const) : (['out', part.out![pin]] as const);
            // One alone on its side needs no name: there's nothing to take it for.
            return { id: pin, side: side as Side, way, name: all.length > 1 ? name : undefined, most: most(level, `${id}.${pin}`), says: `${part.name}的「${name}」` };
        });
    });
}

const Doc = ({ d, children }: { d: number; children?: ReactNode }) => (
    <span className="font-semibold text-[var(--c-ink)]" style={ink(d + 1)}>
        {children ?? DOCS[d].name}
    </span>
);
/** What a printing process is at: it has the document's text, or is still to read it. */
const Work = ({ at }: { at?: { d: number; has?: unknown } | null }) => (at ? <Doc d={at.d}>{`${at.has ? '打印' : '读取'}${DOCS[at.d].name}`}</Doc> : '空闲');
const Names = ({ of }: { of: readonly number[] }) => (of.length ? <span className="inline-flex gap-1.5">{of.map((d, i) => <Doc key={`${d}-${i}`} d={d} />)}</span> : '空');

function subsFront(s: Front): Record<string, ReactNode> {
    const doing = (p: number) => {
        const w = s.who[p];
        if (stopped(s, p)) return '停在第 2 行';
        if (ended(w)) return '已经写完';
        if (s.lock !== undefined && (!w.asked || w.n === PAGE)) return '等待';
        return w.n ? `写到第 ${w.n} 行` : DOCS[p].title;
    };
    const file = (f: number) => (s.files[f].length ? `${s.files[f].length} 行` : '空');
    return {
        a: doing(0),
        b: doing(1),
        lock: s.lock === undefined ? '空闲' : `归进程${DOCS[s.lock].name}`,
        f1: file(0),
        f2: file(1),
        queue: <Names of={s.queue} />,
        w1: <Work at={s.at} />,
    };
}
function subsBack(s: Back): Record<string, ReactNode> {
    return {
        disk: (
            <span className="relative inline-flex gap-1">
                {Array.from({ length: ROOM }, (_, i) => (
                    <span key={i} className="grid h-5 w-5 place-items-center rounded-[5px] bg-[var(--bg)]">
                        {s.disk[i] !== undefined && <Doc d={s.disk[i]} />}
                    </span>
                ))}
                {!s.came && (
                    <span className="absolute left-full ml-1 leading-5 whitespace-nowrap">
                        <Doc d={2} />
                        等待
                    </span>
                )}
            </span>
        ),
        queue: <Names of={s.queue} />,
        w1: <Work at={s.at[0]} />,
        w2: <Work at={s.at[1]} />,
        p1: s.broken === 0 ? '损坏' : '正常',
        p2: s.broken === 1 ? '损坏' : '正常',
    };
}

function Board<S extends { sheets: readonly Sheet[] }>({ level, wires, keep, run, subs }: { level: number; wires: readonly Wire[]; keep: (text: string) => void; run: Run<S>; subs: (s: S) => Record<string, ReactNode> }) {
    const { frames, won, says } = run;
    const reel = useReel(
        frames.length - 1,
        // Each wire is slow the first time something goes along it.
        at => (frames[at].first ? 800 : frames[at].hop ? 250 : at ? 700 : 350),
        at => !frames[at].first && play(frames[at].hop ? 'tick' : 'switch'),
    );
    const at = reel.at ?? 0;
    const f = frames[at];
    // What's on its way hasn't arrived yet.
    const s = f.first ? frames[at - 1].s : f.s;
    const sub = subs(s);
    const done = reel.over && won;
    const lost = reel.over && !won;
    const { broken, lock } = s as Partial<Back & Front>;
    /** What it all came to grief on: a wire, or else the lock. */
    const end = lost && at >= frames.length - 2 ? frames[frames.length - 2] : undefined;
    const fault = end?.bad ? end.hop : undefined;
    const tone = (id: string): Part['tone'] => (broken !== undefined && id === `p${broken + 1}`) || (end && !fault && lock !== undefined && id === 'lock') ? 'bad' : undefined;
    const lit = (w: Wire): Wire['tone'] => (fault?.from === w.from && fault.to === w.to ? 'bad' : f.hop?.from === w.from && f.hop.to === w.to ? 'on' : undefined);
    const parts = Object.entries(PLACE[level]).map(([id, spec]): Part => ({
        ...spec,
        id,
        // The names of the sockets above and below need room of their own.
        name: named(spec.pins.top) ? <span className="block pt-4.5">{KITS[level][id].name}</span> : KITS[level][id].name,
        sub: named(spec.pins.bottom) ? <span className="block pb-4.5">{sub[id]}</span> : sub[id],
        tone: tone(id),
        pins: sockets(level, id, spec),
    }));
    return (
        <>
            <Wires
                h={HEIGHT[level]}
                label="打印的线路"
                parts={parts}
                wires={wires.map(w => ({ ...w, tone: lit(w) }))}
                onWires={
                    reel.running
                        ? undefined
                        : next => {
                              reel.clear();
                              keep(spell(next));
                          }
                }
                hop={f.first ? { ...f.hop!, id: reel.at } : undefined}
            />
            <Paper sheets={s.sheets} docs={level === 2 ? 3 : 2} />
            <Foot won={done} says={reel.over ? says : undefined} tone={lost ? 'bad' : undefined} hints={LEVELS[level].hints}>
                <RunRow reel={reel} disabled={!wires.length}>
                    执行
                </RunRow>
            </Foot>
        </>
    );
}

/** The sheets as they come out, on the places that wait for them. One torn off is put aside, last. */
function Paper({ sheets, docs }: { sheets: readonly Sheet[]; docs: number }) {
    const torn = sheets.filter(x => x.out === 'torn');
    const kept = sheets.filter(x => x.out !== 'torn');
    const places = Math.max(docs + Number(docs > 2), sheets.length);
    const all = Array.from({ length: places }, (_, i) => (i < places - torn.length ? kept[i] : torn[i - places + torn.length]));
    return (
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${all.length}, minmax(0, 1fr))` }} role="group" aria-label="印出的纸">
            {all.map((x, i) => {
                const bad = !!x?.out && (x.out === 'torn' || mixed(x) || x.lines.length < PAGE);
                if (!x && i >= docs) return <span key={i} />;
                return (
                    <div key={i} className="h-24 rounded-[8px] border py-1.5 text-center text-[0.8125rem] leading-[1.3125rem]" style={{ borderColor: bad ? 'var(--danger)' : x ? 'var(--border-strong)' : 'var(--border)' }}>
                        {x?.lines.map((l, n) => (
                            <span key={n} className="block whitespace-nowrap text-[var(--c-ink)]" style={ink(l.d + 1)}>
                                {DOCS[l.d].lines[l.n]}
                            </span>
                        ))}
                        {x?.out === 'torn' && <span className="block text-[var(--danger)]">作废</span>}
                    </div>
                );
            })}
        </div>
    );
}

function Play({ level }: { level: number }) {
    const [first] = useDraft('0', START[0]);
    const [kept, keep] = useDraft(String(level), level === 1 ? first : START[level]);
    const wires = useMemo(() => {
        const [ins, outs] = [pins(level, 'in'), pins(level, 'out')];
        return unspell(kept).filter(l => ins.includes(l.to) && outs.includes(l.from));
    }, [level, kept]);
    const run = useMemo(() => (level < 2 ? { front: front(level, wires) } : { back: back(wires) }), [level, wires]);
    const same = { level, wires, keep };
    return run.front ? <Board {...same} run={run.front} subs={subsFront} /> : <Board {...same} run={run.back!} subs={subsBack} />;
}

export default function OnePrinter() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
