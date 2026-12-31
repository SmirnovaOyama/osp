import { useMemo } from 'react';
import { Foot, RunRow, Slider, Wires, play, useDraft, useLevel, useReel, useUnit, useWidth, type Part, type Pin, type Wire } from '../../kit';
import { ENDS, allHeld, everybody, follow, judge, LEVELS, LONGEST, recut, ROOM, spell, TEXT, unspell, wireOf, type Case, type End, type Frame, type Link, type State, type Who } from './pipe.sim';

/* First the reader joins three processes with two pipes. Afterwards everything
   is joined to everything, as a fork leaves it, and the reader takes wires out
   until the processes end as they should. */

/* ── joined by the reader ── */

const pin = (id: string, name: string, side: Pin['side'], way: Pin['way'], says: string): Pin => ({ id, name, side, way, says, most: 1 });

function Join() {
    const [kept, keep] = useDraft('join', '[]');
    const wires = useMemo(() => JSON.parse(kept) as Link[], [kept]);
    const { hops, won, says } = useMemo(() => follow(wires), [wires]);
    const reel = useReel(hops.length * 2 - 1, 640);
    const { at, over } = reel;
    // Every hop is two frames: on its way, and there.
    const step = at === undefined ? undefined : hops[Math.min(hops.length - 1, Math.floor((at + 1) / 2))];
    const going = at !== undefined && at % 2 === 1 && step?.link && at < hops.length * 2 - 1 ? step.link : undefined;
    const place = going ? undefined : (step?.at ?? 'a');
    const sub = (id: string, empty: string) => (place === id ? TEXT : empty);
    const tone = (id: string): Part['tone'] => (over && place === id ? (won ? 'good' : 'bad') : undefined);
    const parts: Part[] = [
        { id: 'a', name: 'A', sub: sub('a', '产生字母'), k: 1, x: 18, y: 38, w: 96, tone: tone('a'), pins: [pin('out', '输出', 'right', 'out', 'A 的输出')] },
        ...(['b', 'c'] as const).map((id, i): Part => ({ id, name: id.toUpperCase(), sub: sub(id, '转送字母'), k: i + 2, x: 18, y: 142 + i * 118, w: 96, tone: tone(id), pins: [pin('in', '输入', 'right', 'in', `${id.toUpperCase()} 的输入`), pin('out', '输出', 'right', 'out', `${id.toUpperCase()} 的输出`)] })),
        ...(['p1', 'p2'] as const).map((id, i): Part => ({ id, name: `管道${'一二'[i]}`, sub: sub(id, '空'), x: 82, y: 51 + i * 118, w: 96, tone: tone(id), pins: [pin('w', '写端', 'left', 'in', `管道${'一二'[i]}的写端`), pin('r', '读端', 'left', 'out', `管道${'一二'[i]}的读端`)] })),
        { id: 'screen', name: '屏幕', sub: sub('screen', '空'), x: 82, y: 273, w: 96, tone: tone('screen'), pins: [pin('in', '输入', 'left', 'in', '屏幕的输入')] },
    ];
    return (
        <>
            <Wires
                h={314}
                label="进程与管道的接线"
                parts={parts}
                wires={wires.map(w => ({ ...w, k: HUE[(w.from.startsWith('p') ? w.to : w.from)[0] as Who], tone: going?.from === w.from ? ('on' as const) : undefined }))}
                onWires={
                    reel.running
                        ? undefined
                        : next => {
                              keep(JSON.stringify(next.map(({ from, to }) => ({ from, to }))));
                              reel.clear();
                          }
                }
                hop={going ? { ...going, word: TEXT, id: at } : undefined}
            />
            <Foot won={over && won} says={over ? (won ? LEVELS[0].learnt : says) : undefined} tone={over && !won ? 'bad' : undefined} hints={LEVELS[0].hints}>
                <RunRow reel={reel} disabled={!wires.length}>
                    执行
                </RunRow>
            </Foot>
        </>
    );
}

/* ── inherited from the shell ── */

const NAMES: Record<Who, string> = { s: 'shell', a: 'A', b: 'B', c: 'C' };
const HUE: Record<Who, number> = { s: 4, a: 1, b: 2, c: 3 };
const SAYS: Record<State, string> = { run: '', data: '等待数据', space: '等待空间', child: '等待终止', end: '已经终止', signal: '信号终止', error: '异常终止' };
/** What each is there for, as long as it isn't kept from it. */
const part = (w: Who, c: Case) => (w === 's' ? '创建进程' : w === 'b' ? '逐字转送' : w === 'c' ? (c.takes ? `只读 ${c.takes} 字` : '读到末尾') : c.back ? '先写后读' : c.endless ? '不断写入' : `写入 ${c.text.length} 字`);
const pace = (f: Frame) => (f.hop ? 640 : f.shut ? 820 : f.quick ? 170 : 420);

/** What's in a pipe, the oldest letter next to the end it's read from. */
const Bytes = ({ text }: { text: string }) => (
    <span className="flex gap-0.5" aria-label={text ? `存有 ${text}` : '空'}>
        {Array.from({ length: ROOM }, (_, i) => {
            const ch = text[ROOM - 1 - i];
            return (
                <span key={i} className="grid h-[1.375rem] w-[1.375rem] place-items-center rounded-[5px] font-normal" style={{ backgroundColor: ch ? 'var(--text)' : 'color-mix(in oklab, var(--text) 14%, var(--bg))', color: 'var(--bg)' }}>
                    {ch}
                </span>
            );
        })}
    </span>
);

