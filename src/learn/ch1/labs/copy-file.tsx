import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Log, Note, Odometer, Segmented, ink, reducedMotion, useDrag, useGoal } from '../../kit';
import { FILES, FITS, NAME, WORDS, call, clean, copied, owned, sizeOf, start, type Disk, type FileId, type Stuff, type Thing, type Verb } from './copy-file.sim';

/* The reader is a program with nothing but its own memory. Every call is
   pushed over the line into the kernel, onto the thing it's about, and what
   the kernel gives back comes out over the same line. The picture is what's
   copied: it can be seen lying on the disk, in the buffer, and cut in half. */

const VERBS: { id: Verb; code: string; name: string }[] = [
    { id: 'open', code: 'open', name: '打开' },
    { id: 'read', code: 'read', name: '读' },
    { id: 'alloc', code: 'alloc', name: '分配' },
    { id: 'creat', code: 'creat', name: '创建' },
    { id: 'write', code: 'write', name: '写' },
    { id: 'exit0', code: 'exit(0)', name: '正常' },
    { id: 'unlink', code: 'unlink', name: '删除' },
    { id: 'close', code: 'close', name: '关闭' },
    { id: 'exit1', code: 'exit(1)', name: '出错' },
];
const COLOUR: Record<FileId, number> = { src: 1, out: 2 };

const CAT = ['.#........#.', '.##......##.', '.###....###.', '.##########.', '############', '###.####.###', '###.####.###', '############', '#####..#####', '.####..####.', '..########..', '............'];
const FISH = ['............', '............', '....####....', '..########.#', '.##.########', '############', '############', '.###########', '..########.#', '....####....', '............', '............'];

/** 64 KB as they look. The cat comes in a row at a time, once the answer is back. */
function Picture({ of, size = 48 }: { of?: Stuff | null; size?: number }) {
    const rows = of === 'cat' ? 12 : of === 'half' ? 6 : 0;
    const still = reducedMotion();
    const dots = (map: string[], y: number) => [...map[y]].map((c, x) => c === '#' && <rect key={x} x={x} y={y} width={1} height={1} />);
    return (
        <svg viewBox="0 0 12 12" width={size} height={size} className="flex-none" shapeRendering="crispEdges" aria-hidden="true">
            {CAT.map((_, y) => (
                <g key={y} style={{ ...ink(COLOUR.src), fill: 'var(--c)', opacity: y < rows ? 1 : 0, transition: y < rows && !still ? `opacity 160ms ${240 + y * 35}ms` : 'none' }}>
                    {dots(CAT, y)}
                </g>
            ))}
            {of === 'old' && <g style={{ ...ink(COLOUR.out), fill: 'var(--c)' }}>{FISH.map((_, y) => <g key={y}>{dots(FISH, y)}</g>)}</g>}
            {of === 'zero' && (
                <g fill="var(--text-muted)" fontSize="3" textAnchor="middle" fontFamily="var(--font-mono)">
                    {[0, 1, 2, 3].map(y => [0, 1, 2, 3].map(x => <text key={`${x}${y}`} x={1.5 + x * 3} y={2.6 + y * 3}>0</text>))}
                </g>
            )}
        </svg>
    );
}

const Mine = ({ name, children }: { name: string; children?: ReactNode }) => (
    <div className="flex min-h-6 items-center gap-3">
        <dt className="w-10 flex-none text-xs text-[var(--text-muted)]">{name}</dt>
        <dd className="flex min-w-0 flex-wrap gap-x-2.5 text-xs font-medium">{children}</dd>
    </div>
);

