import { useEffect, useRef, useState } from 'react';
import { useNavHeldAway } from '../../components/BottomNav';
import { Retry } from '../../components/icons';
import { Link } from '../../components/Link';
import { Odometer } from '../../components/Odometer';
import PageHeader from '../../components/PageHeader';
import { Rich } from '../../components/Rich';
import { useSwitchAnimation } from '../../components/Tabs';
import Tick from '../../components/Tick';
import { CountBox, JudgeBox, PickBox } from '../../learn/blocks/Checks';
import { ClozeBox, MatchBox, OrderBox, SortBox } from '../../learn/blocks/Games';
import { SHOWN, type PlayProps } from '../../learn/blocks/play';
import { Show } from '../../learn/blocks/Show';
import { useContent } from '../../learn/index';
import { inkOf, outline } from '../../learn/outline';
import { recordExercise, useProgress, type Mark } from '../../learn/progress';
import type { Ask, Exercise } from '../../learn/types';
import { backOr, go } from '../../lib/router';
import { useTitle } from '../../lib/title';
import { FigureRuns } from '../../motion/figures';
import { Waiting, chapterName, muted } from './shared';

/* An exercise, laid out as a choice question is (styles/quiz.css): what's
   asked on the left, the full answer on the right, or under it on a phone.
   What a machine can mark it marks; an answer in one's own words is held
   against the points a full one has, by whoever wrote it. */

const COLUMN = 'mx-auto w-full max-w-[74rem] px-6 md:px-8';

interface Sitting {
    /** What was marked, ask by ask. */
    marks: (Mark | undefined)[];
    /** What was written, and which points it was found to have. */
    words: string[];
    said: number[][];
    shown: boolean;
}
const begin = (x: Exercise): Sitting => ({ marks: x.ask.map(() => undefined), words: x.ask.map(() => ''), said: x.ask.map(() => []), shown: false });
/** Kept while the site is open: going on to the next and back loses nothing written. */
const sittings = new Map<string, Sitting>();

const marked = (a: Ask) => !('points' in a);
const scoreOf = (x: Exercise, s: Sitting) => x.ask.reduce((sum, a, i) => sum + ('points' in a ? s.said[i].length / a.points.length : s.marks[i]?.ok ? 1 : 0), 0) / x.ask.length;

export function ExercisePage({ id, n }: { id: number; n: number }) {
    useNavHeldAway();
    const content = useContent(id);
    const x = content?.exercises[n - 1];
    const gone = !outline(id) || (content && !x);
    useTitle(`习题 ${n}`);
    useEffect(() => {
        if (gone) go({ page: 'learn' }, { replace: true });
    }, [gone]);
    if (!content || !x) return <Waiting title={`习题 ${n}`} up={{ page: 'learn-chapter', id }} />;
    return <View id={id} n={n} x={x} count={content.exercises.length} lesson={content.lessons[x.at[0] - 1]?.title} />;
}

