import { useRef, useState, type HTMLAttributes, type KeyboardEvent, type PointerEvent as Ptr } from 'react';
import { Note, Rich, Row, Segmented, Stage, Tok, Toggle, ink, reducedMotion, useGoal, useLab, useTicker } from '../../kit';
import { A, B, FRESH, FREE, OWNERS, SIZE, alsoIn, inside, own, ownerOf, readOut, says, write, type Bounds, type Outcome, type Owner } from './bounds.sim';

/* Memory as a strip that reads downwards, a character to an address, and a pen
   that whoever is running can put down anywhere. The two registers are the
   ends of a fence round it. */

const H = 21;
/** Room over the strip and under it for half a tag. */
const EDGE = 12;
const CHARS = ['霞', '风', '月', '花'];
const clamp = (low: number, x: number, high: number) => Math.min(high, Math.max(low, x));
const quote = (cells: readonly string[], at: number) => `「${says(cells, ownerOf(at))}」`;
const titled = (o: Owner) => (o === A || o === B ? `程序${o.name}` : o.name);

/** Out of reach while the machine is down (React 18 has no `inert` of its own). */
const frozen = (on: boolean) => (on ? { inert: '' } : {}) as HTMLAttributes<HTMLElement>;

interface Last {
    at: number;
    says: string;
    /** It was reading, not writing. */
    read?: boolean;
    tone?: 'good' | 'bad';
    /** Whether the address was let through, when anyone looked. */
    ok?: boolean;
    bounds?: Bounds;
}

