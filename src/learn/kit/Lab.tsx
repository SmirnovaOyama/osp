import { Component, createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import { Retry } from '../../components/icons';
import { Rich } from '../../components/Rich';
import Tick from '../../components/Tick';
import { reachGoal, recordBest, useProgress } from '../progress';
import type { LabInfo } from '../types';

/* A lab: something to work, in a frame of its own, with its tasks under its
   name. The frame knows which lab it is, so what's inside only says which
   task has been done (useGoal) or what the score was (useBest). */

interface LabApi {
    goals: readonly number[];
    reach: (i: number) => void;
    best?: number;
    record: (value: number, better: 'low' | 'high') => void;
}
const Api = createContext<LabApi>({ goals: [], reach: () => undefined, record: () => undefined });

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

/** The best score so far, and what records another. */
export function useBest(better: 'low' | 'high'): [best: number | undefined, record: (value: number) => void] {
    const { best, record } = useContext(Api);
    return [best, value => record(value, better)];
}

export function LabFrame({ chapter, info, View }: { chapter: number; info: LabInfo; View?: ComponentType }) {
    const key = `${chapter}.${info.id}`;
    const mine = useProgress().labs[key];
    const [run, setRun] = useState(0);
    const goals = mine?.goals;
    const best = mine?.best;
    const api = useMemo<LabApi>(() => ({ goals: goals ?? [], best, reach: i => reachGoal(key, i), record: (v, better) => recordBest(key, v, better) }), [key, goals, best]);
    return (
        <section className="lab" aria-label={info.name} data-lab={info.id}>
            <header className="lab-head">
                <h3>{info.name}</h3>
                <button type="button" className="lab-icon tap-target" aria-label="重新开始" title="重新开始" onClick={() => setRun(r => r + 1)}>
                    <Retry size={18} />
                </button>
            </header>
            {info.goals && (
                <ol className="lab-goals">
                    {info.goals.map((g, i) => (
                        <li key={g} data-done={goals?.includes(i) || undefined}>
                            <span className="lab-box">
                                <Tick on={!!goals?.includes(i)} size={14} strokeWidth={2.5} tone="current" />
                            </span>
                            <span>{g}</span>
                        </li>
                    ))}
                </ol>
            )}
            <Api.Provider value={api}>
                <Guard key={run} name={info.name}>
                    <div className="lab-body">{View && <View />}</div>
                </Guard>
            </Api.Provider>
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
export const Note = ({ children, lines = 2, tone }: { children?: ReactNode; lines?: number; tone?: 'good' | 'bad' }) => (
    <p className="lab-note" data-tone={tone} style={{ minHeight: `${lines * 1.375}rem` }} aria-live="polite">
        {typeof children === 'string' ? <Rich text={children} /> : children}
    </p>
);

/** A small heading inside a lab. */
export const Label = ({ children }: { children: ReactNode }) => <p className="lab-label">{children}</p>;
