import { useCallback, useEffect, useRef, useState } from 'react';
import { chapterOf, question } from '../data';
import type { Letter, Question as Q } from '../data/types';
import { useNavHeldAway } from '../components/BottomNav';
import { DangerAsk } from '../components/DangerAsk';
import { Heart, Retry } from '../components/icons';
import { Link } from '../components/Link';
import { Odometer } from '../components/Odometer';
import PageHeader from '../components/PageHeader';
import { PenMark } from '../components/PenMark';
import { inkOfChapter } from '../components/QuestionRow';
import { Blocks, Rich } from '../components/Rich';
import { Sheet, stateOf } from '../components/Sheet';
import { useSwitchAnimation } from '../components/Tabs';
import { backOr, go, type Route, type Within } from '../lib/router';
import { handIn, pickInExam, pickInRun, record, useAnswers, useExams, useRun, useSaved, type Run } from '../lib/store';
import { useTitle } from '../lib/title';
import { FigureRuns } from '../motion/figures';

/* One question. Its words, its four options and the buttons each keep their
   place whichever question it is, answered or not: long words scroll in
   their own area (styles/quiz.css). The explanation has the right half of a
   wide window, and on a phone it goes under the options. */

const LETTERS: Letter[] = ['A', 'B', 'C', 'D'];
/** Where each letter's loop begins, in degrees round it. */
const TURNS = [0, -24, 14, -10];
/** After a wrong one is struck out, how long until the right one is ringed. */
const THEN = '260ms';
/** As wide as Journal's two-pane pages. */
const COLUMN = 'mx-auto w-full max-w-[74rem] px-6 md:px-8';

export function QuestionPage({ n, within }: { n: number; within: Within }) {
    useNavHeldAway();
    const q = question(n);
    const run = useRun();
    const { sitting } = useExams();
    const chapter = q && chapterOf(n);
    const place: Within = within === 'run' && !run?.ids.includes(n) ? 'chapter' : within;
    const missing = !q || (within === 'exam' && !sitting?.ids.includes(n));
    useEffect(() => {
        if (missing) go(within === 'exam' ? { page: 'home', tab: 'exam' } : { page: 'home' }, { replace: true });
    }, [missing, within]);
    if (missing || !q || !chapter) return null;

    if (place === 'exam')
        return <View q={q} place={place} ids={sitting!.ids} picks={n => sitting!.picks[n]} up={{ page: 'home', tab: 'exam' }} />;
    if (place === 'run') {
        const up = whence(run!);
        return <View q={q} place={place} ids={run!.ids} picks={n => run!.picks[n]} up={up} />;
    }
    return <InChapter q={q} ids={chapter.questions.map(x => x.n)} chapterId={chapter.id} />;
}

/** The page a run was begun from. */
function whence({ kind, title }: Run): Route {
    if (kind === 'topic') return { page: 'topic', topic: title };
    if (kind === 'random') return { page: 'home' };
    if (kind === 'wrong') return { page: 'home', tab: 'wrong' };
    if (kind === 'saved') return { page: 'saved' };
    const [id, lesson] = title.split('.').map(Number);
    return { page: 'lesson', id, lesson };
}

/** In its chapter, a question answered before shows that answer, until it's done over. */
function InChapter({ q, ids, chapterId }: { q: Q; ids: number[]; chapterId: number }) {
    const { last } = useAnswers();
    const [again, setAgain] = useState<number | null>(null);
    return (
        <View
            q={q}
            place="chapter"
            ids={ids}
            picks={n => (n === again ? undefined : last.get(n)?.pick)}
            onAgain={setAgain}
            up={{ page: 'chapter', id: chapterId }}
        />
    );
}