export default function CopyFile() {
    const [disk, setDisk] = useState<Disk>('plain');
    const [s, setS] = useState(() => start('plain'));
    /** Half of a call: what to do, or what to do it to. */
    const [verb, setVerb] = useState<Verb | null>(null);
    const [thing, setThing] = useState<Thing | null>(null);
    const from = useRef<Thing | null>(null);
    const kernel = useRef<HTMLDivElement>(null);
    const back = useRef<HTMLSpanElement>(null);
    const over = s.exit !== null;
    const last = s.calls[s.calls.length - 1];
    useGoal(0, clean(s));
    useGoal(1, s.disk === 'same' && s.exit === 0 && copied(s));
    useGoal(2, owned(s));

    const again = (next = disk) => {
        from.current = null;
        setDisk(next);
        setS(start(next));
        setVerb(null);
        setThing(null);
    };
    const go = (v: Verb, on: Thing | null) => {
        from.current = on;
        setS(call(s, v, on));
        setVerb(null);
        setThing(null);
    };
    const pickVerb = (v: Verb) => {
        if (thing && FITS[v].includes(thing)) go(v, thing);
        else if (FITS[v].length < 2) go(v, FITS[v][0] ?? null);
        else {
            setThing(null);
            setVerb(verb === v ? null : v);
        }
    };
    const pickThing = (t: Thing) => {
        const can = VERBS.filter(v => FITS[v.id].includes(t));
        if (verb && FITS[verb].includes(t)) go(verb, t);
        else if (can.length === 1) go(can[0].id, t);
        else setThing(thing === t ? null : t);
    };
    const d = useDrag({
        can: () => !over,
        tap: v => pickVerb(v as Verb),
        drop: (v, place) => {
            const fits = FITS[v as Verb];
            if (fits.length < 2) go(v as Verb, fits[0] ?? null);
            else if (fits.includes(place as Thing)) go(v as Verb, place as Thing);
        },
    });
    const holding = (d.held as Verb | null) ?? verb;

    // What the kernel gives back comes out from the thing that was asked about.
    useLayoutEffect(() => {
        const at = from.current && kernel.current?.querySelector(`[data-drop="${from.current}"]`);
        if (!at || !back.current || reducedMotion()) return;
        const [a, b] = [at.getBoundingClientRect(), back.current.getBoundingClientRect()];
        back.current.animate([{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(0.22, 0.8, 0.24, 1)' });
    }, [s.calls.length]);

    // Pressed twice in haste is one call, not two.
    const place = (t: Thing, className: string, says: string, inside: ReactNode) => (
        <button
            type="button"
            data-drop={t}
            className={`thing ${over ? '!opacity-100' : 'disabled:!opacity-55'} ${className}`}
            data-on={thing === t || (d.over === t && !!holding && FITS[holding].includes(t)) || undefined}
            aria-pressed={thing === t}
            aria-label={says}
            disabled={over || (!!holding && !FITS[holding].includes(t))}
            onClick={() => pickThing(t)}
        >
            {inside}
        </button>
    );
    const head = 'text-xs text-[var(--text-muted)]';
    return (
        <>
            <div className="flex items-center justify-between gap-2">
                <Segmented
                    aria-label="磁盘"
                    options={[
                        { id: 'plain', label: '正常' },
                        { id: 'same', label: '有同名' },
                        { id: 'full', label: '将写满' },
                    ]}
                    value={disk}
                    onChange={again}
                />
                <button type="button" className={`${over ? 'btn-primary' : 'btn-secondary'} btn-sm`} disabled={!s.calls.length} onClick={() => again()}>
                    重置
                </button>
            </div>
            <div {...d.on} onClickCapture={e => e.detail > 1 && e.stopPropagation()} className="grid gap-3 @min-[30rem]:grid-cols-2 @min-[30rem]:gap-4">
                <div className="grid content-between gap-3">
                    <div>
                        <p className="mb-1.5 flex items-baseline justify-between text-sm">
                            <span className="font-semibold">用户程序</span>
                            <span className={head}>用户态</span>
                        </p>
                        <div className="flex items-center justify-between gap-3">
                            <dl className="min-w-0">
                                <Mine name="文件名">{s.names ? FILES.map(f => <span key={f} style={ink(COLOUR[f])} className="text-[var(--c-ink)]">{NAME[f]}</span>) : '–'}</Mine>
                                <Mine name="文件号">{FILES.some(f => s.files[f].open) ? FILES.map(f => s.files[f].open && <span key={f} style={ink(COLOUR[f])} className="text-[var(--c-ink)] tabular-nums">{s.files[f].open.fd}</span>) : '–'}</Mine>
                                <Mine name="返回">
                                    <span ref={back} className="relative z-10" style={{ color: last?.failed ? 'var(--danger)' : undefined }}>
                                        {last?.ret || '–'}
                                    </span>
                                </Mine>
                            </dl>
                            <div className="grid flex-none justify-items-center gap-1">
                                <span className="rounded-[8px] border border-[var(--border)] p-1">
                                    <Picture of={s.buf} />
                                </span>
                                <span className={head}>缓冲区</span>
                            </div>
                        </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2" role="group" aria-label="系统调用">
                        {VERBS.map(v => (
                            <button key={v.id} type="button" data-drag={v.id} className="thing flex touch-none items-center disabled:!opacity-55 justify-center gap-1.5 !px-1 whitespace-nowrap @min-[30rem]:!min-h-12 @min-[30rem]:flex-col @min-[30rem]:!gap-0" data-on={verb === v.id || undefined} aria-pressed={verb === v.id} disabled={over || (!!thing && !FITS[v.id].includes(thing))}>
                                <span className="font-mono text-xs">{v.code}</span>
                                <span className={head}>{v.name}</span>
                            </button>
                        ))}
                    </div>
                </div>
                <div ref={kernel} data-drop="kernel" className="rounded-[12px] bg-[var(--surface-muted)] p-3">
                    <p className="mb-2 flex items-baseline justify-between text-sm">
                        <span className="font-semibold">内核</span>
                        <span className={head}>
                            内核态，已进入 <Odometer value={s.calls.length} decimals={0} places={String(s.calls.length).length} /> 次
                        </span>
                    </p>
                    <div className="grid grid-cols-6 gap-2">
                        {place('screen', 'col-span-6 grid !min-h-[3.25rem] content-start', `屏幕：${s.told ? WORDS[s.told] : '没有内容'}`, <><span className={head}>屏幕</span><span className="text-xs">{s.told && WORDS[s.told]}</span></>)}
                        {place('keys', 'col-span-4 grid !min-h-[3.25rem] content-start', `键盘：${s.typed === 'names' ? FILES.map(f => NAME[f]).join('，') : s.typed ? '回车' : '没有输入'}`, <><span className={head}>键盘</span><span className="text-xs">{s.typed === 'names' ? FILES.map(f => NAME[f]).join('，') : s.typed && '回车'}</span></>)}
                        {place('memory', 'col-span-2 grid !min-h-[3.25rem] content-start !px-2.5', `内存，剩余 ${s.memory} KB`, <><span className={head}>剩余内存</span><span className="text-xs whitespace-nowrap tabular-nums">{s.memory} KB</span></>)}
                        {FILES.map(f => {
                            const x = s.files[f];
                            return (
                                <div key={f} className="col-span-3 grid">
                                    {place(
                                        f,
                                        'flex !min-h-[7rem] flex-col justify-between !px-2.5',
                                        `${NAME[f]}，${x.holds ? `${sizeOf(x)} KB` : '该文件不存在'}${x.open ? '，已打开' : ''}`,
                                        <>
                                            <span className="text-xs font-medium text-[var(--c-ink)]" style={ink(COLOUR[f])}>{NAME[f]}</span>
                                            <Picture of={x.holds?.[0]} />
                                            <span className={`${head} flex justify-between whitespace-nowrap tabular-nums`}>
                                                <span>{x.holds ? `${sizeOf(x)} KB` : '不存在'}</span>
                                                {x.open && <span className="text-[var(--text)]">打开 {x.open.fd}</span>}
                                            </span>
                                        </>,
                                    )}
                                </div>
                            );
                        })}
                    </div>
                    <p className={`${head} mt-2 tabular-nums`}>磁盘剩余 {s.room} KB</p>
                </div>
            </div>
            <div className="min-h-[5.5rem] @min-[30rem]:min-h-[2.75rem]">
                <Note lines={1} tone={last?.bad ? 'bad' : clean(s) || owned(s) ? 'good' : undefined}>
                    {last?.says ?? '用户刚刚启动了程序，程序尚未得知要复制哪个文件。'}
                </Note>
            </div>
            <Log
                rows={5}
                lines={s.calls.map((c, i) => (
                    <span className="flex justify-between gap-3 font-mono tabular-nums" style={{ color: c.bad ? 'var(--danger)' : undefined }}>
                        <span>{`${i + 1}  ${c.text}`}</span>
                        <span>{c.ret}</span>
                    </span>
                ))}
            />
        </>
    );
}
