import { memo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { Minus, Plus } from '../../../components/icons';
import { Note, Slider, Stats, Toggle, ink, reducedMotion, useGoal, useTicker } from '../../kit';
import { ahead, columns, lap, passed, useful, wait, type Setup } from './terminals.sim';

/* A room of terminals with one CPU among them. Pressing one is a key pressed
   there, and the CPU walks to it at the speed it really has, so the reader
   waits as long as that person would. The terminals it goes through stay
   inked: that patch is the wait. */

const [CPU, ME] = [2, 1];
const COMMON: Setup = { n: 64, q: 30, s: 0 };
const seconds = (ms: number) => (ms / 1000).toFixed(2);

const Room = memo(function Room({ n, cpu, me, from, walked, waiting, onPress }: { n: number; cpu: number; me: number; /** Where the CPU set out. */ from: number; walked: number; waiting: boolean; onPress: (i: number) => void }) {
    const cols = columns(n);
    const box = useRef<HTMLDivElement>(null);
    // One stop for the Tab key; the arrows go about inside.
    const go = (e: KeyboardEvent, i: number) => {
        const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
        if (!by) return;
        e.preventDefault();
        (box.current?.children[i + by] as HTMLElement | undefined)?.focus();
    };
    return (
        <div ref={box} role="group" aria-label="终端" className="mx-auto grid aspect-square w-full max-w-[19rem] gap-0.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: 'minmax(0, 1fr)' }}>
            {Array.from({ length: n }, (_, i) => {
                const [here, mine, gone] = [i === cpu, i === me, (i - from + n) % n < walked];
                // The CPU is somewhere else every few ms: nothing here fades.
                const look: CSSProperties = here
                    ? { backgroundColor: 'var(--c-ink)', color: 'var(--bg)' }
                    : { backgroundColor: gone ? 'color-mix(in oklab, var(--c) 34%, var(--bg))' : 'var(--surface-muted)', color: 'var(--text)', cursor: waiting ? 'default' : 'pointer' };
                return (
                    <button
                        key={i}
                        type="button"
                        tabIndex={mine ? 0 : -1}
                        aria-label={`${i + 1} 号终端${here ? '，CPU 位于此处' : ''}${mine ? '，用户在此键入字符' : ''}`}
                        aria-disabled={waiting || undefined}
                        className="grid min-h-0 min-w-0 place-items-center rounded-[6px] text-sm leading-none font-semibold"
                        style={{ ...ink(CPU), ...look, transition: 'none', boxShadow: mine ? `inset 0 0 0 2px var(--curve-${ME}-ink)` : undefined }}
                        onClick={() => onPress(i)}
                        onKeyDown={e => go(e, i)}
                    >
                        {mine ? <span style={here ? undefined : { color: `var(--curve-${ME}-ink)` }}>键</span> : here ? null : <i className="mb-[22%] ml-[24%] h-[1.5px] w-[26%] place-self-end justify-self-start bg-[var(--text-muted)]" />}
                    </button>
                );
            })}
        </div>
    );
});

/** A ruler with a key at each end, for when one more or one fewer matters. */
const Fine = ({ children, name, value, min, max, step = 1, onChange }: { children: ReactNode; name: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) => (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-end gap-1.5">
        <div className="min-w-0 pe-1.5">{children}</div>
        <button type="button" className="lab-key" aria-label={`${name}减少`} disabled={value <= min} onClick={() => onChange(value - step)}>
            <Minus size={16} />
        </button>
        <button type="button" className="lab-key" aria-label={`${name}增加`} disabled={value >= max} onClick={() => onChange(value + step)}>
            <Plus size={16} />
        </button>
    </div>
);

export default function Terminals() {
    const [x, setX] = useState(COMMON);
    const [cpu, setCpu] = useState(27);
    const [me, setMe] = useState(17);
    const [run, setRun] = useState<{ began: number; t: number }>();
    /** What was measured since the last change of setup, in ms. */
    const [waits, setWaits] = useState<number[]>([]);
    const whole = wait(x, cpu, me);
    const waiting = !!run && run.t < whole;

    const end = () => {
        setRun({ began: 0, t: whole });
        setWaits([...waits, whole]);
    };
    useTicker(waiting, 16, () => {
        if (!run) return;
        const t = performance.now() - run.began;
        if (t < whole) setRun({ ...run, t });
        else end();
    });
    const walked = run ? passed(x, cpu, me, run.t) : 0;
    const at = (cpu + walked) % x.n;

    const measured = waits.length > 0;
    const [most, share] = [lap(x), useful(x)];
    useGoal(0, waits.length >= 3 && x.n === COMMON.n && x.q === COMMON.q && x.s === COMMON.s);
    useGoal(1, measured && x.n === 100 && most <= 2000);
    useGoal(2, measured && x.n === 100 && x.s > 0 && most <= 2000 && share >= 0.9);

    const press = useRef<(i: number) => void>(() => undefined);
    press.current = i => {
        if (waiting) return;
        setCpu(at);
        setMe(i);
        if (reducedMotion()) {
            const w = wait(x, at, i);
            setRun({ began: 0, t: w });
            setWaits([...waits, w]);
        } else setRun({ began: performance.now(), t: 0 });
    };
    const onPress = useRef((i: number) => press.current(i)).current;
    const change = (next: Partial<Setup>) => {
        const n = next.n ?? x.n;
        setX({ ...x, ...next });
        setCpu(at % n);
        setMe(me % n);
        setRun(undefined);
        setWaits([]);
    };

    const people = ahead(x.n, cpu, me);
    const each = x.s ? `(${x.q} + ${x.s})` : x.q;
    const sum = `$${people} \\times ${each}\\,\\text{ms} = ${whole / 1000}\\,\\text{s}$`;
    const says = people === x.n ? `CPU 已经开始服务该终端，新字符必须等待 CPU 轮转一周：${sum}。` : people === 1 ? `CPU 服务完当前终端，随即为该用户服务：${sum}。` : `CPU 必须先服务 ${people} 个终端，才能为该用户服务：${sum}。`;
    const place = (t: number) => `${(t / most) * 100}%`;
    return (
        <div className="grid gap-x-6 gap-y-3.5 @min-[36rem]:grid-cols-[20rem_minmax(0,1fr)]">
            <div className="grid content-start gap-2">
                <div className="mx-auto flex w-full max-w-[19rem] items-baseline justify-between text-sm">
                    <span className="tabular-nums">
                        <b className="font-semibold" style={{ color: `var(--curve-${CPU}-ink)` }}>
                            CPU
                        </b>{' '}
                        位于 {at + 1} 号终端
                    </span>
                    <span className="tabular-nums" role="timer">
                        <span className="font-display text-lg">{seconds(run?.t ?? 0)}</span> 秒
                    </span>
                </div>
                <Room n={x.n} cpu={at} me={me} from={cpu} walked={walked} waiting={waiting} onPress={onPress} />
            </div>
            <div className="grid content-start gap-3.5">
                <div aria-label={`读者已经测量 ${waits.length} 次，最长等待时间不超过 ${seconds(most)} 秒`} role="img">
                    <div className="relative h-6 border-b-[1.5px] border-[var(--border-strong)]">
                        <i className="absolute -bottom-[2.25px] left-0 h-[3px]" style={{ width: place(run?.t ?? 0), backgroundColor: `var(--curve-${ME}-ink)` }} />
                        {waits.map((w, i) => (
                            <i key={i} className="absolute bottom-0 -ml-[1.5px] w-[3px] rounded-t-[2px]" style={{ left: place(w), height: i === waits.length - 1 ? '1.25rem' : '0.75rem', backgroundColor: `var(--curve-${ME}-ink)` }} />
                        ))}
                    </div>
                    <div className="mt-1.5 flex justify-between text-xs text-[var(--text-muted)] tabular-nums">
                        <span>0</span>
                        <span>轮转一周</span>
                    </div>
                </div>
                {/* A formula stands a little taller than words. */}
                <Note lines={3.2}>{run && !waiting ? says : undefined}</Note>
                <Stats
                    cols={2}
                    items={[
                        { name: '最长等待', value: most / 1000, decimals: 2, unit: '秒', tone: most > 2000 ? 'bad' : undefined },
                        { name: '有效时间', value: share * 100, decimals: 1, unit: '%', tone: share < 0.9 ? 'bad' : undefined },
                    ]}
                />
                <Fine name="终端数" value={x.n} min={10} max={100} onChange={n => change({ n })}>
                    <Slider name="终端数" value={x.n} min={10} max={100} step={1} unit="个" onChange={n => change({ n })} />
                </Fine>
                <Fine name="时间片" value={x.q} min={1} max={100} onChange={q => change({ q })}>
                    <Slider name="时间片" value={x.q} min={1} max={100} unit="ms" onChange={q => change({ q })} />
                </Fine>
                <Toggle name="切换开销 2 ms" on={x.s > 0} onChange={on => change({ s: on ? 2 : 0 })} />
            </div>
        </div>
    );
}