function Cut({ level }: { level: number }) {
    const back = level === 3;
    // What solved the second level is where the third begins.
    const [before] = useDraft('cut1', '');
    const start = useMemo(() => (level === 2 && judge(1, unspell(before), ROOM).won ? before : ''), [level, before]);
    const [kept, keep] = useDraft(`cut${level}`, start);
    const [sent, send] = useDraft('size', String(ROOM));
    const size = Number(sent);
    const cut = useMemo(() => unspell(kept, back), [kept, back]);
    const { frames, won, says, case: now } = useMemo(() => judge(level, cut, size), [level, cut, size]);
    const reel = useReel(frames.length - 1, at => pace(frames[at]), at => !frames[at].hop && play(frames[at].shut ? 'unplug' : 'tick'));
    const { over, running } = reel;
    const f = reel.at === undefined ? undefined : frames[reel.at];
    const whole = useMemo(() => allHeld(back).filter(h => !cut.includes(h)), [back, cut]);
    const held = f?.held ?? whole;
    const [box, wide] = useWidth();
    const u = useUnit();

    const parts: Part[] = [
        ...['一', '二'].map((n, i): Part => {
            const name = <span className="mb-1 block text-center">管道{n}</span>;
            const side = i ? 'top' : 'bottom';
            const bytes = <Bytes text={f?.pipes[i] ?? ''} />;
            return {
                id: `p${i + 1}`,
                name: (
                    <span className={`grid ${i ? 'pt-3' : 'pb-3'}`}>
                        {!i && name}
                        {bytes}
                        {!!i && <span className="mt-1 block text-center">管道{n}</span>}
                    </span>
                ),
                x: 50,
                y: i ? 346 : 40,
                w: Math.max(240, (wide / u) * 0.8),
                h: 80,
                tone: f?.blame?.includes(`p${i + 1}`) ? 'bad' : undefined,
                pins: [
                    { id: 'w', name: '写端', side, way: 'in', most: 9, says: `管道${n}的写端` },
                    { id: 'r', name: '读端', side, way: 'out', says: `管道${n}的读端` },
                ],
            };
        }),
        ...everybody(back).map((w, i, all): Part => {
            const state = f?.states[w] ?? 'run';
            return {
                id: w,
                name: w === 'b' && f?.hand ? `B 持有 ${f.hand}` : NAMES[w],
                sub: SAYS[state] || part(w, now),
                k: HUE[w],
                x: ((i + 0.5) / all.length) * 100,
                y: 193,
                w: 68,
                h: 48,
                tone: f?.blame?.includes(w) || state === 'error' ? 'bad' : undefined,
                pins: ENDS.map((e: End): Pin => ({ id: e, side: e[1] === '1' ? 'top' : 'bottom', way: e[0] === 'w' ? 'out' : 'in', says: `${NAMES[w]} 所持管道${e[1] === '1' ? '一' : '二'}的${e[0] === 'w' ? '写端' : '读端'}` })),
            };
        }),
    ];
    const change = (text: string) => {
        reel.clear();
        keep(text);
    };
    const most = LEVELS[level].cuts;
    return (
        <>
            <div ref={box}>
                <Wires
                    h={386}
                    label="各进程持有的管道端口"
                    parts={parts}
                    wires={held.map((h): Wire => ({ ...wireOf(h), k: HUE[h[0] as Who], tone: f?.hop?.hold === h ? 'on' : undefined }))}
                    onWires={running ? undefined : next => change(spell(recut(cut, held, next)))}
                    hop={f?.hop ? { ...wireOf(f.hop.hold), word: f.hop.word, id: reel.at } : undefined}
                />
            </div>
            <div className="flex justify-between gap-3 text-[0.8125rem] leading-5 text-[var(--text-muted)] tabular-nums">
                <span>
                    {back ? 'A 读回' : '屏幕'} <span className="text-[var(--text)]">{f?.out || '—'}</span>
                </span>
                <span className="whitespace-nowrap" style={{ color: cut.length > most ? 'var(--danger)' : undefined }}>
                    已剪断 {cut.length} / {most} 根
                </span>
            </div>
            {back && (
                <Slider
                    name="A 发送的数据"
                    value={size}
                    min={1}
                    max={LONGEST}
                    unit="字节"
                    k={HUE.a}
                    locked={running}
                    onChange={n => {
                        reel.clear();
                        send(String(n));
                    }}
                />
            )}
            <Foot won={over && won} says={over ? says : undefined} tone={over && !won ? 'bad' : undefined} hints={LEVELS[level].hints}>
                <RunRow reel={reel}>执行</RunRow>
                <button type="button" className="btn-secondary btn-sm" disabled={running || kept === start} onClick={() => change(start)}>
                    复原
                </button>
            </Foot>
        </>
    );
}

export default function Pipe() {
    const [level] = useLevel();
    return level === 0 ? <Join key={0} /> : <Cut key={level} level={level} />;
}
