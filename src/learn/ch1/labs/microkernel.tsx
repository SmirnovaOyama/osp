import { useEffect, useState } from 'react';
import { Board, Note, Segmented, Stats, ink, reducedMotion, useDrag, useGoal, useWidth } from '../../kit';
import { ALL, CORE, DISK, FILE, SERVICES, Y, kernelSize, reached, trip, type Trip } from './microkernel.sim';

/* A kernel put together by hand: a service goes over the line when it's
   pressed or carried there. A read is a thread that leaves its mark each time
   it goes through the line, and one that crosses more takes longer to come back. */

const NONE = SERVICES.map(() => false);
const COLUMNS = SERVICES.length + 1;
const full = (i: number) => SERVICES[i].name.join('');
const flipped = (list: readonly boolean[], i: number, to: boolean) => list.map((x, n) => (n === i ? to : x));

function verdict(t: Trip, out: readonly boolean[], dead: readonly boolean[]): string {
    if (dead[FILE]) return '内核找不到文件服务，因此向客户返回一个错误。客户程序没有受到损害，系统也照常运行。';
    if (dead[DISK]) return '磁盘驱动没有应答，文件服务因此向客户报告读取失败。系统仍在运行。';
    const size = kernelSize(out);
    const n = t.crossings.length;
    if (n === 8) return '客户、文件服务和磁盘驱动都处于用户态，内核必须转发它们的每一条消息，CPU 因此切换 8 次状态。';
    if (n === 6) return '文件服务处于用户态，它请求磁盘驱动时也要进入内核并返回一次，CPU 因此共切换 6 次。';
    if (n === 4 && size <= 20) return `文件服务位于内核之中，CPU 因此比各项服务都在用户态时少切换 4 次。其余服务留在用户态，内核只有 ${size} 千行。`;
    if (n === 4) return `客户进入内核并返回需要切换 2 次，内核请求磁盘驱动又需要切换 2 次，共计 4 次。内核有 ${size} 千行。`;
    return `客户经系统调用进入内核再返回，CPU 只切换 2 次。但内核有 ${size} 千行，任何一行出错都可能使系统停止运行。`;
}

