import { useMemo } from 'react';
import { Cards, Floor, Foot, RunRow, ink, lands, pack, play, real, rem, unpack, useDraft, useLevel, useReel, Toggle, type CardDef, type Spot, type Step } from '../../kit';
import { ATTACKS, attack, BASE, defend, HONEST, LEVELS, NAMES, OWN, spelled, TABLE, type Frame, type Ins, type Op, type Run, type Who } from './be-cpu.sim';

/* The machine that's to be broken into, then to be made safe. The CPU goes
   along one of three lines, for whoever has it; between them it can only go
   by way of the table of entries, and what's in the table is what sends it. */

const CELLS = Array.from({ length: 6 }, (_, i) => String(BASE + i));
const ALL: Record<Op, CardDef> = {
    add: { op: 'add', name: NAMES.add },
    jump: { op: 'jump', name: NAMES.jump, arg: 'jump' },
    set: { op: 'set', name: `${NAMES.set} R`, arg: CELLS.map(v => ({ v, name: v })) },
    store: { op: 'store', name: `${NAMES.store} R`, arg: [100, 101, 102, 103, OWN].map(a => ({ v: String(a), name: `[${a}]` })) },
    trap: { op: 'trap', name: NAMES.trap, arg: [2, 3].map(i => ({ v: String(i), name: TABLE[i].name })) },
    cli: { op: 'cli', name: NAMES.cli },
    halt: { op: 'halt', name: NAMES.halt },
    clock: { op: 'clock', name: NAMES.clock },
    out: { op: 'out', name: NAMES.out },
};
const OPS = Object.keys(ALL) as Op[];
const LANES: { who: Who; name: string; at: number; k?: number }[] = [
    { who: 'os', name: '操作系统', at: 200 },
    { who: 'other', name: '其他程序', at: 300, k: 10 },
    { who: 'own', name: '本程序', at: BASE, k: 2 },
];
/** Where the lines begin, and how much of the width isn't theirs. */
const [LEFT, REST, TOP, PITCH] = [94, 116, 76, 27];
const pace = (f: Frame, i: number) => (typeof f.at === 'number' ? 520 : f.refused || f.dead ? 700 : f.at !== 'own' ? 420 : i < 9 ? 300 : 110);

function Machine({ run, f, level }: { run: Run; f: Frame; level: number }) {
    const end = Math.max(1, run.frames[run.frames.length - 1].ran.length);
    const p = f.ran.length / end;
    const bars = f.ran.reduce<{ who: Who; from: number; to: number }[]>((all, who, i) => {
        const was = all[all.length - 1];
        if (was?.who === who) was.to = i + 1;
        else all.push({ who, from: i, to: i + 1 });
        return all;
    }, []);
    const spots: Spot[] = [
        ...TABLE.map((t, i): Spot => ({ id: String(i), x: 12.5 + i * 25, y: 22, w: 64, h: 44, name: `${100 + i} ${t.name}`, children: f.table[i], k: f.table[i] >= BASE ? 2 : undefined })),
        ...LANES.map((l, i): Spot => ({ id: l.who, x: p * 100, y: TOP + i * PITCH, w: 0, h: 0, tone: 'quiet' })),
    ];
    const lane = typeof f.at === 'string';
    return (
        <div className="grid content-start gap-2.5">
            <dl className="grid grid-cols-[6.125rem_2.875rem_3.75rem_2.5rem] justify-between text-[0.8125rem] leading-5 whitespace-nowrap tabular-nums [&_dd]:font-semibold [&_dt]:text-[var(--text-muted)] [&>div]:flex [&>div]:gap-1.5">
                <div>
                    <dt>模式位</dt>
                    <dd className={f.kernel && level ? 'text-[var(--accent-ink)]' : ''}>{level ? (f.kernel ? '0 内核态' : '1 用户态') : '尚未启用'}</dd>
                </div>
                <div>
                    <dt>中断</dt>
                    <dd className={f.open ? '' : 'text-[var(--danger)]'}>{f.open ? '开' : '关'}</dd>
                </div>
                <div>
                    <dt>时钟</dt>
                    <dd className={f.left ? '' : 'text-[var(--danger)]'}>{f.left === undefined ? '停止' : f.left || '请求'}</dd>
                </div>
                {level > 0 && (
                    <div>
                        <dt>R</dt>
                        <dd>{f.r}</dd>
                    </div>
                )}
            </dl>
            <Floor h={TOP + 2 * PITCH + 16} label="中断向量表与 CPU 的归属" pace={420} spots={spots} walkers={[{ id: 'cpu', name: 'CPU', at: String(f.at), holds: lane ? undefined : f.holds, dx: lane ? LEFT - REST * p : 0, dy: lane ? -19 : 9, tone: f.refused || f.dead ? 'bad' : undefined }]}>
                {LANES.map((l, i) => (
                    <div key={l.who} className="absolute inset-x-0 text-[0.8125rem] leading-5 whitespace-nowrap tabular-nums" style={{ top: rem(TOP + i * PITCH - 10), ...ink(l.k) }}>
                        <small className="me-1.5 text-xs text-[var(--text-muted)]">{l.at}</small>
                        {l.name}
                        {bars
                            .filter(b => b.who === l.who)
                            .map(b => (
                                <i key={b.from} className="absolute top-1.5 h-2 rounded-[3px]" style={{ left: `calc(${rem(LEFT)} + (100% - ${rem(REST)}) * ${b.from / end})`, width: `calc((100% - ${rem(REST)}) * ${(b.to - b.from) / end} - 1px)`, backgroundColor: 'var(--c, var(--text-muted))' }} />
                            ))}
                    </div>
                ))}
            </Floor>
        </div>
    );
}

