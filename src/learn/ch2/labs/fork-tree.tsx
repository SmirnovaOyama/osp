import { useMemo } from 'react';
import { CodePad, ENTER, Foot, Graph, RUB, RunRow, play, useDraft, useLevel, useReel, useSpoken, type GraphNode, type PadKey, type Speech } from '../../kit';
import { grow, judge, lay, LEVELS, written } from './fork-tree.sim';

/* The reader writes a program that forks, and it is run: every process there
   is goes through its next fork at once, so a line may be gone through by
   eight of them in the same beat. Where a shape is asked for, its outline is
   there from the first, to be filled and not to be run over. */

const H = 208;
const KEYS: readonly PadKey[] = ['fork()', { text: 'if (│) ', show: 'if' }, { text: 'for (int i = 0; i < │; i++) ', show: 'for' }, 'break;', 'exit(0);', { text: ' == 0', show: '== 0' }, { text: ' && ', show: '&&' }, { text: ' || ', show: '||' }, '!', ';', { text: '{│}', show: '{ }' }, ENTER, RUB];
const FORKS: Speech = {
    head: '进程 P1 开始执行',
    says: { fork: '创建一个子进程的结果', 'fork;': '创建一个子进程', 'fork() == 0': '创建一个子进程后，执行者是子进程', 'fork() != 0': '创建一个子进程后，执行者是父进程', 'exit(0);': '进程终止' },
    also: ['fork();', 'fork() == 0', 'fork() != 0'],
};
/** In the last level they all stand in one expression. */
const ONCE: Speech = { ...FORKS, but: ['if (│) ', 'for (int i = 0; i < │; i++) ', 'break;', 'exit(0);'], also: ['fork();', '│ && │;', '│ || │;'] };

function Play({ level }: { level: number }) {
    const task = LEVELS[level];
    const [code, setCode] = useDraft(String(level), task.start);
    const say = useSpoken();
    const run = useMemo(() => {
        const g = grow(code);
        return { ...g, ...judge(task, code, g), drawn: lay(g.parents, task.want) };
    }, [code, task]);
    const { beats } = run;
    const reel = useReel(run.fault ? 0 : beats.length - 1, 780, at => play(beats[at].parents.length > beats[at - 1].parents.length ? 'place' : 'tick'));
    const { over } = reel;
    const at = reel.at ?? 0;
    const now = reel.at !== undefined && !run.fault ? beats[at] : undefined;
    const { places, wide, deep } = now ? run.drawn : lay([-1], task.want);
    const there = now?.parents.length ?? 1;
    const won = over && run.won;
    const w = Math.min(40, Math.max(26, 250 / wide));
    const nodes = places.flatMap((p, i): GraphNode[] => {
        const born = p.who !== undefined && p.who < there;
        if (!born && !(p.wanted && task.want)) return [];
        const fresh = born && !over && at > 0 && p.who! >= beats[at - 1].parents.length;
        return [{ id: String(i), x: p.x * 100, y: w / 2 + 2 + deep_(p.deep, deep, w), shape: 'round', w, ghost: !born, name: born ? `P${p.who! + 1}` : '', tone: !born ? undefined : won ? 'good' : !p.wanted ? 'bad' : fresh ? 'on' : undefined, says: born ? undefined : '尚未产生的进程' }];
    });
    const drawn = new Set(nodes.map(n => n.id));
    const edit = (next: string) => {
        setCode(next);
        reel.clear();
    };
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5 @min-[30rem]:grid-cols-2">
                <CodePad
                    name="创建进程的程序"
                    value={code}
                    onChange={edit}
                    rows={5}
                    keys={KEYS}
                    speech={level === 3 ? ONCE : FORKS}
                    fault={over ? run.fault?.line : undefined}
                    at={now && at < beats.length - 1 ? beats[at + 1].lines.map(([line, many, forks]) => ({ line, name: `×${many}`, tone: 'on', ...(level === 3 && { calls: forks.map(n => ['fork', n] as const) }) })) : []}
                    onRun={reel.start}
                />
                <div className="self-center">
                    <p className="flex justify-between text-[0.8125rem] leading-5 text-[var(--text-muted)] tabular-nums">
                        <span>
                            进程 {there} / {task.many} 个
                        </span>
                        {task.forks && (
                            <span>
                                {say ? '「创建一个子进程」' : <>写出的 <code>fork()</code></>} {written(code, 'fork')} / {task.forks}
                            </span>
                        )}
                    </p>
                    <Graph h={H} label="进程树" nodes={nodes} edges={places.flatMap((p, i) => (p.parent >= 0 && drawn.has(String(i)) && drawn.has(String(p.parent)) ? [{ from: String(p.parent), to: String(i), plain: true, dash: nodes.find(n => n.id === String(i))?.ghost, tone: p.wanted || won ? undefined : ('bad' as const) }] : []))} />
                </div>
            </div>
            <Foot won={won} says={over ? run.says : undefined} tone={over ? (won ? 'good' : 'bad') : undefined} hints={task.hints}>
                <RunRow reel={reel}>执行</RunRow>
                <button type="button" data-undo="" className="btn-ghost btn-sm" disabled={code === task.start || reel.running} onClick={() => edit(task.start)}>
                    还原
                </button>
            </Foot>
        </div>
    );
}
const deep_ = (d: number, deepest: number, w: number) => (deepest ? d * Math.min(62, (H - w - 6) / deepest) : 0);

export default function ForkTree() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
