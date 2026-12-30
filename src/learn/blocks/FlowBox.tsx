import { useMemo } from 'react';
import { Rich } from '../../components/Rich';
import { Carried, Graph } from '../kit/graph';
import { Say, StepBar, useSteps } from '../kit/steps';
import type { Flow } from '../types';

/** Boxes, and what goes between them, a step at a time. */
export function FlowBox({ flow }: { flow: Flow }) {
    const s = useSteps(flow.steps.length, { ms: 1900, run: flow });
    const step = flow.steps[s.at];
    // What each box says by now: the latest words given to it.
    const subs = useMemo(() => {
        const out: Record<string, string>[] = [];
        let now: Record<string, string> = Object.fromEntries(flow.nodes.flatMap(n => (n.sub ? [[n.id, n.sub]] : [])));
        for (const st of flow.steps) out.push((now = { ...now, ...st.set }));
        return out;
    }, [flow]);
    const on = step.on ?? (step.go ? [step.go[1]] : []);
    const roomy = new Set(subs.flatMap(x => Object.keys(x)));
    const nodes = flow.nodes.map(n => ({ ...n, sub: roomy.has(n.id) ? subs[s.at][n.id] || ' ' : undefined, tone: on.includes(n.id) ? ('on' as const) : undefined }));
    const by = (id: string) => nodes.find(n => n.id === id)!;
    const joins = (e: [string, string]) => !!step.go && ((e[0] === step.go[0] && e[1] === step.go[1]) || (e[0] === step.go[1] && e[1] === step.go[0]));
    return (
        <section className="lab" aria-label={flow.name}>
            <header className="lab-head">
                <h3>{flow.name}</h3>
            </header>
            <div className="lab-body">
                <Graph h={flow.h} nodes={nodes} bands={flow.bands} edges={(flow.edges ?? []).map(e => ({ from: e[0], to: e[1], plain: !flow.arrows, tone: joins(e) ? ('on' as const) : undefined }))}>
                    {step.go && step.carry && (
                        <Carried from={by(step.go[0])} to={by(step.go[1])} step={s.at}>
                            {step.carry}
                        </Carried>
                    )}
                </Graph>
                <Say at={s.at} all={flow.steps.map((x, i) => <Rich key={i} text={x.say} />)} />
                <StepBar s={s} />
            </div>
        </section>
    );
}