function View({
    q,
    place,
    ids,
    picks,
    onAgain,
    up,
}: {
    q: Q;
    place: Within;
    ids: number[];
    picks: (n: number) => Letter | undefined;
    /** Puts a question back to unanswered, or (null) lets its answer show. */
    onAgain?: (n: number | null) => void;
    up: Route;
}) {
    const exam = place === 'exam';
    const chapter = chapterOf(q.n);
    const picked = picks(q.n);
    const shown = !exam && picked !== undefined;
    const saved = useSaved();
    const isSaved = saved.ids.includes(q.n);
    const at = ids.indexOf(q.n);
    const root = useRef<HTMLDivElement>(null);
    const [asking, setAsking] = useState(false);
    // The question answered just now: only its marks are drawn on and only its
    // figures run. One come back to has them there already.
    const [fresh, setFresh] = useState<number | null>(null);
    const drawn = fresh === q.n;
    // The boxes stay; the words in them come from the side moved toward.
    const turn = useSwitchAnimation(q.n, ids).replace('view-enter', 'turn');
    const blanks = ids.filter(n => !picks(n)).length;
    useTitle(`第 ${q.n} 题`);

    const open = useCallback((n: number) => go({ page: 'question', n, within: place }, { replace: true }), [place]);
    // A new question starts at the top of the page.
    useEffect(() => {
        root.current?.closest('.main-view')?.scrollTo(0, 0);
        setAsking(false);
        setFresh(null);
    }, [q.n]);

    const pick = (letter: Letter) => {
        if (shown) return;
        setFresh(q.n);
        if (exam) return pickInExam(q.n, letter);
        record([{ n: q.n, pick: letter }]);
        if (place === 'run') pickInRun(q.n, letter);
        onAgain?.(null);
    };
    const again = () => {
        if (place === 'run') pickInRun(q.n, null);
        onAgain?.(q.n);
        setFresh(null);
        root.current?.closest('.main-view')?.scrollTo(0, 0);
    };
    const finish = () => {
        const e = handIn();
        if (e) go({ page: 'result', at: e.at }, { replace: true });
    };
    const next = () => {
        if (at < ids.length - 1) open(ids[at + 1]);
        else if (!exam) backOr(up);
        else if (blanks) {
            setAsking(true);
            requestAnimationFrame(() => root.current?.querySelector('.danger-ask')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
        } else finish();
    };
    const prev = () => at > 0 && open(ids[at - 1]);

    const keys = useRef({ pick, next, prev });
    keys.current = { pick, next, prev };
    useEffect(() => {
        const on = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
            const target = e.target as HTMLElement;
            if (target.closest('input, textarea, .danger-ask')) return;
            const k = 'abcd'.indexOf(e.key.toLowerCase()) >= 0 && e.key.length === 1 ? 'abcd'.indexOf(e.key.toLowerCase()) : '1234'.indexOf(e.key);
            if (e.key.length === 1 && k >= 0) keys.current.pick(LETTERS[k]);
            else if (e.key === 'ArrowRight') keys.current.next();
            else if (e.key === 'ArrowLeft') keys.current.prev();
            // Enter on anything but an option already chosen is that button's own.
            else if (e.key === 'Enter' && (target === document.body || target.closest('.option[aria-disabled="true"]'))) keys.current.next();
            else return;
            e.preventDefault();
        };
        window.addEventListener('keydown', on);
        return () => window.removeEventListener('keydown', on);
    }, []);

    return (
        <div ref={root}>
            <PageHeader
                title={exam ? `模拟考试 ${at + 1} / ${ids.length}` : `第 ${q.n} 题`}
                onBack={() => backOr(up)}
                columnClassName={COLUMN}
                subtitle={
                    <>
                        <Link to={{ page: 'chapter', id: chapter.id }} className="font-medium no-underline" style={{ color: inkOfChapter(chapter.id) }}>
                            {chapter.name}
                        </Link>
                        {!exam && (
                            <Link to={{ page: 'topic', topic: q.topic }} className="ms-2 text-[var(--text-muted)] no-underline">
                                {q.topic}
                            </Link>
                        )}
                    </>
                }
                actions={
                    <>
                        {!exam && (
                            // Centred, not on the baseline: Safari takes a clipped box's foot for it, and the figure stood too high.
                            <span className="me-1 inline-flex items-center whitespace-pre text-sm tabular-nums text-[var(--text-muted)]">
                                <Odometer value={at + 1} decimals={0} places={String(at + 1).length} bounce />
                                <span>{` / ${ids.length}`}</span>
                            </span>
                        )}
                        <button type="button" className={`btn-ghost tap-target !px-1.5 ${isSaved ? 'btn-ghost-accent' : ''}`} aria-pressed={isSaved} aria-label={isSaved ? '取消收藏' : '收藏这道题'} onClick={() => saved.toggle(q.n)}>
                            <span className="heart-fill" data-on={isSaved}>
                                <Heart size={20} fill="none" />
                                <Heart size={20} fill="currentColor" />
                            </span>
                        </button>
                    </>
                }
            />
            <div className={`quiz ${COLUMN}`}>
                <div className="quiz-first">
                    <Stem key={q.n} q={q} turn={turn} />
                    <div className="quiz-options" role="group" aria-label="选项">
                        {q.options.map((text, i) => {
                            const letter = LETTERS[i];
                            const mine = picked === letter;
                            const state = shown ? (letter === q.answer ? 'right' : mine ? 'wrong' : 'other') : mine ? 'picked' : undefined;
                            return (
                                <button
                                    key={letter}
                                    type="button"
                                    className="option"
                                    data-state={state}
                                    aria-pressed={mine}
                                    aria-disabled={shown || undefined}
                                    style={{ '--wait': drawn && state === 'right' && !mine ? THEN : '0ms' } as React.CSSProperties}
                                    onClick={() => pick(letter)}
                                >
                                    <span className="option-letter">
                                        {letter}
                                        {state && state !== 'other' && <PenMark loop={state !== 'wrong'} draw={drawn} turn={TURNS[i]} />}
                                    </span>
                                    <span key={q.n} className={`option-text ${turn}`}>
                                        <Rich text={text} />
                                    </span>
                                    {/* Its room is kept from the start, so an option is as tall answered as not. */}
                                    {!exam && (
                                        <span key={state} className={`option-says ${drawn ? 'm-appear' : ''}`}>
                                            {state === 'right' ? (mine ? '选择正确' : '正确答案') : state === 'wrong' ? '选择的答案' : ''}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div key={`why-${q.n}`} className="quiz-why scrollbar-hide">
                    <div className="quiz-verdict" aria-live="polite">
                        {shown ? (
                            <>
                                <p className={`min-w-0 flex-1 text-xl font-semibold tracking-[-0.01em] ${picked === q.answer ? 'tone-positive' : 'tone-danger'}`}>
                                    {picked === q.answer ? '回答正确' : `回答错误，正确答案是 ${q.answer}`}
                                </p>
                                <button type="button" className="btn-ghost tap-target -me-2.5 shrink-0" onClick={again}>
                                    <Retry size={18} />
                                    重做
                                </button>
                            </>
                        ) : exam ? (
                            <p className="flex-1 text-sm text-[var(--text-muted)]">{blanks ? `试卷中还有 ${blanks} 题未作答` : '考生已完成全部试题，可以交卷。'}</p>
                        ) : null}
                    </div>

                    {shown && (
                        <FigureRuns.Provider value={drawn ? 'once' : 'asked'}>
                            <Why q={q} />
                        </FigureRuns.Provider>
                    )}

                    <section className="quiz-sheet">
                        <h2 className="group-heading mb-2.5">答题卡</h2>
                        <Sheet ids={ids} exam={exam} current={q.n} state={n => stateOf(picks(n), question(n)!.answer, !exam)} onGo={open} />
                        {exam &&
                            (asking ? (
                                <DangerAsk className="mt-5" title={`试卷中还有 ${blanks} 题未作答`} message="系统把未作答的试题判为错误。考生交卷之后不能再修改答案。" action="交卷" keep="继续作答" onKeep={() => setAsking(false)} onConfirm={finish} />
                            ) : (
                                <button type="button" className="btn-secondary mt-5 w-full" onClick={() => (blanks ? setAsking(true) : finish())}>
                                    交卷
                                </button>
                            ))}
                    </section>
                </div>

                <div className="quiz-bar">
                    <button type="button" className="btn-secondary" disabled={at <= 0} onClick={prev}>
                        上一题
                    </button>
                    <button type="button" className={shown || (exam && picked) ? 'btn-primary' : 'btn-secondary'} onClick={next}>
                        {at < ids.length - 1 ? '下一题' : exam ? '交卷' : '完成'}
                    </button>
                </div>
            </div>
        </div>
    );
}

/** The question's words, in an area of their own: more than it holds scrolls,
 *  and fades at the foot while there's more. */
function Stem({ q, turn }: { q: Q; turn: string }) {
    const box = useRef<HTMLDivElement>(null);
    const [more, setMore] = useState(false);
    const look = () => {
        const el = box.current;
        if (el) setMore(el.scrollHeight - el.clientHeight - el.scrollTop > 6);
    };
    useEffect(() => {
        look();
        const el = box.current;
        if (!el || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(look);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    const words = q.stem.every(b => typeof b === 'string') ? q.stem.join('').length : Infinity;
    return (
        <div ref={box} className="quiz-stem scrollbar-hide" data-more={more || undefined} data-short={words <= 72 || undefined} tabIndex={more ? 0 : undefined} onScroll={look}>
            <div className={`q-body ${turn}`}>
                <Blocks blocks={q.stem} />
            </div>
        </div>
    );
}

function Why({ q }: { q: Q }) {
    return (
        <div className="m-appear q-body pb-8">
            <Blocks blocks={q.why} />
            {(q.parts || q.each) && (
                <section>
                    <h2 className="group-heading">逐项分析</h2>
                    <div className="settings-section">
                        {q.parts?.map(([mark, holds, text]) => (
                            <div key={mark} className="q-part">
                                <span className="q-part-mark">{mark}</span>
                                <p>
                                    <span className={`me-2 font-medium ${holds ? 'tone-positive' : 'tone-danger'}`}>{holds ? '正确' : '错误'}</span>
                                    <Rich text={text} />
                                </p>
                            </div>
                        ))}
                        {!q.parts &&
                            q.each?.map((text, i) => (
                                <div key={i} className="q-part">
                                    <span className={`q-part-mark ${LETTERS[i] === q.answer ? 'tone-positive' : ''}`}>{LETTERS[i]}</span>
                                    <p>
                                        <Rich text={text} />
                                    </p>
                                </div>
                            ))}
                    </div>
                </section>
            )}
            <section>
                <h2 className="group-heading mb-1.5">记住</h2>
                <p className="q-tip">
                    <Rich text={q.tip} />
                </p>
            </section>
        </div>
    );
}
