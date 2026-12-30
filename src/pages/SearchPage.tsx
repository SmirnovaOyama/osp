import { useEffect, useMemo, useRef, useState } from 'react';
import { CHAPTERS, QUESTIONS } from '../data';
import { ChevronRight } from '../components/icons';
import { Link } from '../components/Link';
import PageHeader, { PAGE_COLUMN } from '../components/PageHeader';
import PixelCat from '../components/PixelCat';
import { QuestionRow, inkOfChapter } from '../components/QuestionRow';
import { SearchField } from '../components/SearchField';
import { rowBleed, settingsSection } from '../components/SettingsListItem';
import { go } from '../lib/router';
import { useAnswers } from '../lib/store';
import { wordsOf } from '../lib/words';

const muted = 'text-[var(--text-muted)]';
const MOST = 30;
/** What was typed, kept while the site is open: back from a question, it's there still. */
let typed = '';

export function SearchPage() {
    const [q, setQ] = useState(typed);
    typed = q;
    const input = useRef<HTMLInputElement>(null);
    const { last } = useAnswers();
    useEffect(() => {
        document.title = '搜索 - Oyama 刷题';
    }, []);

    const hits = useMemo(() => {
        const words = q.toLowerCase().split(/\s+/).filter(Boolean);
        if (!words.length) return [];
        const n = Number(q.trim());
        return QUESTIONS.map(x => {
            const w = wordsOf(x);
            if (n && x.n === n) return { x, rank: 0 };
            if (words.every(k => x.topic.toLowerCase().includes(k))) return { x, rank: 1 };
            if (words.every(k => w.stem.includes(k))) return { x, rank: 2 };
            return { x, rank: words.every(k => w.stem.includes(k) || w.rest.includes(k)) ? 3 : 9 };
        })
            .filter(h => h.rank < 9)
            .sort((a, b) => a.rank - b.rank || a.x.n - b.x.n)
            .map(h => h.x);
    }, [q]);
    const topics = useMemo(
        () => CHAPTERS.map(c => ({ c, topics: [...new Set(c.questions.map(x => x.topic))] })),
        [],
    );
    const open = (n: number) => go({ page: 'question', n, within: 'chapter' });

    return (
        <>
            <PageHeader
                title="搜索"
                subtitle={`${QUESTIONS.length} 道题`}
                actions={
                    <span className="flex items-end gap-1 pe-2" aria-hidden="true">
                        <PixelCat pose="donut" size={32} />
                        <PixelCat pose="loaf" size={32} />
                    </span>
                }
            />
            <div className={`${PAGE_COLUMN} pt-1 pb-8`}>
                <SearchField
                    ref={input}
                    value={q}
                    onChange={setQ}
                    label="搜索题目"
                    placeholder="题号、考点或题目里的词"
                    onKeyDown={e => {
                        if (e.key === 'Enter' && hits[0]) open(hits[0].n);
                    }}
                    autoFocus={!('ontouchstart' in window)}
                />
                {q.trim() ? (
                    hits.length ? (
                        <div className="mt-5">
                            <h2 className="group-heading mb-1">{hits.length} 道题</h2>
                            <div className={settingsSection}>
                                {hits.slice(0, MOST).map(x => (
                                    <QuestionRow key={x.n} q={x} last={last.get(x.n)} withChapter onOpen={() => open(x.n)} />
                                ))}
                            </div>
                            {hits.length > MOST && <p className={`mt-3 text-xs ${muted}`}>只显示前 {MOST} 道，再加一个词可以缩小范围。</p>}
                        </div>
                    ) : (
                        <div className="mt-8 text-sm">
                            <p className="font-semibold">没有找到“{q.trim()}”</p>
                            <p className={`mt-1 ${muted}`}>换一个词试试，例如“死锁”“LRU”“inode”。</p>
                        </div>
                    )
                ) : (
                    <div className="mt-7 space-y-7">
                        {topics.map(({ c, topics }) => (
                            <section key={c.id}>
                                <Link to={{ page: 'chapter', id: c.id }} className={`mb-1.5 flex min-h-10 items-center justify-between gap-4 no-underline ${rowBleed}`}>
                                    <h2 className="group-heading" style={{ color: inkOfChapter(c.id) }}>
                                        {c.name}
                                    </h2>
                                    <span className={`flex items-center gap-1 text-xs tabular-nums ${muted}`}>
                                        {c.questions.length} 题
                                        <ChevronRight size={16} className="opacity-70" />
                                    </span>
                                </Link>
                                <div className="flex flex-wrap gap-2">
                                    {topics.map(t => (
                                        <Link key={t} to={{ page: 'topic', topic: t }} className="chip chip-static">
                                            {t}
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        ))}
                    </div>
                )}
            </div>
        </>
    );
}
