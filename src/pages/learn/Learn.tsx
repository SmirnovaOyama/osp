import type { CSSProperties } from 'react';
import { DrawnDoodle } from '../../components/DrawnDoodle';
import { Link } from '../../components/Link';
import { Odometer } from '../../components/Odometer';
import PageHeader, { WIDE_COLUMN } from '../../components/PageHeader';
import { settingsSection } from '../../components/SettingsListItem';
import Tabs, { useSwitchAnimation } from '../../components/Tabs';
import { useAllContent, type ChapterContent } from '../../learn/index';
import { OUTLINE, colorOf, inkOf, type ChapterOutline } from '../../learn/outline';
import { useLearnt, useProgress } from '../../learn/progress';
import { go } from '../../lib/router';
import { useTitle } from '../../lib/title';
import { LabCard, cardGrid, muted, useNextLesson } from './shared';

/* The learning module's first page: the chapters, or every lab there is. */

const TABS = [
    { id: 'chapters', label: '章节' },
    { id: 'labs', label: '实验室' },
] as const;
type TabId = (typeof TABS)[number]['id'];
const ORDER: readonly TabId[] = ['chapters', 'labs'];

export function LearnHome({ tab: at }: { tab?: 'labs' }) {
    const tab: TabId = at ?? 'chapters';
    const enter = useSwitchAnimation(tab, ORDER);
    const next = useNextLesson();
    const any = useLearnt() > 0;
    const all = useAllContent();
    useTitle(tab === 'labs' ? '实验室' : '学习');

    const anyLab = () => {
        const labs = [...all].flatMap(([id, c]) => c.labs.map(l => ({ id, lab: l.id })));
        const one = labs[Math.floor(Math.random() * labs.length)];
        if (one) go({ page: 'lab', ...one });
    };

    return (
        <>
            <PageHeader
                title="学习"
                columnClassName={WIDE_COLUMN}
                actions={
                    any &&
                    (tab === 'labs' ? (
                        <button type="button" className="btn-primary btn-sm me-2" onClick={anyLab}>
                            随机选择
                        </button>
                    ) : (
                        next && (
                            <Link to={{ page: 'lesson', id: next.id, lesson: next.n }} className="btn-primary btn-sm me-2 no-underline">
                                继续 {next.id}.{next.n}
                            </Link>
                        )
                    ))
                }
            />
            <div className={`${WIDE_COLUMN} pb-10`}>
                <Tabs tabs={TABS} value={tab} onChange={id => go({ page: 'learn', tab: id === 'labs' ? 'labs' : undefined }, { replace: true })} className="mb-6" />
                <div key={tab} className={enter}>
                    {tab === 'labs' ? <Labs /> : <Chapters first={!any} anyLab={anyLab} />}
                </div>
            </div>
        </>
    );
}

