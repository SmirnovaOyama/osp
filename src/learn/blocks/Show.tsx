import { BlockView, Rich } from '../../components/Rich';
import type { Block as Figure } from '../../data/types';
import { Graph } from '../kit/graph';
import type { Block, Drawing } from '../types';

/** Words and figures that only stand there: what the question bank has, and a drawing of boxes and arrows. */
export const Show = ({ block: b }: { block: Block }) => (typeof b === 'object' && 'graph' in b ? <Drawn d={b.graph} /> : <BlockView block={b as Figure} />);

function Drawn({ d }: { d: Drawing }) {
    const name = (id: string) => d.nodes.find(n => n.id === id)?.name ?? id;
    return (
        <figure className="min-w-0">
            <Graph
                h={d.h}
                label={d.edges.map(([a, b, says]) => `${name(a)} 到 ${name(b)}${says ? `，${says}` : ''}`).join('；')}
                nodes={d.nodes.map(n => ({ ...n, name: n.name ?? n.id, shape: n.round ? 'round' : 'box', w: n.w ?? (n.round ? 40 : 56), h: n.sub ? 44 : n.round ? 40 : 34 }))}
                edges={d.edges.map(([from, to, says]) => ({ from, to, name: says, plain: d.plain }))}
            />
            {d.caption && (
                <figcaption className="q-caption">
                    <Rich text={d.caption} />
                </figcaption>
            )}
        </figure>
    );
}