export default function Bounds() {
    const { reach } = useLab();
    const [who, setWho] = useState(A);
    const [checked, setChecked] = useState(true);
    const [bounds, setBounds] = useState<Bounds>(own(A));
    const [cells, setCells] = useState(FRESH);
    const [at, setAt] = useState(6);
    const [char, setChar] = useState(CHARS[0]);
    const [held, setHeld] = useState(false);
    const [down, setDown] = useState<'program' | 'machine'>();
    const [last, setLast] = useState<Last>();
    /** Where the other's data has been spoilt: the same write is to be stopped there. */
    const [spoilt, setSpoilt] = useState<readonly number[]>([]);
    /** It's reading its data out, and has got this far. */
    const [run, setRun] = useState<number>();
    const pen = useRef<HTMLSpanElement>(null);
    const strip = useRef<HTMLDivElement>(null);
    const [exact, setExact] = useState(false);
    useGoal(2, exact);

    const fence = checked ? bounds : undefined;
    const reading = run !== undefined;

    const finish = () => {
        const { reads, trap } = readOut(who, fence);
        setRun(undefined);
        if (trap !== undefined) {
            setAt(trap);
            setDown('program');
            return setLast({ at: trap, read: true, ok: false, bounds, tone: 'bad', says: `地址 ${trap} 属于${titled(who)}，却位于界限之外。硬件发出越界中断，${titled(who)}${reads.length ? '只读出一部分数据' : '尚未读出任何数据'}就被终止。` });
        }
        const others = alsoIn(who, bounds);
        const words = `「${says(cells, who)}」`;
        const doubt = says(cells, who) === who.text ? '' : '其中有的字已被改写，而该程序无从察觉。';
        const end = { at: reads[reads.length - 1], read: true, ok: fence && true, bounds: fence };
        if (!fence) setLast({ ...end, says: `${titled(who)}读出了${words}。${doubt}硬件没有检查地址，界限因此不起作用。` });
        else if (others.length) setLast({ ...end, tone: 'bad', says: `${titled(who)}读出了全部数据，但界限过宽，它还能访问${others.map(o => (o === FREE ? '空闲区' : `${titled(o)}的数据`)).join('、')}。` });
        else {
            setLast({ ...end, tone: 'good', says: `${titled(who)}读出了${words}。${doubt}界限与它所占用的内存完全一致。` });
            if (who === B) setExact(true);
        }
    };
    useTicker(reading, 260, () => {
        const { reads } = readOut(who, fence);
        if (run! + 1 < reads.length) {
            setRun(run! + 1);
            setAt(reads[run! + 1]);
        } else finish();
    });

    const put = (to: number) => {
        const { cells: after, outcome } = write(cells, who, to, char, fence);
        setCells(after);
        const whose = ownerOf(to);
        const told: Record<Outcome, string> = {
            trap: `地址 ${to} 位于界限之外。硬件发出越界中断，${titled(who)}被终止，${whose === FREE ? '空闲区没有任何变化' : whose === who ? '它自己的数据也没有改变' : `${titled(whose)}的数据没有改变`}。`,
            own: `${titled(who)}把「${char}」写入自己的内存，没有影响其他程序。它的数据现在是${quote(after, to)}。`,
            free: `地址 ${to} 属于空闲区，这次写操作没有影响任何程序。`,
            same: '该地址中原本就存放着这个字，因此这次写操作没有改变内存。',
            harm: `${titled(who)}把${titled(whose)}的数据改成了${quote(after, to)}，${titled(whose)}却无从察觉。${fence ? '界限包含了这一地址，硬件因此没有拦截。' : ''}`,
            dead: `${titled(who)}把系统的${quote(cells, to)}改成了${quote(after, to)}。系统不能继续运行，所有程序都随之停止。`,
        };
        setLast({ at: to, ok: fence && outcome !== 'trap', bounds: fence, tone: outcome === 'own' || outcome === 'free' || outcome === 'same' ? undefined : outcome === 'trap' && whose !== who ? 'good' : 'bad', says: told[outcome] });
        if (outcome === 'trap') setDown('program');
        if (outcome === 'dead') setDown('machine');
        if (who === A && whose === B) {
            if (outcome === 'harm' && !fence) {
                setSpoilt([...spoilt, to]);
                reach(0);
            }
            if (outcome === 'trap' && spoilt.includes(to)) reach(1);
        }
        // Into the cell and back; stopped, it stays at the fence (data-stop).
        if (outcome !== 'trap' && !reducedMotion()) pen.current?.animate([{ transform: 'none' }, { transform: 'translateX(-2.75rem)' }, { transform: 'none' }], { duration: 420, easing: 'ease-in-out' });
    };

    /* The pen goes with the finger and writes where it's let go. */
    const can = !down && !reading;
    const under = (e: Ptr) => clamp(0, Math.floor((e.clientY - strip.current!.getBoundingClientRect().top) / H), SIZE - 1);
    const press = {
        onPointerDown: (e: Ptr<HTMLElement>) => {
            if (!can || e.button !== 0 || !e.isPrimary) return;
            try {
                e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
                /* let go of already */
            }
            setHeld(true);
            setAt(under(e));
        },
        onPointerMove: (e: Ptr<HTMLElement>) => held && setAt(under(e)),
        onPointerUp: (e: Ptr<HTMLElement>) => {
            if (!held) return;
            setHeld(false);
            setAt(under(e));
            put(under(e));
        },
        onPointerCancel: () => setHeld(false),
        onKeyDown: (e: KeyboardEvent) => {
            const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
            if (!can || (!by && e.key !== 'Enter' && e.key !== ' ')) return;
            e.preventDefault();
            if (by) setAt(clamp(0, at + by, SIZE - 1));
            else put(at);
        },
    };
    const set = (end: 0 | 1, to: number) => {
        const next: Bounds = end ? [bounds[0], clamp(bounds[0], to, SIZE - 1)] : [clamp(0, to, bounds[1]), bounds[1]];
        if (next[end] !== bounds[end]) setBounds(next);
    };
    /** Loaded once more, with its bounds as they stand. */
    const reload = () => {
        if (down === 'machine') setCells(FRESH);
        setDown(undefined);
        setLast(undefined);
    };
    const start = () => {
        const { reads } = readOut(who, fence);
        setDown(undefined);
        setLast(undefined);
        if (!reads.length || reducedMotion()) return finish();
        setAt(reads[0]);
        setRun(0);
    };
    const dead = down === 'machine';
    const spoiltNow = cells.some((c, i) => c !== FRESH[i]);
    const doing = reading || (!held && last?.at === at && last.read);
    return (
        <>
            <div className="flex items-center justify-between gap-3" {...frozen(dead || reading)} style={{ opacity: dead ? 0.45 : 1 }}>
                <Segmented
                    aria-label="正在运行的程序"
                    options={[
                        { id: '甲', label: '程序甲' },
                        { id: '乙', label: '程序乙' },
                    ]}
                    value={who.name}
                    onChange={name => {
                        setWho(name === '甲' ? A : B);
                        setDown(undefined);
                        setLast(undefined);
                    }}
                />
                <Toggle name="检查地址" on={checked} onChange={setChecked} />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_3rem] gap-x-3 gap-y-3.5 @min-[30rem]:grid-cols-[18rem_minmax(0,1fr)] @min-[30rem]:grid-rows-[auto_1fr] @min-[30rem]:gap-x-6">
                <Stage h={SIZE * H + EDGE * 2} className="@min-[30rem]:row-span-2">
                    <div className="absolute inset-x-0" style={{ top: EDGE, height: SIZE * H, opacity: dead ? 0.45 : 1 }} {...frozen(dead)}>
                        <div className="mem-at absolute inset-y-0 left-0 w-5" style={{ minWidth: 0 }} aria-hidden="true">
                            {FRESH.map((_, i) => (
                                <span key={i} style={{ top: i * H + H / 2 }}>
                                    {i}
                                </span>
                            ))}
                        </div>
                        <div
                            ref={strip}
                            role="slider"
                            tabIndex={0}
                            aria-label={`${titled(who)}写入的地址`}
                            aria-orientation="vertical"
                            aria-valuemin={0}
                            aria-valuemax={SIZE - 1}
                            aria-valuenow={at}
                            aria-disabled={!can || undefined}
                            aria-valuetext={`${at}，${ownerOf(at).name}，${cells[at].trim() || '空'}`}
                            className={`absolute inset-y-0 right-16 left-7 touch-none rounded-[6px] select-none ${can ? 'cursor-pointer' : ''}`}
                            {...press}
                        >
                            {OWNERS.map(o => (
                                <span
                                    key={o.name}
                                    className="absolute left-0 flex items-center rounded-[6px] pl-3 text-sm font-semibold"
                                    style={{ ...ink(o.k), right: '3.25rem', top: o.from * H + 1, height: o.text.length * H - 2, color: o.k ? 'var(--c-ink)' : 'var(--text-muted)', background: o.k ? 'color-mix(in oklch, var(--c) 14%, transparent)' : 'var(--surface-muted)' }}
                                >
                                    {o.name}
                                </span>
                            ))}
                            {cells.map((c, i) => {
                                const read = reading && ownerOf(i) === who && i <= at;
                                const changed = c !== FRESH[i];
                                return (
                                    <span key={i} className="absolute grid w-7 place-items-center text-[0.9375rem]" style={{ right: '3.75rem', top: i * H, height: H, fontWeight: read || changed ? 600 : 400, color: changed ? 'var(--danger)' : read ? 'var(--accent-ink)' : 'var(--text)' }}>
                                        {c}
                                    </span>
                                );
                            })}
                            <span
                                className="absolute right-0 z-1 flex items-center"
                                style={{ ...ink(who.k), top: at * H + H / 2, translate: `${down === 'program' ? '-0.25rem' : '0'} -50%`, transition: held || reducedMotion() ? 'none' : 'top 0.2s ease-out, translate 0.2s ease-out' }}
                            >
                                <span ref={pen} className="flex items-center" style={{ color: down === 'program' ? 'var(--danger)' : 'var(--c-ink)' }}>
                                    <svg width="16" height="12" viewBox="0 0 16 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <path d="M14 6H3M7 2 3 6l4 4" />
                                    </svg>
                                    <Tok k={who.k} tone={down === 'program' ? 'bad' : undefined}>
                                        {doing ? '读' : char}
                                    </Tok>
                                </span>
                            </span>
                        </div>
                        <span
                            className="pointer-events-none absolute left-7 rounded-[6px] border-[1.5px]"
                            style={{ right: '7.25rem', top: bounds[0] * H, height: (bounds[1] - bounds[0] + 1) * H, borderColor: checked ? 'var(--accent)' : 'var(--text-muted)', borderStyle: checked ? 'solid' : 'dashed' }}
                        />
                        {([0, 1] as const).map(end => (
                            <Fence key={end} name={end ? '上界' : '下界'} value={bounds[end]} edge={end} on={checked} still={reading} strip={() => strip.current!.getBoundingClientRect().top} onChange={to => set(end, to)} />
                        ))}
                    </div>
                </Stage>
                <div className="flex flex-col items-stretch gap-3 self-start pt-3 @min-[30rem]:flex-row" {...frozen(dead)} role="group" aria-label="写入的字" style={{ opacity: dead ? 0.45 : 1 }}>
                    {CHARS.map(c => (
                        <Tok key={c} big on={c === char} k={who.k} onClick={() => setChar(c)}>
                            {c}
                        </Tok>
                    ))}
                </div>
                <div className="col-span-2 grid content-start gap-3.5 @min-[30rem]:col-span-1">
                    <div className="flex min-h-[2.75rem] items-center justify-between gap-3 rounded-[12px] border border-[var(--border)] px-3.5 @min-[30rem]:min-h-[6rem] @min-[30rem]:flex-col @min-[30rem]:items-start @min-[30rem]:justify-center @min-[30rem]:gap-2">
                        <code className="whitespace-nowrap">{doing ? `LOAD [${at}]` : `STORE [${at}], ${char}`}</code>
                        <span className="whitespace-nowrap @min-[30rem]:text-lg" style={{ color: !checked || last?.ok === undefined || last.at !== at || held ? 'var(--text-muted)' : last.ok ? 'var(--status-positive)' : 'var(--danger)' }}>
                            {!checked ? '未作检查' : last?.bounds && last.at === at && !held ? <Rich text={`$${last.bounds[0]} \\le ${at} \\le ${last.bounds[1]}$ ${inside(at, last.bounds) ? '成立' : '不成立'}`} /> : reading ? <Rich text={`$${bounds[0]} \\le ${at} \\le ${bounds[1]}$ 成立`} /> : '尚未比较'}
                        </span>
                    </div>
                    <Note lines={3} tone={last?.tone}>
                        {last?.says}
                    </Note>
                    <Row>
                        {dead ? (
                            <button type="button" className="btn-primary btn-sm" onClick={reload}>
                                重新启动
                            </button>
                        ) : who === B ? (
                            <button type="button" className="btn-primary btn-sm" disabled={reading} onClick={start}>
                                运行程序乙
                            </button>
                        ) : (
                            <button type="button" className="btn-primary btn-sm" disabled={!down} onClick={reload}>
                                重新装入甲
                            </button>
                        )}
                        {!dead && (
                            <button
                                type="button"
                                className="btn-secondary btn-sm"
                                disabled={!spoiltNow || reading}
                                onClick={() => {
                                    setCells(FRESH);
                                    // What was said of the spoilt words no longer holds.
                                    if (!down) setLast(undefined);
                                }}
                            >
                                恢复原有数据
                            </button>
                        )}
                    </Row>
                </div>
            </div>
        </>
    );
}