function View({ id, n, x, count, lesson }: { id: number; n: number; x: Exercise; count: number; lesson?: string }) {
    const key = `${id}.${n}`;
    const [all, setAll] = useState(sittings);
    const s = all.get(key) ?? begin(x);
    const root = useRef<HTMLDivElement>(null);
    // Shown just now: its figures run and its words come up.
    const [fresh, setFresh] = useState<string | null>(null);
    const turn = useSwitchAnimation(n, Array.from({ length: count }, (_, i) => i + 1)).replace('view-enter', 'turn');
    const put = (next: Sitting) => {
        sittings.set(key, next);
        setAll(new Map(sittings));
        if (next.shown) recordExercise(key, scoreOf(x, next));
    };
    const show = (next = s) => {
        setFresh(key);
        put({ ...next, shown: true });
    };
    const done = (i: number, m: Mark) => {
        const next = { ...s, marks: s.marks.map((was, k) => (k === i ? m : was)) };
        // The last one marked: there's nothing left to answer.
        if (x.ask.every((a, k) => marked(a) && next.marks[k])) show(next);
        else put(next);
    };
    const again = () => {
        sittings.delete(key);
        setAll(new Map(sittings));
        setFresh(null);
        root.current?.closest('.main-view')?.scrollTo(0, 0);
    };
    const open = (to: number) => go({ page: 'exercise', id, n: to }, { replace: true });
    useEffect(() => {
        root.current?.closest('.main-view')?.scrollTo(0, 0);
        root.current?.querySelector('.quiz-first')?.scrollTo(0, 0);
        setFresh(null);
    }, [key]);

    const step = useRef((_: number) => {});
    step.current = by => {
        if (n + by >= 1 && n + by <= count) open(n + by);
    };
    useEffect(() => {
        const on = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, [role="slider"]')) return;
            if (e.key === 'ArrowRight') step.current(1);
            else if (e.key === 'ArrowLeft') step.current(-1);
            else return;
            e.preventDefault();
        };
        window.addEventListener('keydown', on);
        return () => window.removeEventListener('keydown', on);
    }, []);

    const begun = s.words.some(w => w.trim()) || s.marks.some(Boolean);
    return (
        <div ref={root}>
            <PageHeader
                title={`习题 ${n}`}
                onBack={() => backOr({ page: 'learn-chapter', id })}
                columnClassName={COLUMN}
                subtitle={
                    <>
                        <Link to={{ page: 'learn-chapter', id }} className="font-medium no-underline" style={{ color: inkOf(id) }}>
                            {chapterName(id)}
                        </Link>
                        {lesson ? (
                            <Link to={{ page: 'lesson', id, lesson: x.at[0], part: x.at[1] }} className={`ms-2 no-underline ${muted}`}>
                                {id}.{x.at[0]} {lesson}
                            </Link>
                        ) : (
                            <span className={`ms-2 ${muted}`}>
                                {id}.{x.at[0]} {outline(id)?.lessons[x.at[0] - 1]}
                            </span>
                        )}
                    </>
                }
                actions={
                    <span className={`me-2 inline-flex items-center whitespace-pre text-sm tabular-nums ${muted}`}>
                        <Odometer value={n} decimals={0} places={String(n).length} bounce />
                        <span>{` / ${count}`}</span>
                    </span>
                }
            />
            <div className={`quiz ${COLUMN}`}>
                <div className="quiz-first scrollbar-hide">
                    <div key={n} className={`${turn} pb-6 pt-1`}>
                        <div className="q-body">
                            <p className={`text-xs ${muted}`}>
                                {x.exam ? `考研真题，${x.kind}` : x.kind}，{x.topic}
                            </p>
                            {x.stem.map((b, i) => (
                                <Show key={i} block={b} />
                            ))}
                        </div>
                        <div className="mt-5 grid gap-4">
                            {x.ask.map((a, i) =>
                                'points' in a ? (
                                    <Written
                                        key={i}
                                        points={a.points}
                                        words={s.words[i]}
                                        said={s.said[i]}
                                        shown={s.shown}
                                        onWords={w => put({ ...s, words: s.words.map((was, k) => (k === i ? w : was)) })}
                                        onSaid={v => put({ ...s, said: s.said.map((was, k) => (k === i ? v : was)) })}
                                    />
                                ) : (
                                    <AskBox key={i} ask={a} id={`${key}.${i}`} mark={s.marks[i] ?? (s.shown ? ('pick' in a ? { ok: false, v: [] } : SHOWN) : undefined)} onDone={m => done(i, m)} />
                                ),
                            )}
                        </div>
                    </div>
                </div>

                <div key={`why-${n}`} className="quiz-why scrollbar-hide">
                    <div className="quiz-verdict" aria-live="polite">
                        {s.shown && (
                            <>
                                <p className="min-w-0 flex-1 text-xl font-semibold tracking-[-0.01em]">{verdict(x, s)}</p>
                                <button type="button" className="btn-ghost tap-target -me-2.5 shrink-0" onClick={again}>
                                    <Retry size={18} />
                                    重做
                                </button>
                            </>
                        )}
                    </div>
                    {s.shown && (
                        <FigureRuns.Provider value={fresh === key ? 'once' : 'asked'}>
                            <div className="m-appear q-body pb-8">
                                {x.why.map((b, i) => (
                                    <Show key={i} block={b} />
                                ))}
                            </div>
                        </FigureRuns.Provider>
                    )}
                    <section className="quiz-sheet">
                        <h2 className="group-heading mb-2.5">习题</h2>
                        <ExerciseSheet id={id} count={count} current={n} replace />
                    </section>
                </div>

                <div className="quiz-bar quiz-bar-three">
                    <button type="button" className="btn-secondary" disabled={n <= 1} onClick={() => open(n - 1)}>
                        上一题
                    </button>
                    <button type="button" className={begun && !s.shown ? 'btn-primary' : 'btn-secondary'} disabled={s.shown} onClick={() => show()}>
                        查看答案
                    </button>
                    <button type="button" className={s.shown ? 'btn-primary' : 'btn-secondary'} disabled={n >= count} onClick={() => open(n + 1)}>
                        下一题
                    </button>
                </div>
            </div>
        </div>
    );
}

