import { useMemo, useState } from 'react';
import { Foot, RunRow, Segmented, Strip, Wires, leads, play, useDraft, useLevel, useReel, type Part, type Wire } from '../../kit';
import { answer, BASE, DEVICES, HANDLER, HANDLERS, LEVELS, LINES, shown, spell, TABLE, trials, unspell, type Machine } from './vectors.sim';

/* The reader wires the hardware, and the hardware is then left alone with its
   interrupts: one after every line of the program, until one goes wrong. That
   one is played, with everything that's put away or brought back going along
   the reader's own wires. */

/* ── the table ── */

const ROWS = [38, 118, 198];
const HUE = { keys: 1, net: 2, clock: 3 };

function Table() {
    const [kept, keep] = useDraft('table', '');
    const wires = useMemo<Wire[]>(() => [...unspell(kept, false).enter], [kept]);
    const beats = useMemo(() => {
        const all: { dev: number; what: 'ask' | 'jump' | 'end'; from: string; to: string; word: string }[] = [];
        let says: string | undefined;
        for (const [dev, d] of DEVICES.entries()) {
            const a = answer(wires, d.id);
            all.push({ dev, what: 'ask', from: d.id, to: `c${a.cell}`, word: String(d.number) });
            if (a.to) all.push({ dev, what: 'jump', from: `c${a.cell}.out`, to: `${a.to}.in`, word: String(HANDLERS.find(h => h.id === a.to)!.at) });
            all.push({ dev, what: 'end', from: '', to: a.to ?? '', word: '' });
            says = a.says;
            if (says) break;
        }
        return { all, says };
    }, [wires]);
    const reel = useReel(beats.all.length - 1, 860);
    const { at, over } = reel;
    const now = at === undefined ? undefined : beats.all[at];
    const won = over && !beats.says;
    const served = (id: string) => at !== undefined && beats.all.some((b, i) => i <= at && b.what === 'end' && b.to === id && (i < beats.all.length - 1 || !beats.says));

    const parts: Part[] = [
        ...DEVICES.map((d, i): Part => ({ id: d.id, name: d.name, sub: `${d.number} 号`, x: 12.5, y: ROWS[i], w: 72, k: HUE[d.id], tone: now?.dev === i ? 'on' : undefined, pins: [] })),
        ...[0, 1, 2].map((n): Part => {
            const to = leads(wires, `c${TABLE + n}.out`)[0]?.split('.')[0];
            return {
                id: `c${TABLE + n}`,
                name: `${TABLE + n}`,
                sub: to ? HANDLERS.find(h => h.id === to)!.at : '空',
                x: 46,
                y: ROWS[n],
                w: 64,
                tone: now && now.what !== 'end' && (now.to === `c${TABLE + n}` || now.from === `c${TABLE + n}.out`) ? 'on' : undefined,
                pins: [{ id: 'out', side: 'right', way: 'out', most: 1, says: `${TABLE + n} 号单元` }],
            };
        }),
        ...HANDLERS.map((h, i): Part => ({ id: `${h.id}`, name: h.name, sub: h.at, x: 85, y: ROWS[i], w: 88, k: HUE[h.id], tone: served(h.id) ? 'good' : over && beats.says && now?.to === h.id ? 'bad' : undefined, pins: [{ id: 'in', side: 'left', way: 'in', most: 3, says: `${h.name}程序的入口` }] })),
    ];
    // A handler has the name of its device: on the board the device is another part.
    const board = parts.map((p, i) => (i < 3 ? { ...p, id: `d-${p.id}` } : p));
    return (
        <>
            <Wires
                h={238}
                label="向量表的接线"
                parts={board}
                wires={wires.map(w => ({ ...w, tone: now?.what === 'jump' && now.from === w.from ? ('on' as const) : undefined }))}
                onWires={
                    reel.running
                        ? undefined
                        : next => {
                              keep(next.map(({ from, to }) => `${from}>${to}`).join(' '));
                              reel.clear();
                          }
                }
                hop={now && now.what !== 'end' ? { from: now.what === 'ask' ? `d-${now.from}` : now.from, to: now.to, word: now.word, k: HUE[DEVICES[now.dev].id], id: at } : undefined}
            />
            <Foot won={won} says={over ? (beats.says ?? LEVELS[0].learnt) : undefined} tone={over && beats.says ? 'bad' : undefined} hints={LEVELS[0].hints}>
                <RunRow reel={reel} disabled={!wires.length}>
                    发出中断
                </RunRow>
            </Foot>
        </>
    );
}

/* ── all of it ── */

type Way = 'enter' | 'leave';
const CELLS = ['c1', 'c2', 'c3'] as const;
const REGS = [
    { id: 'pc', name: 'PC', says: 'PC', k: 1 },
    { id: 'mode', name: '模式位', says: '模式位', k: 2 },
    { id: 'r', name: 'R', says: '寄存器 R', k: 3 },
] as const;
const FIRST: Machine = { pc: BASE, mode: 'user', r: 0, stack: [] };