/** One register: a tag on the end of the fence it holds, to pull up or down. */
function Fence({ name, value, edge, on, still, strip, onChange }: { name: string; value: number; edge: 0 | 1; on: boolean; still: boolean; strip: () => number; onChange: (to: number) => void }) {
    const [held, setHeld] = useState(false);
    // The upper bound is the last address inside, so its line is under it.
    const to = (e: Ptr) => onChange(Math.round((e.clientY - strip()) / H) - edge);
    return (
        <span
            role="slider"
            tabIndex={0}
            aria-label={name}
            aria-orientation="vertical"
            aria-valuemin={0}
            aria-valuemax={SIZE - 1}
            aria-valuenow={value}
            aria-disabled={still || undefined}
            data-small=""
            className="absolute right-0 flex w-14 cursor-ns-resize touch-none text-xs tabular-nums select-none"
            style={{ top: (value + edge) * H, height: H, translate: '0 -50%', color: on ? 'var(--accent-ink)' : 'var(--text-muted)' }}
            onPointerDown={e => {
                if (still || e.button !== 0 || !e.isPrimary) return;
                try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                    /* let go of already */
                }
                setHeld(true);
            }}
            onPointerMove={e => held && to(e)}
            onPointerUp={() => setHeld(false)}
            onPointerCancel={() => setHeld(false)}
            onKeyDown={e => {
                const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
                if (!by || still) return;
                e.preventDefault();
                onChange(value + by);
            }}
        >
            <i className="pointer-events-none absolute top-1/2 right-full h-[1.5px] w-15 -translate-y-1/2" style={{ background: on ? 'var(--accent)' : 'var(--text-muted)' }} />
            <span className="w-full rounded-[6px] text-center px-0 leading-[1.3125rem] font-semibold whitespace-nowrap" style={{ background: held ? 'var(--accent-subtle)' : 'var(--surface-muted)' }}>
                {name} {value}
            </span>
        </span>
    );
}
