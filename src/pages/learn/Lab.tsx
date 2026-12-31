import { useEffect } from 'react';
import { Link } from '../../components/Link';
import PageHeader from '../../components/PageHeader';
import { useContent } from '../../learn/index';
import { LabFrame } from '../../learn/kit/Lab';
import { inkOf, outline } from '../../learn/outline';
import { backOr, go } from '../../lib/router';
import { useTitle } from '../../lib/title';
import { LabCard, Waiting, cardGrid, chapterName, muted } from './shared';

/* One lab by itself, with as much room as its page gives it. */

const COLUMN = 'mx-auto w-full max-w-[52rem] px-6 md:px-8';

export function LabPage({ id, lab }: { id: number; lab: string }) {
    const content = useContent(id);
    const info = content?.labs.find(l => l.id === lab);
    const gone = !outline(id) || (content && !info);
    useTitle(info?.name ?? '实验');
    useEffect(() => {
        if (gone) go({ page: 'learn', tab: 'labs' }, { replace: true });
    }, [gone]);
    if (!content || !info) return <Waiting title="实验" up={{ page: 'learn', tab: 'labs' }} />;
    const others = content.labs.filter(l => l.id !== lab);
    const lesson = `${id}.${info.lesson} ${outline(id)?.lessons[info.lesson - 1] ?? ''}`;
    return (
        <>
            <PageHeader
                title="实验"
                onBack={() => backOr({ page: 'learn-chapter', id })}
                columnClassName={COLUMN}
                subtitle={
                    <>
                        <Link to={{ page: 'learn-chapter', id }} className="font-medium no-underline" style={{ color: inkOf(id) }}>
                            {chapterName(id)}
                        </Link>
                        {/* A lab can be there before the lesson it belongs to is written. */}
                        {content.lessons[info.lesson - 1] ? (
                            <Link to={{ page: 'lesson', id, lesson: info.lesson }} className={`ms-2 no-underline ${muted}`}>
                                {lesson}
                            </Link>
                        ) : (
                            <span className={`ms-2 ${muted}`}>{lesson}</span>
                        )}
                    </>
                }
            />
            <div className={`${COLUMN} pt-2 pb-8`}>
                <LabFrame key={lab} chapter={id} info={info} View={content.views[lab]} keys={content.keys[lab]} guides={content.guides[lab]} />
                {others.length > 0 && (
                    <section className="@container mt-9">
                        <h2 className="group-heading mb-2">同一章的其他实验</h2>
                        <div className={cardGrid}>
                            {others.map(l => (
                                <LabCard key={l.id} chapter={id} info={l} />
                            ))}
                        </div>
                    </section>
                )}
            </div>
        </>
    );
}
