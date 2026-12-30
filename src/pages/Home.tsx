import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { CHAPTERS, QUESTIONS } from '../data';
import type { Chapter } from '../data/types';
import { DangerAsk } from '../components/DangerAsk';
import { DrawnDoodle } from '../components/DrawnDoodle';
import { ChevronRight } from '../components/icons';
import { Link } from '../components/Link';
import { Odometer } from '../components/Odometer';
import PageHeader, { WIDE_COLUMN } from '../components/PageHeader';
import { colorOfChapter } from '../components/QuestionRow';
import { RollText } from '../components/RollText';
import Segmented from '../components/Segmented';
import { rowBleed, settingsSection } from '../components/SettingsListItem';
import { StackedBars, type Bucket } from '../components/StackedBars';
import Tabs, { useSwitchAnimation } from '../components/Tabs';
import { go } from '../lib/router';
import { examScore, leaveExam, shuffle, startExam, startRun, useAnswers, useExams, type Answer } from '../lib/store';
import { reducedMotion } from '../lib/spring';
import { useTitle } from '../lib/title';
import { dayStart, dayText, spanText } from '../lib/words';
import { Wrong, redo } from './Lists';

/* The first page, laid out as the journal's is: tabs under the title, then
   a number, a column a day in the chapters' colours, and a card a chapter.
   The exams and the mistakes are its other tabs. */

const muted = 'text-[var(--text-muted)]';
type TabId = 'practice' | 'exam' | 'wrong';
const ORDER: readonly TabId[] = ['practice', 'exam', 'wrong'];
const NAMES: Record<TabId, string> = { practice: '练习', exam: '模拟考试', wrong: '错题' };

export function Home({ tab = 'practice' }: { tab?: TabId }) {
    const { last, done, wrong } = useAnswers();
    const enter = useSwitchAnimation(tab, ORDER);
    useTitle(tab === 'practice' ? undefined : NAMES[tab]);
    const tabs = useMemo(() => ORDER.map(id => ({ id, label: id === 'wrong' && wrong.length ? <Counted name={NAMES.wrong} n={wrong.length} /> : NAMES[id] })), [wrong.length]);
    // From after the latest one done, round to the start: the next not done yet.
    const next = useMemo(() => {
        const latest = [...last.values()].reduce<Answer | null>((a, b) => (!a || b.at > a.at || (b.at === a.at && b.n > a.n) ? b : a), null)?.n ?? 0;
        return [...QUESTIONS.slice(latest), ...QUESTIONS.slice(0, latest)].find(q => !last.has(q.n));
    }, [last]);

    return (
        <>
            <PageHeader
                title="习题"
                columnClassName={WIDE_COLUMN}
                actions={
                    tab === 'wrong' && wrong.length > 0 ? (
                        <button type="button" className="btn-primary btn-sm me-2" onClick={() => redo(wrong)}>
                            全部重做
                        </button>
                    ) : (
                        done > 0 &&
                        next && (
                            <Link to={{ page: 'question', n: next.n, within: 'chapter' }} className="btn-primary btn-sm me-2 no-underline">
                                继续第 {next.n} 题
                            </Link>
                        )
                    )
                }
            />
            <div className={`${WIDE_COLUMN} pb-10`}>
                <Tabs tabs={tabs} value={tab} onChange={id => go({ page: 'home', tab: id === 'practice' ? undefined : id }, { replace: true })} className="mb-6" />
                <div key={tab} className={enter}>
                    {tab === 'exam' ? <ExamTab /> : tab === 'wrong' ? <Wrong next={next?.n} /> : <Practice />}
                </div>
            </div>
        </>
    );
}

/** A tab's name with how many are in it. */
const Counted = ({ name, n }: { name: string; n: number }) => (
    <>
        {name} <span className={`font-normal tabular-nums ${muted}`}>{n}</span>
    </>
);

/* ── practice ── */

type Range = '7' | '30';
const RANGES = [
    { id: '7', label: '7 天' },
    { id: '30', label: '30 天' },
] as const;