function Whole({ nested }: { nested: boolean }) {
    // One machine for both levels: the second begins with what held in the first.
    const [kept, keep] = useDraft('plan', '');
    const plan = useMemo(() => unspell(kept, nested), [kept, nested]);
    const [tab, setTab] = useState<Way>('enter');
    const tried = useMemo(() => {
        const all = trials(plan, nested);
        return { all, shown: all.find(r => r.verdict !== 'ok') ?? all[2] };
    }, [plan, nested]);
    const { frames, verdict, says } = tried.shown;
    const reel = useReel(
        frames.length - 1,
        at => (frames[at].link !== undefined ? 760 : frames[at].knock ? 620 : 260),
        at => frames[at].link === undefined && play(frames[at].knock ? 'switch' : 'tick'),
    );
    const { at, over, running } = reel;
    const f = at === undefined ? undefined : frames[at];
    const way: Way = f?.way ?? tab;
    // What's on its way hasn't arrived yet.
    const m = f ? (f.link !== undefined ? frames[at! - 1].m : f.m) : FIRST;
    const won = over && verdict === 'ok';

    const entering = way === 'enter';
    const right: { id: string; name: string; value: string }[] = [
        { id: 'vec', name: '向量', value: '2000' },
        ...CELLS.map((c, i) => ({ id: c, name: `单元 ${i + 1}`, value: shown(m[c]) })),
        ...(nested ? [{ id: 'stack', name: '栈', value: m.stack.length ? `${m.stack.length} 项，顶端 ${shown(m.stack[m.stack.length - 1])}` : '空' }] : []),
    ];
    const gap = nested ? 50 : 60;
    const parts: Part[] = [
        ...REGS.map((r, i): Part => ({
            id: r.id,
            name: r.name,
            sub: shown(m[r.id]),
            x: 19,
            y: [51, 137, 201][i],
            w: 104,
            h: i ? 52 : 98,
            k: r.k,
            pins: [
                ...(entering ? [{ id: 'out', name: i ? undefined : '取出', side: 'right' as const, way: 'out' as const, says: `${r.says} 的当前内容` }] : []),
                ...(!entering || !i ? [{ id: 'in', name: i ? undefined : '装入', side: 'right' as const, way: 'in' as const, says: `向 ${r.says} 装入内容` }] : []),
            ],
        })),
        ...right.map(
            (c, i): Part => ({
                id: c.id,
                name: c.name,
                sub: c.value,
                x: 80,
                y: 22 + i * gap,
                w: 112,
                h: 42,
                pins: c.id === 'vec' ? (entering ? [{ id: 'out', side: 'left', way: 'out', says: '处理程序的入口地址' }] : []) : [{ id: entering ? 'in' : 'out', side: 'left', way: entering ? 'in' : 'out', most: c.id === 'stack' ? 9 : entering ? 1 : 9, says: `${entering ? '写入' : '读出'}${c.name}` }],
            }),
        ),
    ];
    const line = f && typeof m.pc === 'number' ? m.pc : undefined;
    const inside = (base: number, n: number) => (line !== undefined && line >= base && line < base + n ? line - base : undefined);
    return (
        <>
            <Segmented
                aria-label="线路起作用的时刻"
                options={[
                    { id: 'enter', label: '中断时' },
                    { id: 'leave', label: '返回时' },
                ]}
                value={way}
                onChange={w => {
                    if (running) return;
                    play('page');
                    setTab(w);
                    reel.clear();
                }}
            />
            <Wires
                key={way}
                h={246}
                label={entering ? '中断时的传送线路' : '返回时的传送线路'}
                parts={parts}
                wires={plan[way].map((l, i): Wire => ({ ...l, name: String(i + 1), tone: f?.link === i && f.way === way ? 'on' : undefined, k: REGS.find(r => l.from.startsWith(`${r.id}.`) || (l.to.startsWith(`${r.id}.`) && !l.from.startsWith('vec')))?.k }))}
                onWires={
                    running
                        ? undefined
                        : next => {
                              keep(spell({ ...plan, [way]: next.map(({ from, to }) => ({ from, to })) }));
                              setTab(way);
                              reel.clear();
                          }
                }
                hop={f?.link !== undefined && f.way === way ? { ...plan[way][f.link], word: f.word, id: at } : undefined}
            />
            <div className="grid gap-2">
                <Strip name={`程序甲，从 ${BASE} 开始`} lines={LINES} at={inside(BASE, LINES.length)} marks={over ? [undefined, ...tried.all.map(r => r.verdict === 'ok')] : undefined} more={over && f?.printed !== undefined ? `印出 ${shown(f.printed)}` : undefined} />
                <div className="grid grid-cols-2 gap-3">
                    <Strip name="处理程序 2000" lines={HANDLER} at={inside(2000, HANDLER.length)} />
                    {nested && <Strip name="处理程序 2400" lines={HANDLER} at={inside(2400, HANDLER.length)} />}
                </div>
            </div>
            <Foot won={won} says={over ? (won ? LEVELS[nested ? 2 : 1].learnt : says) : undefined} tone={over && !won ? 'bad' : undefined} hints={LEVELS[nested ? 2 : 1].hints}>
                <RunRow reel={reel} disabled={!plan.enter.length}>
                    执行
                </RunRow>
            </Foot>
        </>
    );
}

export default function Vectors() {
    const [level] = useLevel();
    return level === 0 ? <Table key={0} /> : <Whole key={level} nested={level === 2} />;
}