export default function Microkernel() {
    const [box, w] = useWidth();
    const [out, setOut] = useState<readonly boolean[]>(SERVICES.map(() => true));
    const [dead, setDead] = useState<readonly boolean[]>(NONE);
    const [halted, setHalted] = useState(false);
    const [mode, setMode] = useState<'move' | 'crash'>('move');
    const [run, setRun] = useState<Trip>();
    const [ms, setMs] = useState(0);
    const [reads, setReads] = useState(0);
    /** The file service: fallen outside, then brought back with the machine still up. */
    const [saved, setSaved] = useState<'no' | 'down' | 'back'>('no');
    const [says, setSays] = useState<{ text: string; tone?: 'good' | 'bad' }>({ text: '' });

    const going = !!run && ms < run.ms;
    const done = !!run && !going && run.ok;
    const crossed = run ? run.crossings.filter(c => c.at < reached(run, ms)) : [];
    const size = kernelSize(out);
    useGoal(0, done && crossed.length === 2);
    useGoal(1, saved === 'back');
    useGoal(2, done && crossed.length <= 4 && size <= 20);

    useEffect(() => {
        if (!run) return;
        const start = performance.now();
        let id = 0;
        const step = (now: number) => {
            const t = reducedMotion() ? run.ms : Math.min(run.ms, Math.max(0, now - start));
            setMs(t);
            if (t < run.ms) id = requestAnimationFrame(step);
        };
        id = requestAnimationFrame(step);
        return () => cancelAnimationFrame(id);
    }, [run]);
    useEffect(() => {
        if (done) setReads(n => n + 1);
    }, [done]);

    // The thread was drawn for the width there was.
    useEffect(() => setRun(undefined), [w]);

    const col = w / COLUMNS;
    const wide = Math.min(96, col - 4);
    const x = (i: number) => (i + 0.5) * col;
    const read = () => {
        const t = trip(out, dead, [x(0), x(1), x(2)]);
        setMs(0);
        setRun(t);
        setSays({ text: verdict(t, out, dead), tone: t.ok ? undefined : 'bad' });
    };
    const put = (i: number, outside: boolean) => {
        if (out[i] === outside) return;
        setRun(undefined);
        setOut(flipped(out, i, outside));
        setSays({ text: outside ? `${full(i)}移到用户态，成为一个普通的进程。它如果出错，停止运行的只有它自己。` : `${full(i)}移入内核，与内核共用同一片内存。它如果出错，整个内核都会受到影响。` });
    };
    const crash = (i: number) => {
        setRun(undefined);
        if (out[i]) {
            setDead(flipped(dead, i, true));
            if (i === FILE) setSaved('down');
            setSays({ text: `${full(i)}停止了运行。内核没有受到损害，其他服务照常运行。`, tone: 'bad' });
        } else {
            setHalted(true);
            setSaved('no');
            setSays({ text: `${full(i)}在内核中出错，破坏了共用的内存，整个系统因此停止运行。`, tone: 'bad' });
        }
    };
    const revive = (i: number) => {
        setRun(undefined);
        setDead(flipped(dead, i, false));
        if (i === FILE && saved === 'down') setSaved('back');
        setSays({ text: `${full(i)}已经重新启动，系统在此期间始终没有停机。` });
    };
    const boot = () => {
        setHalted(false);
        setDead(NONE);
        setReads(0);
        setSays({ text: '系统重新启动，此前各程序的运行状态全部丢失。' });
    };
    const still = going || halted;
    const d = useDrag({
        can: () => !still,
        drop: (i, place) => put(Number(i), place === 'user'),
        tap: i => (mode === 'move' ? put(Number(i), !out[Number(i)]) : crash(Number(i))),
    });
    const look = 'absolute grid place-content-center rounded-[12px] border p-0 text-center text-xs leading-[1.0625rem] font-medium';
    const at = (i: number, y: number) => ({ left: x(i) - wide / 2, top: y, width: wide, height: Y.box });
    return (
        <>
            <div ref={box} className="relative min-w-0 select-none" style={{ height: Y.h }} {...d.on}>
                <div data-drop="user" className="absolute inset-x-0 top-0 rounded-t-[var(--radius-md)] transition-colors" style={{ height: Y.line, backgroundColor: d.over === 'user' ? 'var(--surface-muted)' : undefined }}>
                    <span className="text-xs text-[var(--text-muted)]">用户态</span>
                </div>
                <div
                    data-drop="kernel"
                    className="absolute inset-x-0 bottom-0 rounded-b-[var(--radius-md)] border-t-[1.5px] border-[var(--text)] transition-colors"
                    style={{ top: Y.line, backgroundColor: halted ? 'color-mix(in oklab, var(--danger) 16%, var(--bg))' : d.over === 'kernel' ? 'var(--surface-pressed)' : 'var(--surface-muted)' }}
                >
                    <span className={`absolute bottom-1 left-2.5 text-xs ${halted ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'}`}>{halted ? '内核态，已经停止' : '内核态'}</span>
                </div>
                <div className="pointer-events-none absolute inset-x-1.5 flex items-end justify-between rounded-[12px] border border-[var(--border-strong)] bg-[var(--bg)] px-2 pb-1 text-xs" style={{ top: Y.core, height: 60 }}>
                    <span>进程间通信、中断、底层存储管理</span>
                    <span className="text-[var(--text-muted)]">{CORE} 千行</span>
                </div>
                {w > 0 && (
                    <>
                        {run && (
                            <svg width={w} height={Y.h} className="pointer-events-none absolute inset-0" aria-hidden="true">
                                <path d={`M${run.way.map(p => `${p.x} ${p.y}`).join('L')}`} fill="none" stroke={run.ok ? 'var(--text)' : 'var(--danger)'} strokeWidth={2} strokeLinejoin="round" strokeDasharray={`${reached(run, ms)} ${run.length + 9}`} />
                            </svg>
                        )}
                        {crossed.map((c, n) => (
                            <span key={c.at} className="pointer-events-none absolute grid h-4 w-[9px] -translate-x-1/2 -translate-y-1/2 place-items-center bg-[var(--bg)] text-xs leading-4 font-semibold tabular-nums" style={{ left: c.x, top: Y.line }} aria-hidden="true">
                                {n + 1}
                            </span>
                        ))}
                        <Board>
                            <span className={`${look} border-[var(--border-strong)] bg-[var(--bg)] ${halted ? 'text-[var(--text-muted)]' : ''}`} style={at(0, Y.up)}>
                                <span>
                                    客户
                                    <br />
                                    程序
                                </span>
                            </span>
                            {SERVICES.map((s, i) =>
                                // It stands where the service was pressed: the second press of a double one isn't for it.
                                dead[i] ? (
                                    <button key={s.name[0]} type="button" data-flip={s.name[0]} disabled={still} aria-label={`重新启动${full(i)}`} className={`${look} border-dashed border-[var(--danger)] bg-[var(--bg)] text-[var(--danger)]`} style={at(i + 1, Y.up + 14)} onClick={e => e.detail < 2 && revive(i)}>
                                        <span>
                                            重新
                                            <br />
                                            启动
                                        </span>
                                    </button>
                                ) : (
                                    <button
                                        key={s.name[0]}
                                        type="button"
                                        data-drag={i}
                                        data-flip={s.name[0]}
                                        disabled={still}
                                        aria-label={`${full(i)}，${s.size} 千行，在${out[i] ? '用户态' : '内核态'}，${mode === 'move' ? (out[i] ? '移入内核' : '移出内核') : '使它崩溃'}`}
                                        className={`${look} touch-none`}
                                        style={{
                                            ...ink(halted ? undefined : s.k),
                                            ...at(i + 1, out[i] ? Y.up : Y.down),
                                            zIndex: d.held === String(i) ? 2 : 1,
                                            color: halted ? 'var(--text-muted)' : 'var(--c-ink)',
                                            borderColor: halted ? 'var(--border-strong)' : 'var(--c)',
                                            backgroundColor: halted ? 'var(--bg)' : 'color-mix(in oklab, var(--c) 12%, var(--bg))',
                                        }}
                                    >
                                        <span>
                                            {s.name[0]}
                                            <br />
                                            {s.name[1]}
                                        </span>
                                        <small className="leading-4 font-normal whitespace-nowrap" style={{ fontSize: '0.75rem', wordSpacing: '-0.125em' }}>{s.size} 千行</small>
                                    </button>
                                ),
                            )}
                        </Board>
                    </>
                )}
            </div>
            <div className="flex h-3 gap-0.5" role="img" aria-label={`内核 ${size} 千行`}>
                <i className="h-full rounded-[3px] bg-[var(--text-muted)]" style={{ width: `${(CORE / ALL) * 100}%` }} />
                {SERVICES.map((s, i) => (
                    <i key={s.name[0]} className="h-full rounded-[3px] transition-[width,margin] duration-300" style={{ ...ink(s.k), width: out[i] ? 0 : `${(s.size / ALL) * 100}%`, marginRight: out[i] ? -2 : 0, backgroundColor: 'var(--c)' }} />
                ))}
            </div>
            <Stats
                cols={3}
                items={[
                    { name: '内核', value: size, unit: '千行' },
                    { name: '切换', value: run ? crossed.length : NaN, unit: '次' },
                    { name: '成功读取', value: reads, unit: '次' },
                ]}
            />
            <Note lines={3} tone={says.tone}>
                {going ? '' : says.text}
            </Note>
            <div className="flex items-center justify-between gap-3">
                <button type="button" className="btn-primary btn-sm" disabled={going} onClick={halted ? boot : read}>
                    {halted ? '重新启动' : '读取文件'}
                </button>
                <Segmented
                    aria-label="对服务的操作"
                    options={[
                        { id: 'move', label: '移动' },
                        { id: 'crash', label: '崩溃' },
                    ]}
                    value={mode}
                    onChange={setMode}
                />
            </div>
        </>
    );
}
