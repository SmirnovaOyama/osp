import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '../../components/Link';
import { Odometer } from '../../components/Odometer';
import PageHeader from '../../components/PageHeader';
import PixelCat from '../../components/PixelCat';
import { question } from '../../data';
import { Body, Chapter, isAsked } from '../../learn/blocks/Body';
import { useAllContent, useContent } from '../../learn/index';
import { inkOf, outline } from '../../learn/outline';
import { finishLesson, reachPart, useProgress, visit } from '../../learn/progress';
import type { Lesson, Part } from '../../learn/types';
import { backOr, cameBack, go } from '../../lib/router';
import { reducedMotion } from '../../lib/spring';
import { startRun } from '../../lib/store';
import { useTitle } from '../../lib/title';
import { ExerciseSheet } from './Exercise';
import { Waiting, chapterName, muted } from './shared';

/* A lesson: its parts one under another, each opened when the one before it
   has been gone through: its labs solved, or their answers read. Which are
   open is kept, so coming back it's as it was left; the parts' names stand
   beside it where there's room. */

const COLUMN = 'mx-auto w-full max-w-2xl px-6 md:px-8 min-[1100px]:max-w-[62.5rem]';

export function LessonPage({ id, n, part }: { id: number; n: number; part?: string }) {
    const c = outline(id);
    const content = useContent(id);
    const lesson = content?.lessons[n - 1];
    const gone = !c || n > c.lessons.length || (content && !lesson);
    useTitle(c?.lessons[n - 1] ?? '课文');
    useEffect(() => {
        if (gone) go({ page: 'learn' }, { replace: true });
    }, [gone]);
    const chapter = useMemo(() => (content ? { id, content } : null), [id, content]);
    if (!chapter || !lesson) return <Waiting title={c?.lessons[n - 1] ?? '课文'} up={{ page: 'learn-chapter', id }} />;
    return (
        <Chapter.Provider value={chapter}>
            <View id={id} n={n} lesson={lesson} part={part} of={c!.lessons.length} />
        </Chapter.Provider>
    );
}

function View({ id, n, lesson, part, of }: { id: number; n: number; lesson: Lesson; part?: string; of: number }) {
    const key = `${id}.${n}`;
    const p = useProgress();
    const content = useContent(id);
    const total = lesson.parts.length;
    const done = !!p.done[key];
    const through = p.parts[key] ?? 0;
    const wanted = part ? lesson.parts.findIndex(x => x.id === part) : -1;
    const open = done ? total : Math.min(total, Math.max(through, wanted) + 1);
    const root = useRef<HTMLDivElement>(null);
    const here = usePartInView(root, open);
    // The part opened just now is the one that comes up; and it's gone to.
    const [fresh, setFresh] = useState(-1);
    const [finished, setFinished] = useState(false);

    const show = (i: number, smooth = true) => root.current?.querySelector(`[data-part="${i}"]`)?.scrollIntoView({ block: 'start', behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
    useEffect(() => {
        visit(key);
        // Where it was asked for, or where it was left.
        const to = wanted >= 0 ? wanted : !done && through > 0 ? open - 1 : -1;
        if (to > 0 && !cameBack()) show(to, false);
        // Once, as the page opens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    useEffect(() => {
        if (fresh > 0) show(fresh);
    }, [fresh]);

    /** The labs of a part that can't be gone on from yet, and how many of their levels are in the way. */
    const left = (x: Part) =>
        x.body.flatMap(b => {
            const lab = typeof b === 'object' && 'lab' in b && content?.labs.find(l => l.id === b.lab);
            if (!lab) return [];
            const { goals = [], shown = [] } = p.solved[`${id}.${lab.id}`] ?? {};
            const n = (lab.goals ?? []).filter((_, i) => !goals.includes(i) && !shown.includes(i)).length;
            return n ? [{ lab: lab.id, n }] : [];
        });
    const toLab = (lab: string) => root.current?.querySelector(`[data-lab="${lab}"]`)?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });

    const on = (i: number) => {
        reachPart(key, i + 1);
        if (i + 1 < total) return setFresh(i + 1);
        setFinished(true);
        finishLesson(key);
    };

    return (
        <>
            <PageHeader
                title={lesson.title}
                onBack={() => backOr({ page: 'learn-chapter', id })}
                columnClassName={COLUMN}
                subtitle={
                    <>
                        <Link to={{ page: 'learn-chapter', id }} className="font-medium no-underline" style={{ color: inkOf(id) }}>
                            {chapterName(id)}
                        </Link>
                        <span className="ms-2 tabular-nums">{key}</span>
                    </>
                }
                actions={
                    <span className={`me-2 inline-flex items-center whitespace-pre text-sm tabular-nums ${muted}`}>
                        <Odometer value={open} decimals={0} places={String(open).length} bounce />
                        <span>{` / ${total}`}</span>
                    </span>
                }
            />
            <div ref={root} className={`lesson ${COLUMN} pt-2 pb-10`}>
                <div className="min-w-0">
                    {lesson.parts.slice(0, open).map((x, i) => (
                        <section key={x.id} data-part={i} className={`part ${i === fresh ? 'm-appear' : ''}`}>
                            <h2>{x.title}</h2>
                            <Body blocks={x.body} id={`${key}.${x.id}`} />
                            {i === open - 1 && !done && <Onward last={i === total - 1} ready={x.body.every((b, k) => !isAsked(b) || !!p.checks[`${key}.${x.id}.${k}`]?.v)} left={left(x)} onGo={() => on(i)} onLab={toLab} />}
                        </section>
                    ))}
                    {done && <End id={id} n={n} lesson={lesson} of={of} fresh={finished} />}
                </div>
                <nav className="lesson-rail scrollbar-hide" aria-label="课文目录">
                    {lesson.parts.map((x, i) => (
                        <button key={x.id} type="button" className="rail-row" disabled={i >= open} aria-current={i === here ? 'true' : undefined} onClick={() => show(i)}>
                            {x.title}
                        </button>
                    ))}
                </nav>
            </div>
        </>
    );
}