function bucketsOf(log: Answer[], range: Range, now: number): Bucket[] {
    const spans: { start: number; end: number; label: string; span: string }[] = [];
    const d = new Date(dayStart(now));
    for (let k = Number(range) - 1; k >= 0; k--) {
        const a = new Date(d.getFullYear(), d.getMonth(), d.getDate() - k);
        spans.push({ start: +a, end: +new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1), label: String(a.getDate()), span: `${a.getMonth() + 1} 月 ${a.getDate()} 日` });
    }
    return spans.map(({ start, end, label, span }) => {
        const inIt = log.filter(a => a.at >= start && a.at < end);
        const counts = CHAPTERS.map(c => ({ key: String(c.id), n: inIt.filter(a => c.questions.some(q => q.n === a.n)).length, color: colorOfChapter(c.id) })).filter(c => c.n);
        return { label, span, total: inIt.length, counts, parts: counts.map(c => ({ key: c.key, value: c.n, color: c.color })) };
    });
}

function Practice() {
    const { log, last, done, right, wrong } = useAnswers();
    const [range, setRange] = useState<Range>('7');
    const [read, setRead] = useState<number | null>(null);
    const today = dayStart(Date.now());
    const buckets = useMemo(() => bucketsOf(log, range, today), [log, range, today]);
    const b = read === null ? null : buckets[read];
    const total = buckets.reduce((sum, x) => sum + x.total, 0);
    const count = b ? b.total : total;
    const was = useRef(count);
    const dir = count >= was.current ? 1 : -1;
    useEffect(() => {
        was.current = count;
    });

    const random = () => {
        // Twenty at random: ones not done yet first, then ones got wrong.
        const rank = (n: number) => (!last.has(n) ? 0 : wrong.includes(n) ? 1 : 2);
        const ids = shuffle(QUESTIONS.map(q => q.n)).sort((x, y) => rank(x) - rank(y)).slice(0, 20);
        startRun('random', '随机练习', ids);
        // With the answer sheet in sight (quiz.css: two columns), their dots
        // leave the cards and become it.
        const beside = window.matchMedia('(min-width: 1024px)').matches;
        go({ page: 'question', n: ids[0], within: 'run' }, beside ? { move: 'deal', deal: ids } : {});
    };
    const cards = useRef<HTMLDivElement>(null);
    useTimeSlices(cards, done === 0);

    return (
        <>
            {done === 0 ? (
                <div className="flex flex-col items-center pt-8 pb-12 text-center">
                    <DrawnDoodle name="notebook" />
                    <p className="mt-5 text-sm font-semibold">{QUESTIONS.length} 道题，每道题都附有解析</p>
                    <div className="mt-6 flex gap-2">
                        <Link to={{ page: 'question', n: 1, within: 'chapter' }} className="btn-primary no-underline">
                            从第 1 题开始
                        </Link>
                        <button type="button" className="btn-secondary" onClick={random}>
                            随机 20 题
                        </button>
                    </div>
                </div>
            ) : (
                <section className="mb-9">
                    <div className="mb-1 flex items-center justify-between gap-3">
                        <h2 className="group-heading">做题</h2>
                        <Segmented
                            aria-label="时间范围"
                            options={RANGES}
                            value={range}
                            onChange={v => {
                                setRead(null);
                                setRange(v);
                            }}
                        />
                    </div>
                    <p className="flex items-baseline gap-2" aria-live="polite">
                        <span className="font-display font-light text-[2.5rem] leading-none tracking-[-0.03em] tabular-nums text-[var(--text)]">
                            <Odometer value={count} decimals={0} places={String(count).length} bounce />
                        </span>
                        <RollText dir={dir} className={`text-sm transition-colors duration-300 ${b ? 'text-[var(--text)]' : muted}`} text={b ? `题，${b.span}` : `题，最近 ${range} 天`} />
                    </p>
                    <div className="mt-5">
                        <StackedBars buckets={buckets} names={k => CHAPTERS[Number(k) - 1].name} count={n => `${n} 题`} onRead={setRead} />
                    </div>
                    <div className={`mt-5 ${settingsSection}`}>
                        <Fact label="已做" value={`${done} / ${QUESTIONS.length} 题`} />
                        <Fact label="正确率" value={`${Math.round((right / done) * 100)}%`} />
                        <button type="button" className={`${row} ${rowBleed}`} onClick={random}>
                            <span className="text-sm">随机 20 题</span>
                            <span className={`flex items-center gap-1 text-sm ${muted}`}>
                                未做的题目优先入选
                                <ChevronRight size={18} className="opacity-70" />
                            </span>
                        </button>
                    </div>
                </section>
            )}

            <section className="@container">
                <h2 className="group-heading mb-2">章节</h2>
                <div ref={cards} className="grid grid-cols-2 gap-2 @min-[48rem]:grid-cols-3">
                    {CHAPTERS.map(c => (
                        <ChapterCard key={c.id} c={c} last={last} n={b ? (b.counts.find(x => x.key === String(c.id))?.n ?? 0) : null} />
                    ))}
                </div>
            </section>
        </>
    );
}

