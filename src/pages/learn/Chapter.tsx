import { useEffect, type CSSProperties } from 'react';
import { ChevronRight } from '../../components/icons';
import { Link } from '../../components/Link';
import PageHeader, { PAGE_COLUMN } from '../../components/PageHeader';
import { rowBleed, settingsSection } from '../../components/SettingsListItem';
import Tick from '../../components/Tick';
import { useContent } from '../../learn/index';
import { colorOf, outline } from '../../learn/outline';
import { useProgress } from '../../learn/progress';
import { termsOf } from '../../learn/terms';
import { backOr, go, type Route } from '../../lib/router';
import { useTitle } from '../../lib/title';
import { ExerciseSheet } from './Exercise';
import { secondsText } from './Rush';
import { LabCard, Waiting, cardGrid, muted } from './shared';

/* A chapter to learn: its lessons, its labs, its exercises, and two quick
   ways to go over it. */

export function LearnChapter({ id }: { id: number }) {
    const c = outline(id);
    const content = useContent(id);
    const p = useProgress();
    useTitle(c?.name ?? '学习');
    useEffect(() => {
        if (!c) go({ page: 'learn' }, { replace: true });
    }, [c]);
    if (!c) return null;
    if (!content) return <Waiting title={c.name} up={{ page: 'learn' }} />;

    const key = (n: number) => `${id}.${n}`;
    const done = content.lessons.filter((_, i) => p.done[key(i + 1)]).length;
    const next = content.lessons.findIndex((_, i) => !p.done[key(i + 1)]) + 1;
    const terms = termsOf(content);
    const known = terms.filter(t => p.terms[`${id}.${t.name}`]).length;
    const tried = content.exercises.filter((_, i) => p.exercises[key(i + 1)]).length;
    const best = p.rush[id];
    return (
        <>
            <PageHeader
                title={c.name}
                onBack={() => backOr({ page: 'learn' })}
                subtitle={content.lessons.length ? `第 ${id} 章，已学 ${done} / ${content.lessons.length} 节` : `第 ${id} 章`}
                actions={
                    next > 0 && (
                        <Link to={{ page: 'lesson', id, lesson: next }} className="btn-primary btn-sm me-2 no-underline">
                            {done || p.parts[key(next)] ? `继续 ${key(next)}` : '开始'}
                        </Link>
                    )
                }
            />
            <div className={`${PAGE_COLUMN} pt-2 pb-8`} style={{ '--c': colorOf(id) } as CSSProperties}>
                <div className={settingsSection} hidden={!content.lessons.length}>
                    {content.lessons.map((l, i) => {
                        const of = l.parts.length;
                        const gone = Math.min(of, p.parts[key(i + 1)] ?? 0);
                        return (
                            <Link key={l.title} to={{ page: 'lesson', id, lesson: i + 1 }} className={`flex min-h-14 items-start gap-3 py-3.5 no-underline ${rowBleed}`} style={{ '--divider-inset': '3rem' } as CSSProperties}>
                                <span className={`w-9 shrink-0 text-sm tabular-nums ${muted}`}>{key(i + 1)}</span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm text-[var(--text)]">{l.title}</span>
                                    <span className={`mt-0.5 line-clamp-2 text-xs ${muted}`}>{l.about}</span>
                                </span>
                                <span className={`flex h-5.5 shrink-0 items-center text-xs tabular-nums ${muted}`}>{p.done[key(i + 1)] ? <Tick on /> : gone > 0 ? `${gone} / ${of}` : null}</span>
                            </Link>
                        );
                    })}
                </div>

                {content.labs.length > 0 && (
                    <section className="@container mt-8">
                        <h2 className="group-heading mb-2">实验</h2>
                        <div className={cardGrid}>
                            {content.labs.map(l => (
                                <LabCard key={l.id} chapter={id} info={l} />
                            ))}
                        </div>
                    </section>
                )}

                {content.exercises.length > 0 && (
                    <section className="mt-8">
                        <h2 className="group-heading mb-2.5 flex justify-between">
                            习题
                            <span className="font-normal tabular-nums">
                                已做 {tried} / {content.exercises.length}
                            </span>
                        </h2>
                        <ExerciseSheet id={id} count={content.exercises.length} />
                    </section>
                )}

                <section className={`mt-8 ${settingsSection}`}>
                    {terms.length > 0 && <Row to={{ page: 'cards', id }} label="术语卡" value={`已记住 ${known} / ${terms.length}`} />}
                    {content.rush.items.length > 0 && <Row to={{ page: 'rush', id }} label="快速分类" value={best ? `最快 ${secondsText(best)}` : content.rush.bins.join('、')} />}
                </section>
            </div>
        </>
    );
}

const Row = ({ to, label, value }: { to: Route; label: string; value: string }) => (
    <Link to={to} className={`flex min-h-14 items-center justify-between gap-4 py-3.5 no-underline ${rowBleed}`}>
        <span className="shrink-0 text-sm text-[var(--text)]">{label}</span>
        <span className={`flex min-w-0 items-center gap-1 text-sm tabular-nums ${muted}`}>
            <span className="truncate">{value}</span>
            <ChevronRight size={18} className="shrink-0 opacity-70" />
        </span>
    </Link>
);
