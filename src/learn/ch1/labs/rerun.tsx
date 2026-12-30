import { useState } from 'react';
import { Note, Odometer, Segmented, Stats, Toggle, ink, reducedMotion, useGoal, useTicker } from '../../kit';
import { WORK, nextSeed, race, xAfter, type Race } from './rerun.sim';

/* A guess is what sets it off. Who is first can't be told beforehand, however
   often it's run; what comes out in x can, once one waits for the other. */

const WHO = [
    { name: 'A', for: '键盘', k: 1 },
    { name: 'B', for: '打印机', k: 2 },
    { name: 'C', for: '网卡', k: 3 },
];
const PAIR = [
    { name: '甲', for: '键盘', k: 4, code: 'x = x + 1' },
    { name: '乙', for: '打印机', k: 6, code: 'x = x * 2' },
];
/** Each value of x has a colour too, like whoever is first. */
const VALUE: Record<number, number> = { 3: 8, 4: 10 };
const KEPT = 8;

type Page = 'who' | 'x';
interface Run {
    page: Page;
    sync: boolean;
    guess: number;
    race: Race;
    /** Who was first, or what x was. */
    came: number;
}

/** How it came out, and what made it so. */
function told({ page, sync, guess, race: r, came }: Run, all: readonly Run[]): string {
    if (page === 'who') {
        if (all.length >= 5) return `读者预测了 ${all.length} 次，其中 ${all.filter(x => x.guess === x.came).length} 次正确。进程每次等待设备的时间长短不定，因此最先完成的进程不可预知。`;
        const last = r.order[2];
        return `进程 ${WHO[came].name} 最先完成，读者的预测${guess === came ? '正确' : '有误'}。进程 ${WHO[last].name} 等待${WHO[last].for}共用 ${r.stops[last][0].ms + r.stops[last][1].ms} ms，它最后完成。`;
    }
    if (sync) return r.held ? `乙先执行到乘法，但它必须等待甲完成加法，共等待 ${r.held} ms。进程推进的速度不可预知，但 x 的结果始终是 4。` : '甲先完成加法，x 变为 2；乙再执行乘法，x 变为 4。即使乙先执行到乘法，它也必须等待甲。';
    const both = new Set(all.map(x => x.came)).size > 1 ? '程序没有任何改动，几次运行的结果却不相同。' : '';
    return `${came === 4 ? '甲先执行加法，x 由 1 变为 2；乙再执行乘法，x 变为 4。' : '乙先执行乘法，x 由 1 变为 2；甲再执行加法，x 变为 3。'}${both}`;
}

/** One line of what has come out so far, the newest last. */
function Past({ name, all, dim }: { name: string; all: { text: string; k: number; hit?: boolean }[]; dim?: boolean }) {
    const kept = all.slice(-KEPT);
    return (
        <div className="grid grid-cols-[3rem_repeat(8,minmax(0,1fr))] items-center gap-1">
            <span className={`text-xs ${dim ? 'text-[var(--text-muted)]' : ''}`}>{name}</span>
            {Array.from({ length: KEPT }, (_, i) => (
                <span
                    key={i}
                    className="grid h-7 place-items-center rounded-[8px] text-xs font-semibold tabular-nums"
                    style={{
                        ...ink(kept[i]?.k),
                        color: 'var(--c-ink)',
                        background: kept[i] ? 'color-mix(in oklab, var(--c) 16%, var(--bg))' : 'var(--surface-muted)',
                        boxShadow: kept[i]?.hit ? 'inset 0 0 0 1.5px var(--c-ink)' : undefined,
                    }}
                >
                    {kept[i]?.text}
                </span>
            ))}
        </div>
    );
}