function Chapters({ first, anyLab }: { first: boolean; anyLab: () => void }) {
    const p = useProgress();
    const all = useAllContent();
    // What there is, and how much of that is done.
    const total = (of: (c: ChapterContent, id: number) => number) => [...all].reduce((sum, [id, c]) => sum + of(c, id), 0);
    const lessons = total(c => c.lessons.length);
    const labs = total(c => c.labs.reduce((n, l) => n + (l.goals?.length ?? 0), 0));
    const read = total((c, id) => c.lessons.filter((_, i) => p.done[`${id}.${i + 1}`]).length);
    const met = total((c, id) => c.labs.reduce((n, l) => n + (p.solved[`${id}.${l.id}`]?.goals.filter(i => i < (l.goals?.length ?? 0)).length ?? 0), 0));
    const tried = total((c, id) => c.exercises.filter((_, i) => p.exercises[`${id}.${i + 1}`]).length);
    return (
        <>
            {first ? (
                <div className="flex flex-col items-center pt-8 pb-12 text-center">
                    <DrawnDoodle name="book" />
                    <p className="mt-5 text-sm font-semibold">
                        {all.size < OUTLINE.length ? '\u00a0' : `${lessons} 节课文，${total(c => c.exercises.length)} 道习题`}
                    </p>
                    <div className="mt-6 flex gap-2">
                        <Link to={{ page: 'lesson', id: 1, lesson: 1 }} className="btn-primary no-underline">
                            从第 1 节开始
                        </Link>
                        <button type="button" className="btn-secondary" onClick={anyLab}>
                            随机选择一个实验
                        </button>
                    </div>
                </div>
            ) : (
                <div className={`mb-8 ${settingsSection}`}>
                    <Fact label="课文" done={read} of={lessons} unit="节" />
                    <Fact label="实验任务" done={met} of={labs} unit="个" />
                    <Fact label="习题" done={tried} of={total(c => c.exercises.length)} unit="道" />
                </div>
            )}
            <section className="@container">
                <h2 className="group-heading mb-2">章节</h2>
                <div className={cardGrid}>
                    {OUTLINE.map(c => (
                        <ChapterCard key={c.id} c={c} content={all.get(c.id)} />
                    ))}
                </div>
            </section>
        </>
    );
}

const Fact = ({ label, done, of, unit }: { label: string; done: number; of: number; unit: string }) => (
    <div className="flex min-h-14 w-full items-center justify-between gap-4 py-3.5">
        <span className="text-sm">{label}</span>
        <span className={`text-sm tabular-nums ${muted}`}>
            {done} / {of} {unit}
        </span>
    </div>
);

function ChapterCard({ c, content }: { c: ChapterOutline; content?: ChapterContent }) {
    const { done, parts, exercises } = useProgress();
    const lessons = content?.lessons ?? [];
    // Its lessons, or its exercises while it has none.
    const kept = lessons.length || !content ? done : exercises;
    const of = lessons.length || !content ? lessons : content.exercises;
    const finished = of.filter((_, i) => kept[`${c.id}.${i + 1}`]).length;
    return (
        <Link to={{ page: 'learn-chapter', id: c.id }} className="flex min-w-0 flex-col rounded-[14px] bg-[var(--surface-muted)] p-3.5 no-underline" style={{ '--c': colorOf(c.id) } as CSSProperties}>
            <span className="truncate text-sm font-medium text-[var(--text)]">{c.name}</span>
            <span className={`mt-0.5 line-clamp-2 min-h-8 text-xs @min-[40rem]:min-h-0 ${muted}`}>{c.about}</span>
            <span className={`mt-2.5 mb-3 flex h-[34px] items-baseline gap-1.5 ${finished ? 'text-[var(--text)]' : muted}`}>
                <span className="font-display font-light text-[2rem] leading-none tracking-[-0.03em] tabular-nums">
                    <Odometer value={finished} decimals={0} places={String(finished).length} bounce />
                </span>
                <span className={`text-xs ${muted}`}>
                    / {of.length} {kept === done ? '节' : '道习题'}
                </span>
            </span>
            <span className="part-dots mt-auto" aria-hidden="true">
                {lessons.map((l, i) => {
                    const key = `${c.id}.${i + 1}`;
                    return <i key={l.title} data-on={done[key] ? 'all' : parts[key] ? 'some' : undefined} />;
                })}
            </span>
        </Link>
    );
}

function Labs() {
    const all = useAllContent();
    return (
        <div className="space-y-8">
            {OUTLINE.map(c => {
                const labs = all.get(c.id)?.labs ?? [];
                return (
                    labs.length > 0 && (
                        <section key={c.id} className="@container">
                            <h2 className="group-heading mb-2" style={{ color: inkOf(c.id) }}>
                                {c.name}
                            </h2>
                            <div className={cardGrid}>
                                {labs.map(l => (
                                    <LabCard key={l.id} chapter={c.id} info={l} />
                                ))}
                            </div>
                        </section>
                    )
                );
            })}
        </div>
    );
}