/** Before anything's been answered, the cards take turns as processes do: one
 *  light, a time slice to each chapter, round and round, a question further
 *  each time. */
function useTimeSlices(cards: RefObject<HTMLDivElement | null>, on: boolean) {
    useEffect(() => {
        if (!on || !cards.current || reducedMotion()) return;
        const lanes = [...cards.current.querySelectorAll('.q-dots')].map(l => [...l.children]);
        const most = Math.max(...lanes.map(l => l.length));
        const order = Array.from({ length: most }, (_, k) => lanes.flatMap(l => l[k] ?? [])).flat();
        let at = 0;
        let timer = 0;
        const slice = () => {
            if (!document.hidden) order[at++ % order.length].animate([{ backgroundColor: 'var(--c)' }, { backgroundColor: 'var(--c)', offset: 0.2 }, { backgroundColor: 'var(--chart-grid)' }], { duration: 1500, easing: 'ease-out' });
            timer = window.setTimeout(slice, 340);
        };
        // Once the drawing above has been drawn.
        timer = window.setTimeout(slice, 1700);
        return () => clearTimeout(timer);
    }, [on, cards]);
}

const row = 'w-full min-h-14 flex items-center justify-between gap-4 py-3.5 text-start';
const Fact = ({ label, value }: { label: string; value: string }) => (
    <div className={row}>
        <span className="text-sm">{label}</span>
        <span className={`text-sm tabular-nums ${muted}`}>{value}</span>
    </div>
);

/** A chapter's card: its name, how much of it
 *  is done as a number, and a dot a question. `n`, while a column of the chart
 *  is read, is how many of its questions were done then. */
function ChapterCard({ c, last, n }: { c: Chapter; last: Map<number, Answer>; n: number | null }) {
    const done = c.questions.filter(q => last.has(q.n));
    const right = done.filter(q => last.get(q.n)!.ok).length;
    const shown = n ?? done.length;
    const quiet = n === 0;
    return (
        <Link to={{ page: 'chapter', id: c.id }} className="flex min-w-0 flex-col rounded-[14px] bg-[var(--surface-muted)] p-3.5 no-underline" style={{ '--c': colorOfChapter(c.id) } as React.CSSProperties}>
            <span className={`truncate text-sm font-medium transition-colors duration-300 ${quiet ? muted : 'text-[var(--text)]'}`}>{c.name}</span>
            <span className={`mt-0.5 line-clamp-2 min-h-8 text-xs @min-[48rem]:min-h-0 ${muted}`}>{c.about}</span>
            <span className="mt-2.5 mb-3 flex h-[34px] items-center justify-between gap-2">
                <span className={`flex items-baseline gap-1.5 transition-colors duration-300 ${shown ? 'text-[var(--text)]' : muted}`}>
                    <span className="font-display font-light text-[2rem] leading-none tracking-[-0.03em] tabular-nums">
                        <Odometer value={shown} decimals={0} places={String(shown).length} bounce />
                    </span>
                    <span className={`text-xs ${muted}`}>{n === null ? `/ ${c.questions.length} 题` : '题'}</span>
                </span>
                {done.length > 0 && <Ring pct={Math.round((right / done.length) * 100)} />}
            </span>
            <span className="q-dots mt-auto" aria-hidden="true">
                {c.questions.map(q => {
                    const a = last.get(q.n);
                    return <i key={q.n} data-q={q.n} data-state={a ? (a.ok ? 'right' : 'wrong') : undefined} />;
                })}
            </span>
        </Link>
    );
}