export default function Rerun() {
    const [first] = useState(() => 1 + Math.floor(Math.random() * 1e6));
    const [page, setPage] = useState<Page>('who');
    const [sync, setSync] = useState(false);
    /** Every run, the one still going last. */
    const [runs, setRuns] = useState<Run[]>([]);
    const [now, setNow] = useState(0);
    const last = runs[runs.length - 1];
    const busy = !!last && now < last.race.end;
    useTicker(busy, 26, () => setNow(t => t + 1));

    const over = busy ? runs.slice(0, -1) : runs;
    const who = over.filter(r => r.page === 'who');
    const xs = over.filter(r => r.page === 'x');
    const loose = xs.filter(r => !r.sync);
    const tied = xs.filter(r => r.sync);
    const mine = page === 'who' ? who : sync ? tied : loose;
    useGoal(0, who.length >= 5);
    useGoal(1, loose.some(r => r.came === 3) && loose.some(r => r.came === 4));
    useGoal(2, xs.length >= 3 && xs.slice(-3).every(r => r.sync));

    /** A run nobody stays to watch doesn't count. */
    const turn = (to: Page, tie: boolean) => {
        setRuns(over);
        setPage(to);
        setSync(tie);
        setNow(over.length ? over[over.length - 1].race.end : 0);
    };
    const go = (guess: number) => {
        // One to each run, and none twice: nextSeed may have gone some way on.
        const seed = first + runs.length * 100;
        const r = page === 'who' ? race(3, seed) : race(2, sync ? seed : nextSeed(seed, loose.map(x => x.came)), sync);
        setRuns([...runs, { page, sync: page === 'x' && sync, guess, race: r, came: page === 'who' ? r.order[0] : xAfter(r.order) }]);
        setNow(reducedMotion() ? r.end : 0);
    };

    const recent = busy ? undefined : mine[mine.length - 1];
    const here = busy ? last : recent;
    const t = busy ? now : (here?.race.end ?? 0);
    const runners = page === 'who' ? WHO : PAIR;
    const x = here && page === 'x' ? xAfter(here.race.order.filter(i => here.race.ends[i] <= t)) : 1;
    const answers = page === 'who' ? WHO.map((w, i) => ({ id: i, text: `${w.name} 最先`, k: w.k })) : [3, 4].map(v => ({ id: v, text: `x = ${v}`, k: VALUE[v] }));
    const value = (r: Run) => ({ text: String(r.came), k: VALUE[r.came], hit: r.guess === r.came });
    return (
        <>
            <div className="flex min-h-9 items-center justify-between gap-3">
                <Segmented
                    aria-label="预测的对象"
                    options={[
                        { id: 'who', label: '最先完成' },
                        { id: 'x', label: 'x 的值' },
                    ]}
                    value={page}
                    onChange={id => turn(id, sync)}
                />
                {page === 'x' && <Toggle name="同步" on={sync} onChange={on => turn('x', on)} />}
            </div>
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${answers.length}, minmax(0, 1fr))` }}>
                {answers.map(w => (
                    <button
                        key={w.id}
                        type="button"
                        className="h-11 rounded-[12px] border text-[0.9375rem] font-semibold text-[var(--c-ink)] tabular-nums transition-colors duration-150"
                        style={{
                            ...ink(w.k),
                            borderColor: busy && last.guess !== w.id ? 'var(--border)' : 'color-mix(in oklch, var(--c) 55%, transparent)',
                            background: busy && last.guess === w.id ? 'color-mix(in oklab, var(--c) 18%, var(--bg))' : undefined,
                        }}
                        aria-pressed={busy && last.guess === w.id}
                        disabled={busy}
                        onClick={() => go(w.id)}
                    >
                        {w.text}
                    </button>
                ))}
            </div>
            <div className="grid h-[174px] grid-cols-[minmax(0,1fr)_3.5rem] gap-3">
                <div className="relative grid border-r-[1.5px] border-[var(--text)]">
                    {runners.map((w, i) => {
                        const f = here?.race.frames[t];
                        const part = (f?.did[i] ?? 0) / WORK;
                        const at = (p: number) => `calc(${p} * (100% - 2rem))`;
                        return (
                            <div key={w.name} className="relative" style={ink(w.k)}>
                                <div className="absolute inset-x-0 top-1/2">
                                    {here?.race.stops[i].map(s => {
                                        if ((f?.did[i] ?? 0) < s.at) return null;
                                        const since = here.race.frames.findIndex(g => g.did[i] >= s.at);
                                        return (
                                            <span key={s.at} className="absolute bottom-3.5 -translate-x-1/2 text-xs whitespace-nowrap text-[var(--text-muted)] tabular-nums" style={{ left: `calc(${at(s.at / WORK)} + 1rem)` }}>
                                                等{w.for} {Math.min(s.ms, t - since)}
                                            </span>
                                        );
                                    })}
                                    <span className="absolute -top-px left-0 h-[3px] bg-[var(--c)]" style={{ width: at(part), transition: 'width 60ms linear' }} />
                                    <span
                                        className="absolute -top-3.5 grid h-7 w-8 place-items-center rounded-[8px] text-xs font-semibold text-[var(--c-ink)]"
                                        style={{ left: at(part), background: 'color-mix(in oklab, var(--c) 22%, var(--bg))', transition: 'left 60ms linear' }}
                                    >
                                        {w.name}
                                    </span>
                                    {'code' in w && <code className="absolute top-4 left-0 font-mono text-xs">{(w as (typeof PAIR)[number]).code}</code>}
                                    {f?.state[i] === 'held' && <span className="absolute top-4 right-1 text-xs text-[var(--c-ink)]">等待甲</span>}
                                </div>
                            </div>
                        );
                    })}
                </div>
                {page === 'who' ? (
                    <div className="grid">
                        {WHO.map((w, i) => {
                            const place = here && here.race.ends[i] <= t ? here.race.order.indexOf(i) + 1 : 0;
                            return (
                                <p key={w.name} className="self-center text-xs text-[var(--text-muted)] tabular-nums" style={ink(w.k)}>
                                    {place > 0 && (
                                        <>
                                            <span className="block text-sm font-semibold text-[var(--c-ink)]">第 {place}</span>
                                            {here!.race.ends[i]} ms
                                        </>
                                    )}
                                </p>
                            );
                        })}
                    </div>
                ) : (
                    <div className="grid content-center justify-items-center gap-1">
                        <span className="font-mono text-sm">x</span>
                        <span className="font-display text-[2.5rem] leading-none font-light tabular-nums">
                            <Odometer value={x} decimals={0} places={1} />
                        </span>
                    </div>
                )}
            </div>
            <Note lines={3} tone={recent && recent.guess === recent.came ? 'good' : undefined}>
                {recent && told(recent, mine)}
            </Note>
            <div className="grid gap-1.5">
                {page === 'who' ? (
                    <>
                        <Past name="预测" all={who.map(r => ({ text: WHO[r.guess].name, k: WHO[r.guess].k }))} />
                        <Past name="实际" all={who.map(r => ({ text: WHO[r.came].name, k: WHO[r.came].k, hit: r.guess === r.came }))} />
                    </>
                ) : (
                    <>
                        <Past name="无同步" dim={sync} all={loose.map(value)} />
                        <Past name="有同步" dim={!sync} all={tied.map(value)} />
                    </>
                )}
            </div>
            <Stats
                cols={2}
                items={[
                    { name: '已执行', value: mine.length, unit: '次' },
                    { name: '预测正确', value: mine.filter(r => r.guess === r.came).length, unit: '次' },
                ]}
            />
        </>
    );
}