/** On to the next part: the main button once what this one asks has been
 *  answered. While there's a lab that isn't solved it leads there instead. */
const Onward = ({ last, ready, left, onGo, onLab }: { last: boolean; ready: boolean; left: { lab: string; n: number }[]; onGo: () => void; onLab: (lab: string) => void }) => (
    <button type="button" className={`${ready && !left.length ? 'btn-primary' : 'btn-secondary'} mt-6 !h-11 w-full`} onClick={() => (left.length ? onLab(left[0].lab) : onGo())}>
        {left.length ? `还有 ${left.reduce((n, l) => n + l.n, 0)} 关尚未通过` : last ? '完成' : '继续'}
    </button>
);

/** Which part is being read: the one across the upper third of the page. */
function usePartInView(root: React.RefObject<HTMLElement | null>, count: number) {
    const [at, setAt] = useState(0);
    useEffect(() => {
        const box = root.current;
        const scroller = box?.closest('.main-view');
        if (!box || !scroller || typeof IntersectionObserver === 'undefined') return;
        const io = new IntersectionObserver(
            seen => {
                const one = seen.find(e => e.isIntersecting);
                if (one) setAt(Number((one.target as HTMLElement).dataset.part));
            },
            { root: scroller, rootMargin: '-30% 0px -69% 0px' },
        );
        box.querySelectorAll('[data-part]').forEach(x => io.observe(x));
        return () => io.disconnect();
    }, [root, count]);
    return at;
}

/** The lesson done: the cat gets its fish, and what to go on with. */
function End({ id, n, lesson, of, fresh }: { id: number; n: number; lesson: Lesson; of: number; fresh: boolean }) {
    const content = useContent(id);
    const box = useRef<HTMLElement>(null);
    useEffect(() => {
        if (fresh) box.current?.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    }, [fresh]);
    const mine = (content?.exercises ?? []).flatMap((x, i) => (x.at[0] === n ? [i + 1] : []));
    const related = (lesson.related ?? []).filter(q => question(q));
    const after = n < of ? { id, n: n + 1 } : { id: id + 1, n: 1 };
    const next = useAllContent().get(after.id)?.lessons[after.n - 1] ? after : null;
    return (
        <section ref={box} className={`mt-12 ${fresh ? 'm-appear' : ''}`}>
            <div className="flex flex-col items-center text-center">
                <PixelCat pose="loaf" size={112} state="eating" />
                <p className="mt-4 text-sm font-semibold">读者已经学完全部 {lesson.parts.length} 个小节</p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {next && (
                        <Link to={{ page: 'lesson', id: next.id, lesson: next.n }} move="push" replace className="btn-primary no-underline">
                            下一节：{outline(next.id)!.lessons[next.n - 1]}
                        </Link>
                    )}
                    {related.length > 0 && (
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                                startRun('lesson', `${id}.${n}`, related);
                                go({ page: 'question', n: related[0], within: 'run' });
                            }}
                        >
                            完成 {related.length} 道选择题
                        </button>
                    )}
                </div>
            </div>
            {mine.length > 0 && (
                <div className="mt-10">
                    <h2 className="group-heading mb-2.5">这一节的习题</h2>
                    <ExerciseSheet id={id} count={mine.length} only={mine} />
                </div>
            )}
        </section>
    );
}