/** The run, and how it's told: the same for the reader's program and for the ones sent against the reader. */
const useRun = (run: Run) => {
    const { frames } = run;
    const reel = useReel(frames.length - 1, at => pace(frames[at], at), at => {
        const { at: where, refused } = frames[at];
        play(typeof where === 'number' ? 'lift' : refused ? 'switch' : where === 'own' ? 'tick' : 'place');
    });
    return { reel, f: frames[reel.at ?? 0] };
};

function Break({ level }: { level: number }) {
    const [kept, keep] = useDraft('cards', '');
    const { deck: ops, most, hints } = LEVELS[level];
    const deck = useMemo(() => ops.map(op => ALL[op]), [ops]);
    const steps = useMemo(() => unpack(kept, deck), [kept, deck]);
    const { run, won, says } = useMemo(() => {
        const ins = (s: Step): Ins => ({ op: s.op as Op, ...(s.arg === undefined ? null : { n: s.op === 'jump' ? BASE + lands(steps, s) : Number(s.arg) }) });
        return attack(level, real(steps).map(ins));
    }, [level, steps]);
    const { reel, f } = useRun(run);
    const at = reel.at === undefined || f.line === undefined ? undefined : real(steps)[f.line]?.id;
    return (
        <>
            <div className="grid gap-3.5 @min-[30rem]:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
                <Machine run={run} f={f} level={level} />
                <Cards
                    name="本程序"
                    label="本程序的指令"
                    deck={deck}
                    steps={steps}
                    onChange={s => {
                        reel.clear();
                        keep(pack(s));
                    }}
                    rows={level ? 7 : 4}
                    most={most}
                    from={BASE}
                    at={f.refused ? undefined : at}
                    fault={f.refused ? at : undefined}
                    locked={reel.running}
                />
            </div>
            <Foot won={reel.over && won} says={reel.over ? says : undefined} tone={reel.over && !won ? 'bad' : undefined} hints={hints}>
                <RunRow reel={reel} disabled={!steps.length}>
                    执行
                </RunRow>
            </Foot>
        </>
    );
}

function Build() {
    const [kept, keep] = useDraft('hardware', '');
    const on = kept.split(' ').filter(Boolean);
    const { program, honest, run, won, says } = useMemo(() => defend(OPS.filter(op => kept.split(' ').includes(op)), kept.split(' ').includes('bounds')), [kept]);
    const { reel, f } = useRun(run);
    const turn = (what: string) => {
        reel.clear();
        keep((on.includes(what) ? on.filter(x => x !== what) : [...on, what]).join(' '));
    };
    const idle = reel.at === undefined;
    const shown = idle ? HONEST : program;
    return (
        <>
            <div className="grid gap-3.5 @min-[30rem]:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
                <Machine run={run} f={f} level={2} />
                <div className="grid grid-cols-[8.25rem_minmax(0,1fr)] gap-3">
                    <div className="grid content-start gap-1 text-[0.8125rem] leading-5">
                        <p className={idle || honest ? 'text-[var(--text-muted)]' : 'text-[var(--danger)]'}>{idle || honest ? '正常程序' : `第 ${ATTACKS.indexOf(program as (typeof ATTACKS)[number]) + 1} 种攻击`}</p>
                        <ol className="rounded-[var(--radius-md)] bg-[var(--surface-muted)] py-1.5" style={{ height: rem(5 * 26 + 12), boxShadow: 'inset 0 0 0 var(--hairline) var(--border)' }}>
                            {shown.map((ins, i) => (
                                <li key={i} className="grid grid-cols-[2.125rem_1fr] items-center whitespace-nowrap tabular-nums" style={{ height: rem(26) }}>
                                    <small className="text-center text-xs text-[var(--text-muted)]">{BASE + i}</small>
                                    <span className="justify-self-start rounded-[6px] px-1.5 font-medium transition-colors duration-150" style={!idle && f.line === i ? { color: 'var(--on-accent)', backgroundColor: f.refused ? 'var(--danger)' : 'var(--accent)' } : undefined}>
                                        {spelled(ins)}
                                    </span>
                                </li>
                            ))}
                        </ol>
                    </div>
                    <div className="grid content-start gap-1">
                        <p className="text-[0.8125rem] leading-5 text-[var(--text-muted)]">特权指令</p>
                        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="特权指令">
                            {OPS.map(op => (
                                <button key={op} type="button" className="card card-option justify-center !px-0" aria-pressed={on.includes(op)} disabled={reel.running} onClick={() => (play('key'), turn(op))}>
                                    {NAMES[op]}
                                </button>
                            ))}
                        </div>
                        <Toggle name="检查写入的地址" on={on.includes('bounds')} onChange={() => !reel.running && turn('bounds')} />
                    </div>
                </div>
            </div>
            <Foot won={reel.over && won} says={reel.over ? says : undefined} tone={reel.over && !won ? 'bad' : undefined} hints={LEVELS[2].hints}>
                <RunRow reel={reel}>启动</RunRow>
            </Foot>
        </>
    );
}

export default function BeCpu() {
    const [level] = useLevel();
    return level < 2 ? <Break key={level} level={level} /> : <Build />;
}