function verdict(x: Exercise, s: Sitting): string {
    const asked = x.ask.filter(marked).length;
    const right = x.ask.filter((a, i) => marked(a) && s.marks[i]?.ok).length;
    const points = x.ask.reduce((sum, a) => sum + ('points' in a ? a.points.length : 0), 0);
    const said = s.said.reduce((sum, v) => sum + v.length, 0);
    return [
        asked && (asked === 1 ? (right ? '回答正确' : s.marks.some(Boolean) ? '回答错误' : '答案') : right === asked ? '回答全部正确' : `${asked} 问中有 ${right} 问正确`),
        points && `答案涵盖 ${said} / ${points} 个要点`,
    ]
        .filter(Boolean)
        .join('，');
}

function AskBox({ ask: a, ...play }: { ask: Exclude<Ask, { points: string[] }> } & PlayProps) {
    if ('count' in a) return <CountBox q={a.count} {...play} />;
    if ('pick' in a) return <PickBox q={a.pick} {...play} />;
    if ('judge' in a) return <JudgeBox q={a.judge} {...play} />;
    if ('sort' in a) return <SortBox q={a.sort} {...play} />;
    if ('order' in a) return <OrderBox q={a.order} {...play} />;
    if ('match' in a) return <MatchBox q={a.match} {...play} />;
    return <ClozeBox q={a.cloze} {...play} />;
}

/** An answer in one's own words, then the points a full one has, ticked by its writer. */
function Written({ points, words, said, shown, onWords, onSaid }: { points: string[]; words: string; said: number[]; shown: boolean; onWords: (w: string) => void; onSaid: (v: number[]) => void }) {
    return (
        <div>
            <textarea className="input-base written" rows={shown ? 2 : 6} aria-label="答案" placeholder={shown ? '未作答' : '在此作答'} readOnly={shown} value={words} onChange={e => onWords(e.target.value)} />
            {shown && (
                <div className="m-appear settings-section mt-3" role="group" aria-label="答案涵盖的要点">
                    {points.map((p, i) => {
                        const on = said.includes(i);
                        return (
                            <button key={i} type="button" role="checkbox" aria-checked={on} className="point-row row-bleed" style={{ '--divider-inset': '1.75rem' } as React.CSSProperties} onClick={() => onSaid(on ? said.filter(k => k !== i) : [...said, i])}>
                                <span className="lab-box" data-done={on || undefined}>
                                    <Tick on={on} size={14} strokeWidth={2.5} tone="current" />
                                </span>
                                <span className="min-w-0">
                                    <Rich text={p} />
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

/** A chapter's exercises, a cell each, as the answer sheet has the questions. */
export function ExerciseSheet({ id, count, current, only, replace }: { id: number; count: number; current?: number; /** Just these. */ only?: number[]; replace?: boolean }) {
    const { exercises } = useProgress();
    const list = only ?? Array.from({ length: count }, (_, i) => i + 1);
    return (
        <div className="sheet">
            {list.map(n => {
                const t = exercises[`${id}.${n}`];
                const state = !t ? undefined : t.score > 0.999 ? 'right' : t.score > 0 ? 'picked' : 'wrong';
                return (
                    <Link key={n} to={{ page: 'exercise', id, n }} replace={replace} className="sheet-cell no-underline" data-state={state} aria-current={n === current ? 'step' : undefined} aria-label={`习题 ${n}${t ? `，得分 ${Math.round(t.score * 100)}%` : ''}`}>
                        {n}
                    </Link>
                );
            })}
        </div>
    );
}
