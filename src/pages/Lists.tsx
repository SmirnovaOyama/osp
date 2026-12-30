import { useEffect, useState } from 'react';
import { CHAPTERS, QUESTIONS, chapter, question } from '../data';
import type { Question } from '../data/types';
import type { DoodleName } from '../components/Doodle';
import { DrawnDoodle } from '../components/DrawnDoodle';
import { Link } from '../components/Link';
import { Odometer } from '../components/Odometer';
import PageHeader, { PAGE_COLUMN } from '../components/PageHeader';
import { QuestionRow, inkOfChapter } from '../components/QuestionRow';
import { settingsSection } from '../components/SettingsListItem';
import { Sheet } from '../components/Sheet';
import { back, backOr, go, type Route } from '../lib/router';
import { startRun, useAnswers, useExams, useSaved, examScore, type Exam, type RunKind } from '../lib/store';
import { reducedMotion } from '../lib/spring';
import { useTitle } from '../lib/title';
import { dayText, spanText } from '../lib/words';

/* The pages that are lists of questions: a chapter, a topic, the saved ones,
   and an exam handed in; and the mistakes, a tab of the first page. */

const muted = 'text-[var(--text-muted)]';
const solid = 'btn-primary btn-sm me-2 no-underline';

export function ChapterPage({ id }: { id: number }) {
    const c = chapter(id);
    const { last } = useAnswers();
    useTitle(c?.name ?? '章节');
    useEffect(() => {
        if (!c) go({ page: 'home' }, { replace: true });
    }, [c]);
    if (!c) return null;
    const open = (n: number) => go({ page: 'question', n, within: 'chapter' });
    const todo = c.questions.find(q => !last.has(q.n));
    const done = c.questions.filter(q => last.has(q.n)).length;
    return (
        <>
            <PageHeader
                title={c.name}
                onBack={() => back()}
                subtitle={`第 ${c.id} 章，已做 ${done} / ${c.questions.length} 题`}
                actions={
                    todo && (
                        <button type="button" className={solid} onClick={() => open(todo.n)}>
                            {done ? `继续第 ${todo.n} 题` : '开始'}
                        </button>
                    )
                }
            />
            <div className={`${PAGE_COLUMN} pt-2 pb-8`}>
                <Sheet ids={c.questions.map(q => q.n)} state={n => (last.has(n) ? (last.get(n)!.ok ? 'right' : 'wrong') : undefined)} onGo={open} />
                <h2 className="group-heading mt-8 mb-1">题目</h2>
                <div className={settingsSection}>
                    {c.questions.map(q => (
                        <QuestionRow key={q.n} q={q} last={last.get(q.n)} onOpen={() => open(q.n)} />
                    ))}
                </div>
            </div>
        </>
    );
}

/** Opens a run at one of its questions. */
function openRun(kind: RunKind, title: string, ids: number[], n = ids[0]) {
    startRun(kind, title, ids);
    go({ page: 'question', n, within: 'run' });
}

function ByChapter({ ids, onOpen, showLast }: { ids: number[]; onOpen: (n: number) => void; showLast?: boolean }) {
    const { last } = useAnswers();
    return (
        <div className="space-y-8 pt-2">
            {CHAPTERS.map(c => {
                const mine = c.questions.filter(q => ids.includes(q.n));
                return (
                    mine.length > 0 && (
                        <section key={c.id}>
                            <h2 className="group-heading mb-1" style={{ color: inkOfChapter(c.id) }}>
                                {c.name}
                            </h2>
                            <div className={settingsSection}>
                                {mine.map(q => (
                                    <QuestionRow key={q.n} q={q} last={showLast ? last.get(q.n) : undefined} onOpen={() => onOpen(q.n)} />
                                ))}
                            </div>
                        </section>
                    )
                );
            })}
        </div>
    );
}

/** Journal's empty page: a drawing, a bold line and the one action. */
function Empty({ doodle, title, to, action, className = 'pt-20' }: { doodle: DoodleName; title: string; to: Route; action: string; className?: string }) {
    return (
        <div className={`flex flex-col items-center pb-8 text-center ${className}`}>
            <DrawnDoodle name={doodle} />
            <p className="mt-5 text-sm font-semibold">{title}</p>
            <Link to={to} move={to.page === 'home' ? 'none' : undefined} className="btn-primary mt-6 no-underline">
                {action}
            </Link>
        </div>
    );
}

/** The mistakes gone over again, from the first. */
export const redo = (wrong: number[]) => openRun('wrong', '错题', wrong);

/** The mistakes; with none, a way to the next question not done yet. */
export function Wrong({ next }: { next?: number }) {
    const { wrong } = useAnswers();
    return wrong.length ? (
        <ByChapter ids={wrong} onOpen={n => openRun('wrong', '错题', wrong, n)} />
    ) : (
        <Empty doodle="pencil" title="错题记录目前为空" to={next ? { page: 'question', n: next, within: 'chapter' } : { page: 'home' }} action="开始做题" className="pt-8" />
    );
}

export function SavedPage() {
    const { ids } = useSaved();
    useTitle('收藏');
    return (
        <>
            <PageHeader
                title="收藏"
                subtitle={ids.length ? `${ids.length} 道题` : undefined}
                actions={
                    ids.length > 0 && (
                        <button type="button" className={solid} onClick={() => openRun('saved', '收藏', ids)}>
                            从头重做
                        </button>
                    )
                }
            />
            <div className={`${PAGE_COLUMN} pb-8`}>
                {ids.length ? (
                    <ByChapter ids={ids} showLast onOpen={n => openRun('saved', '收藏', ids, n)} />
                ) : (
                    <Empty doodle="heart" title="收藏目前为空" to={{ page: 'home' }} action="开始做题" />
                )}
            </div>
        </>
    );
}