/** How many were right, as the journal draws tolerance: a ring with the percent in it. */
function Ring({ pct }: { pct: number }) {
    const size = 34;
    const r = size / 2 - 2.5;
    const c = 2 * Math.PI * r;
    return (
        <span className="relative inline-flex shrink-0 items-center justify-center text-[10px] font-medium tabular-nums text-[var(--text)]" style={{ width: size, height: size }} title="正确率">
            <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden="true">
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--chart-grid)" strokeWidth="3" />
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--c)" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(c * pct) / 100} ${c}`} opacity={pct ? 1 : 0} className="transition-[stroke-dasharray] duration-500" />
            </svg>
            <span className="relative">
                <Odometer value={pct} decimals={0} places={String(pct).length} bounce />
            </span>
        </span>
    );
}

/* ── the mock exam ── */

const SIZES = [
    { id: '20', label: '20 题' },
    { id: '40', label: '40 题' },
    { id: '80', label: '80 题' },
] as const;

function ExamTab() {
    const { sitting, past } = useExams();
    const [size, setSize] = useState<(typeof SIZES)[number]['id']>('20');
    const [asking, setAsking] = useState(false);
    const start = () => {
        startExam(Number(size), CHAPTERS.map(c => c.questions.map(q => q.n)));
    };
    // Begun on this page, it opens on its first question.
    const began = useRef(false);
    useEffect(() => {
        if (!began.current || !sitting) return;
        began.current = false;
        go({ page: 'question', n: sitting.ids[0], within: 'exam' });
    }, [sitting]);
    const filled = sitting ? sitting.ids.filter(n => sitting.picks[n]).length : 0;

    return (
        <>
            {sitting ? (
                <section>
                    <h2 className="group-heading mb-1">尚未交卷的模拟考试</h2>
                    <div className={settingsSection}>
                        <Fact label="开始" value={dayText(sitting.at)} />
                        <Fact label="已做" value={`${filled} / ${sitting.ids.length} 题`} />
                    </div>
                    {asking ? (
                        <DangerAsk
                            className="mt-4"
                            title="是否放弃这场模拟考试？"
                            message="系统不会保留已经选择的答案。"
                            action="放弃"
                            onKeep={() => setAsking(false)}
                            onConfirm={() => {
                                leaveExam();
                                setAsking(false);
                            }}
                        />
                    ) : (
                        <div className="mt-4 flex gap-2">
                            <Link to={{ page: 'question', n: sitting.ids.find(n => !sitting.picks[n]) ?? sitting.ids[0], within: 'exam' }} className="btn-primary no-underline">
                                继续作答
                            </Link>
                            <button type="button" className="btn-secondary" onClick={() => setAsking(true)}>
                                放弃
                            </button>
                        </div>
                    )}
                </section>
            ) : (
                <div className="flex flex-col items-center pt-4 pb-4 text-center">
                    <DrawnDoodle name="report" />
                    <p className="mt-5 text-sm font-semibold">模拟考试</p>
                    <p className={`mt-1 max-w-xs text-sm ${muted}`}>系统按照各章题目的比例随机抽取试题。考生交卷之后，系统才显示答案和解析。</p>
                    <Segmented aria-label="题数" options={SIZES} value={size} onChange={setSize} className="mt-5 justify-center" />
                    <button
                        type="button"
                        className="btn-primary mt-5"
                        onClick={() => {
                            began.current = true;
                            start();
                        }}
                    >
                        开始
                    </button>
                </div>
            )}

            {past.length > 0 && (
                <section className="mt-9">
                    <h2 className="group-heading mb-1">已完成的模拟考试</h2>
                    <div className={settingsSection}>
                        {past.map(e => (
                            <button key={e.at} type="button" className={`${row} ${rowBleed}`} onClick={() => go({ page: 'result', at: e.at })}>
                                <span>
                                    <span className="block text-sm">{dayText(e.at)}</span>
                                    <span className={`mt-0.5 block text-xs ${muted}`}>用时 {spanText(e.end! - e.at)}</span>
                                </span>
                                <span className={`flex items-center gap-1 text-sm tabular-nums ${muted}`}>
                                    {examScore(e)} / {e.ids.length}
                                    <ChevronRight size={18} className="opacity-70" />
                                </span>
                            </button>
                        ))}
                    </div>
                </section>
            )}
        </>
    );
}

