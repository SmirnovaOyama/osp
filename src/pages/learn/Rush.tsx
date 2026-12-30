import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from '../../components/Link';
import { Odometer } from '../../components/Odometer';
import PageHeader, { PAGE_COLUMN } from '../../components/PageHeader';
import { Rich } from '../../components/Rich';
import { settingsSection } from '../../components/SettingsListItem';
import { refuse } from '../../learn/blocks/Games';
import { useContent } from '../../learn/index';
import { ink } from '../../learn/kit/figures';
import { inkOf, outline } from '../../learn/outline';
import { recordRush, useProgress } from '../../learn/progress';
import type { Rush } from '../../learn/types';
import { backOr, go } from '../../lib/router';
import { shuffle } from '../../lib/store';
import { useTitle } from '../../lib/title';
import { Waiting, chapterName, muted } from './shared';

/* The quick round: fifteen cards, each to go where it belongs, against the
   clock. A wrong one costs three seconds and comes round again. */

const SIZE = 15;
const FINE = 3000;

export const secondsText = (ms: number) => `${(ms / 1000).toFixed(1)} 秒`;

export function RushPage({ id }: { id: number }) {
    const content = useContent(id);
    const gone = !outline(id) || (content && !content.rush.items.length);
    useTitle('快速分类');
    useEffect(() => {
        if (gone) go({ page: 'learn' }, { replace: true });
    }, [gone]);
    if (!content?.rush.items.length) return <Waiting title="快速分类" up={{ page: 'learn-chapter', id }} />;
    return <View id={id} rush={content.rush} />;
}

interface Round {
    /** Which cards are still to go, the first being the one shown. */
    left: number[];
    from: number;
    fines: number;
    missed: number[];
    end?: number;
}

function View({ id, rush }: { id: number; rush: Rush }) {
    const best = useProgress().rush[id];
    const [round, setRound] = useState<Round | null>(null);
    const [says, setSays] = useState('');
    const [record, setRecord] = useState(false);
    const card = useRef<HTMLParagraphElement>(null);
    const start = () => {
        setSays('');
        setRecord(false);
        setRound({ left: shuffle(rush.items.map((_, i) => i)).slice(0, SIZE), from: Date.now(), fines: 0, missed: [] });
    };
    const put = (bin: number) => {
        if (!round || round.end) return;
        const [now, ...rest] = round.left;
        const [thing, home, why] = rush.items[now];
        if (home !== bin) {
            setSays(`${thing}：${why}`);
            refuse(card.current);
            return setRound({ ...round, left: [...rest, now], fines: round.fines + 1, missed: round.missed.includes(now) ? round.missed : [...round.missed, now] });
        }
        if (rest.length) return setRound({ ...round, left: rest });
        const end = Date.now();
        const took = end - round.from + round.fines * FINE;
        setRecord(best === undefined || took < best);
        recordRush(id, took);
        setRound({ ...round, left: rest, end });
    };
    const keys = useRef(put);
    keys.current = put;
    useEffect(() => {
        const on = (e: KeyboardEvent) => {
            const k = Number(e.key);
            if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || !k || k > rush.bins.length) return;
            keys.current(k - 1);
        };
        window.addEventListener('keydown', on);
        return () => window.removeEventListener('keydown', on);
    }, [rush]);

    const now = round?.left[0];
    const took = round?.end ? round.end - round.from + round.fines * FINE : 0;
    return (
        <>
            <PageHeader
                title="快速分类"
                onBack={() => backOr({ page: 'learn-chapter', id })}
                subtitle={
                    <Link to={{ page: 'learn-chapter', id }} className="font-medium no-underline" style={{ color: inkOf(id) }}>
                        {chapterName(id)}
                    </Link>
                }
                actions={best !== undefined && <span className={`me-2 text-sm tabular-nums ${muted}`}>最快 {secondsText(best)}</span>}
            />
            <div className={`${PAGE_COLUMN} pt-3 pb-8`}>
                {round?.end ? (
                    <>
                        <p className="flex items-baseline gap-2">
                            <span className="font-display text-[2.5rem] leading-none font-light tracking-[-0.03em] tabular-nums">{(took / 1000).toFixed(1)}</span>
                            <span className={`text-sm ${muted}`}>
                                秒{record && '，最快的一次'}
                                {round.fines > 0 && `，错 ${round.fines} 次加了 ${(round.fines * FINE) / 1000} 秒`}
                            </span>
                        </p>
                        <button type="button" className="btn-primary mt-6" onClick={start}>
                            再来一轮
                        </button>
                        {round.missed.length > 0 && (
                            <section className="mt-9">
                                <h2 className="group-heading mb-1">分错的</h2>
                                <dl className={settingsSection}>
                                    {round.missed.map(i => {
                                        const [thing, home, why] = rush.items[i];
                                        return (
                                            <div key={i} className="py-3.5 text-sm">
                                                <dt className="flex justify-between gap-4">
                                                    <Rich text={thing} />
                                                    <span className="shrink-0 font-medium" style={{ color: `var(--curve-${home + 1}-ink)` }}>
                                                        {rush.bins[home]}
                                                    </span>
                                                </dt>
                                                <dd className={`mt-0.5 text-xs ${muted}`}>
                                                    <Rich text={why} />
                                                </dd>
                                            </div>
                                        );
                                    })}
                                </dl>
                            </section>
                        )}
                    </>
                ) : (
                    <>
                        <div className={`flex items-center justify-between text-sm tabular-nums ${muted}`}>
                            <span className="inline-flex items-center whitespace-pre">
                                <Odometer value={round ? SIZE - round.left.length : 0} decimals={0} places={String(round ? SIZE - round.left.length : 0).length} />
                                <span>{` / ${SIZE}`}</span>
                            </span>
                            {round && <Clock from={round.from - round.fines * FINE} />}
                        </div>
                        <div className="rush-card">
                            <p ref={card} key={now} className={round ? 'view-enter-forward' : undefined}>
                                <Rich text={now === undefined ? rush.ask : rush.items[now][0]} />
                            </p>
                        </div>
                        {round ? (
                            <div className="rush-bins" style={{ '--bins': rush.bins.length } as CSSProperties}>
                                {rush.bins.map((b, i) => (
                                    <button key={b} type="button" className="rush-bin" style={ink(i + 1)} onClick={() => put(i)}>
                                        {b}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <button type="button" className="btn-primary !h-12 w-full" onClick={start}>
                                开始
                            </button>
                        )}
                        <p className={`mt-4 min-h-10 text-xs ${muted}`} aria-live="polite">
                            <Rich text={says} />
                        </p>
                    </>
                )}
            </div>
        </>
    );
}

function Clock({ from }: { from: number }) {
    const [, tick] = useState(0);
    useEffect(() => {
        const t = setInterval(() => tick(n => n + 1), 100);
        return () => clearInterval(t);
    }, []);
    return <span>{secondsText(Math.max(0, Date.now() - from))}</span>;
}
