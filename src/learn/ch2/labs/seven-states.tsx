import { useMemo, useState } from 'react';
import { Carried, Graph, Note, Segmented, Stats, rand, useGoal, type GraphNode } from '../../kit';
import { FIRST, MOVES, NAME, STATES, fewest, from, key, next, type Move, type State } from './seven-states.sim';

/* A map with seven places on it and no roads. Something happens to a process,
   the reader says where it goes, and a road is there when they were right: in
   the end the whole figure is one they drew. Then they walk it themselves. */

const WANT = 10;
const LEAST = fewest().length - 1;
const AT: Record<State, [x: number, y: number]> = {
    end: [13, 26],
    run: [47, 26],
    new: [86, 26],
    ready: [47, 120],
    readyS: [86, 120],
    block: [47, 214],
    blockS: [86, 214],
};
/** How far a road swings aside: where two lie side by side, or something's in the way. */
const BEND: Record<string, number> = { 'ready>run': 8, 'run>ready': 8, 'ready>readyS': 8, 'readyS>ready': 8, 'block>blockS': 8, 'blockS>block': 8, 'run>block': 60 };
const place = (s: State): GraphNode => ({ id: s, x: AT[s][0], y: AT[s][1], w: 72, h: 38, name: NAME[s] });

interface Judged {
    move: Move;
    /** Where the reader said it goes. */
    said: State;
}

export default function SevenStates() {
    const [page, setPage] = useState<'judge' | 'walk'>('judge');
    const [seed] = useState(() => 1 + Math.floor(Math.random() * 1e6));
    const [n, setN] = useState(0);
    const [who, setWho] = useState(1);
    const [at, setAt] = useState<State | null>(null);
    const [drawn, setDrawn] = useState<ReadonlySet<string>>(new Set());
    const [row, setRow] = useState(0);
    const [last, setLast] = useState<Judged | null>(null);
    const [way, setWay] = useState<State[]>(['new']);

    const ask = useMemo(() => next(at, drawn, rand(seed + n * 101)), [at, drawn, seed, n]);
    const judging = page === 'judge';
    const here = judging ? at : way[way.length - 1];
    const steps = way.length - 1;
    const over = !judging && here === 'end';
    const seen = new Set(way);
    useGoal(0, row >= WANT);
    useGoal(1, over && seen.size === STATES.length && steps === LEAST);

    const judge = (said: State) => {
        const { move } = ask;
        const right = said === move.to;
        setLast({ move, said });
        setRow(right ? row + 1 : 0);
        if (right && move.name) setDrawn(new Set([...drawn, key(move)]));
        if (move === FIRST && at !== null) setWho(who + 1);
        setAt(move.to);
        setN(n + 1);
    };
    const took = !judging && steps ? MOVES.find(m => m.from === way[steps - 1] && m.to === way[steps]) : judging && last?.move.name && last.move.from !== last.move.to ? last.move : undefined;
    const roads = judging ? drawn : new Set([...drawn, ...way.slice(1).map((s, i) => `${way[i]}>${s}`)]);
    const missed = STATES.filter(s => !seen.has(s)).map(s => NAME[s]);
    const wrong = judging && last && last.said !== last.move.to;
    return (
        <>
            <Segmented
                aria-label="练习方式"
                options={[
                    { id: 'judge', label: '判断去向' },
                    { id: 'walk', label: '选择事件' },
                ]}
                value={page}
                onChange={setPage}
            />
            <div className="grid h-20 items-center">
                {judging ? (
                    <p className="text-lg leading-7 font-semibold" aria-live="polite">
                        {ask.say}
                    </p>
                ) : over ? (
                    <div>
                        <button type="button" className="btn-secondary btn-sm" onClick={() => setWay(['new'])}>
                            重新开始
                        </button>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-2">
                        {from(here!).map(m => (
                            <button key={key(m)} type="button" className="btn-secondary h-9 text-sm" onClick={() => setWay([...way, m.to])}>
                                {m.from === 'new' ? (m.to === 'ready' ? '内存充足' : '内存不足') : m.name}
                            </button>
                        ))}
                    </div>
                )}
            </div>
            <Graph
                h={240}
                label={[...roads].map(k => k.split('>').map(s => NAME[s as State]).join(' 到 ')).join('；') || '七个状态'}
                nodes={STATES.map(s => ({
                    ...place(s),
                    tone: here === s ? 'on' : wrong && last.said === s ? 'bad' : !judging && seen.has(s) ? 'good' : undefined,
                    sub: here === s && judging ? `P${who}` : undefined,
                }))}
                edges={MOVES.filter(m => roads.has(key(m))).map(m => ({ from: m.from, to: m.to, bend: BEND[key(m)], tone: took === m ? 'on' : undefined }))}
                onNode={judging ? id => judge(id as State) : undefined}
            >
                {took && (
                    <Carried from={place(took.from)} to={place(took.to)} step={judging ? n : `w${steps}`}>
                        {took.name}
                    </Carried>
                )}
            </Graph>
            <Note lines={3} tone={wrong ? 'bad' : over && !missed.length && steps === LEAST ? 'good' : undefined}>
                {judging ? (last ? (wrong ? `该进程应当${last.move.from === last.move.to ? '留在' : '转入'}${NAME[last.move.to]}状态。${last.move.why}` : last.move.why) : undefined) : over ? (missed.length ? `该进程尚未经过${missed.join('、')}状态。` : steps > LEAST ? `该进程用 ${steps} 次转换经过了七种状态，次数仍可减少。` : `该进程用 ${steps} 次转换经过了七种状态，次数已经最少。`) : undefined}
            </Note>
            <Stats
                cols={2}
                items={
                    judging
                        ? [
                              { name: '连续正确', value: row, unit: '次' },
                              { name: '已绘箭头', value: drawn.size, unit: `/ ${MOVES.length} 支` },
                          ]
                        : [
                              { name: '转换次数', value: steps, unit: '次' },
                              { name: '经过状态', value: seen.size, unit: `/ ${STATES.length} 种` },
                          ]
                }
            />
        </>
    );
}
