import { Component, createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import { Retry } from '../../components/icons';
import { Rich } from '../../components/Rich';
import Tick from '../../components/Tick';
import { play } from '../../lib/sound';
import { forget } from '../drafts';
import { reachGoal, recordBest, useProgress } from '../progress';
import type { LabInfo } from '../types';
import { LabName } from './name';

/* A lab: something to work, in a frame of its own, with its tasks under its
   name. The frame knows which lab it is, so what's inside only says which
   task has been done (useGoal) or what the score was (useBest). */

interface LabApi {
    goals: readonly number[];
    reach: (i: number) => void;
    best?: number;
    record: (value: number, better: 'low' | 'high') => void;
    /** Which level is being played, counted from 0, and how many there are. */
    level: number;
    levels: number;
    go: (level: number) => void;
    /** Says that the tasks are levels, to be gone to by pressing them. */
    inLevels: () => void;
}
const Api = createContext<LabApi>({ goals: [], reach: () => undefined, record: () => undefined, level: 0, levels: 0, go: () => undefined, inLevels: () => undefined });

/** Task `i` (counted from 0) is done as soon as `when` holds. */
export function useGoal(i: number, when: boolean) {
    const { reach } = useContext(Api);
    const go = useRef(reach);
    go.current = reach;
    useEffect(() => {
        if (when) go.current(i);
    }, [i, when]);
}

/** For a task done in passing: `reach(1)`, from a press or an effect. */
export const useLab = () => useContext(Api);

/** For a lab in levels, one for each of its goals: the goals over it are pressed to go to one. */
export function useLevel(): [level: number, go: (level: number) => void] {
    const { level, go, inLevels } = useContext(Api);
    useLayoutEffect(inLevels, [inLevels]);
    return [level, go];
}

/** The best score so far, and what records another. */
export function useBest(better: 'low' | 'high'): [best: number | undefined, record: (value: number) => void] {
    const { best, record } = useContext(Api);
    return [best, value => record(value, better)];
}

export function LabFrame({ chapter, info, View }: { chapter: number; info: LabInfo; View?: ComponentType }) {
    const key = `${chapter}.${info.id}`;
    const mine = useProgress().solved[key];
    const [run, setRun] = useState(0);
    const goals = mine?.goals;
    const best = mine?.best;
    const levels = info.goals?.length ?? 0;
    const [levelled, setLevelled] = useState(false);
    // It opens at the first one that hasn't been solved.
    const [level, setLevel] = useState(() => Math.max(0, (info.goals ?? []).findIndex((_, i) => !goals?.includes(i))));
    const api = useMemo<LabApi>(
        () => ({
            goals: goals ?? [],
            best,
            reach: i => {
                play('done');
                reachGoal(key, i);
            },
            record: (v, better) => recordBest(key, v, better),
            level,
            levels,
            go: i => {
                play('page');
                setLevel(i);
            },
            inLevels: () => setLevelled(true),
        }),
        [key, goals, best, level, levels],
    );
    return (
        <section className="lab" aria-label={info.name} data-lab={info.id}>
            <header className="lab-head">
                <h3>{info.name}</h3>
                <button type="button" className="lab-icon tap-target" aria-label="重新开始" title="重新开始" onClick={() => {
                        forget(key);
                        setRun(r => r + 1);
                    }}>
                    <Retry size={18} />
                </button>
            </header>
            {info.goals && (
                <ol className="lab-goals">
                    {info.goals.map((g, i) => {
                        const inside = (
                            <>
                                <span className="lab-box">
                                    <Tick on={!!goals?.includes(i)} size={14} strokeWidth={2.5} tone="current" />
                                </span>
                                <span>{g}</span>
                            </>
                        );
                        return (
                            <li key={g} data-done={goals?.includes(i) || undefined}>
                                {levelled ? (
                                    <button type="button" aria-current={i === level ? 'step' : undefined} onClick={() => i !== level && api.go(i)}>
                                        {inside}
                                    </button>
                                ) : (
                                    inside
                                )}
                            </li>
                        );
                    })}
                </ol>
            )}
            <LabName.Provider value={key}>
                <Api.Provider value={api}>
                    <Guard key={run} name={info.name}>
                        <div className="lab-body">{View && <View />}</div>
                    </Guard>
                </Api.Provider>
            </LabName.Provider>
        </section>
    );
}

/** One lab that fails takes nothing else on the page with it. */
class Guard extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError = () => ({ failed: true });
    componentDidCatch(e: unknown) {
        console.error(`实验「${this.props.name}」出错`, e);
    }
    render() {
        return this.state.failed ? <p className="lab-body text-sm text-[var(--text-muted)]">页面未能载入这个实验。</p> : this.props.children;
    }
}

/** Where a lab draws: as tall as `h` whatever is in it, so nothing under it moves. */
export const Stage = ({ h, children, className = '', style }: { h?: number; children: ReactNode; className?: string; style?: CSSProperties }) => (
    <div className={`lab-stage ${className}`} style={{ ...(h ? { height: h } : null), ...style }}>
        {children}
    </div>
);

/** Buttons and choices in a row, wrapping where there's no room. */
export const Row = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`lab-row ${className}`}>{children}</div>;

/** Sliders and steppers: one under another on a phone, two beside each other with room. */
export const Panel = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`lab-panel ${className}`}>{children}</div>;

/** What has just come of it, in a space kept for `lines` lines of words. */
export function Note({ children, lines = 2, tone }: { children?: ReactNode; lines?: number; tone?: 'good' | 'bad' }) {
    const said = useRef(children);
    useEffect(() => {
        if (said.current !== children && tone === 'bad') play('wrong');
        said.current = children;
    }, [children, tone]);
    return (
        <p className="lab-note" data-tone={tone} style={{ '--lines': lines } as CSSProperties} aria-live="polite">
            {typeof children === 'string' ? <Rich text={children} /> : children}
        </p>
    );
}

/** A small heading inside a lab. */
export const Label = ({ children }: { children: ReactNode }) => <p className="lab-label">{children}</p>;