export function TopicPage({ topic }: { topic: string }) {
    const { last } = useAnswers();
    const list = QUESTIONS.filter(q => q.topic === topic);
    useTitle(topic);
    const ids = list.map(q => q.n);
    return (
        <>
            <PageHeader
                title={topic}
                onBack={() => backOr({ page: 'search' })}
                subtitle={`${list.length} 道题`}
                actions={
                    ids.length > 0 && (
                        <button type="button" className={solid} onClick={() => openRun('topic', topic, ids)}>
                            开始练习
                        </button>
                    )
                }
            />
            <div className={`${PAGE_COLUMN} pb-8`}>
                <div className={settingsSection}>
                    {list.map(q => (
                        <QuestionRow key={q.n} q={q} last={last.get(q.n)} withChapter onOpen={() => openRun('topic', topic, ids, q.n)} />
                    ))}
                </div>
            </div>
        </>
    );
}

/** How many of an exam's questions have been marked so far. One handed in just
 *  now is marked in front of whoever sat it, in order; an old one is all done. */
function useMarking(e: Exam | undefined): number {
    const [marked, setMarked] = useState(() => (e && !reducedMotion() && Date.now() - e.end! < 1500 ? 0 : Infinity));
    useEffect(() => {
        if (!e || marked) return;
        const step = Math.min(70, 2000 / e.ids.length);
        const from = performance.now() + 420;
        const timer = setInterval(() => {
            const n = Math.floor((performance.now() - from) / step);
            if (n > 0) setMarked(n < e.ids.length ? n : Infinity);
            if (n >= e.ids.length) clearInterval(timer);
        }, step);
        return () => clearInterval(timer);
        // Once, from the first.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return marked;
}

export function ResultPage({ at }: { at: number }) {
    const { past } = useExams();
    const e = past.find(x => x.at === at);
    const marked = useMarking(e);
    useTitle('模拟考试成绩');
    const up: Route = { page: 'home', tab: 'exam' };
    useEffect(() => {
        if (!e) go(up, { replace: true });
    }, [e]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!e) return null;
    const score = examScore(e);
    const pct = Math.round((score / e.ids.length) * 100);
    const missed = e.ids.filter(n => e.picks[n] !== question(n)!.answer);
    const open = (n: number) => go({ page: 'question', n, within: 'chapter' });
    const part = (list: Question[]) => list.filter(q => e.ids.includes(q.n));
    const done = marked === Infinity;
    const right = (n: number) => e.ids.indexOf(n) < marked && e.picks[n] === question(n)!.answer;
    // What sums it up keeps its place, and shows once the marking is through.
    const after = done ? 'm-appear' : 'invisible';
    return (
        <>
            <PageHeader title="模拟考试成绩" onBack={() => backOr(up)} subtitle={`${dayText(e.at)}，用时 ${spanText(e.end! - e.at)}`} />
            <div className={`${PAGE_COLUMN} pt-2 pb-8`}>
                <p className="flex items-baseline gap-2">
                    <span className="font-display font-light text-[2.5rem] leading-none tracking-[-0.03em] tabular-nums">
                        <Odometer value={e.ids.filter(right).length} decimals={0} places={String(score).length} />
                    </span>
                    <span className={`text-sm ${muted}`}>
                        / {e.ids.length} 题回答正确<span className={after}>，正确率 {pct}%</span>
                    </span>
                </p>
                {missed.length > 0 && (
                    <button type="button" className={`btn-primary mt-5 ${after}`} onClick={() => openRun('wrong', '错题', missed)}>
                        重做 {missed.length} 道错题
                    </button>
                )}
                <h2 className="group-heading mt-8 mb-2.5">答题卡</h2>
                <Sheet exam ids={e.ids} state={n => (!e.picks[n] || e.ids.indexOf(n) >= marked ? undefined : right(n) ? 'right' : 'wrong')} onGo={open} />
                <h2 className="group-heading mt-8 mb-1">各章</h2>
                <div className={settingsSection}>
                    {CHAPTERS.map(c => {
                        const mine = part(c.questions);
                        if (!mine.length) return null;
                        const ok = mine.filter(q => right(q.n)).length;
                        return (
                            <div key={c.id} className="flex min-h-12 items-center gap-4 py-3">
                                <span className="min-w-0 flex-1 truncate text-sm font-medium" style={{ color: inkOfChapter(c.id) }}>
                                    {c.name}
                                </span>
                                <span className="h-1 w-24 shrink-0 overflow-hidden rounded-full bg-[var(--chart-grid)]">
                                    <span className="block h-full rounded-full transition-[width] duration-300" style={{ width: `${(ok / mine.length) * 100}%`, background: `var(--curve-${c.id})` }} />
                                </span>
                                <span className={`w-12 shrink-0 text-end text-sm tabular-nums ${muted}`}>
                                    {ok} / {mine.length}
                                </span>
                            </div>
                        );
                    })}
                </div>
                {missed.length > 0 && (
                    <>
                        <h2 className="group-heading mt-8 mb-1">未答对的题目</h2>
                        <div className={settingsSection}>
                            {missed.map(n => (
                                <QuestionRow key={n} q={question(n)!} no={e.ids.indexOf(n) + 1} withChapter onOpen={() => open(n)} />
                            ))}
                        </div>
                    </>
                )}
            </div>
        </>
    );
}
