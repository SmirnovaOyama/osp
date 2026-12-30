import { Fragment, useState } from 'react';
import { Bars, Cells, Note, Row, Segmented, Stats, useGoal, type CellItem } from '../../kit';
import { LEVELS, SECTORS, TRACKS, aim, create, load, look, save, seek, start, turn, write, writeBlock, writeFile, type Block, type Level, type State } from './write-word.sim';

/* The same word goes on the same disk from four heights, and the reader does
   whatever nobody underneath does for them. */

const NAMES: Record<Level, string> = { bare: '裸机', io: 'I/O 软件', file: '文件系统', window: '窗口' };
const COLOR: Record<string, number> = { 论文: 2, 照片: 4, 账本: 6 };

const cell = (b: Block, at: number): CellItem => {
    if (b.now === 'word') return { label: '猫', tone: b.owner ? 'bad' : 'good', says: `${at} 号盘块，已写入「猫」字` };
    if (b.now === 'zero') return { label: '000', tone: 'bad', says: `${at} 号盘块，内容全部为 0` };
    return b.owner ? { label: b.owner, k: COLOR[b.owner], says: `${at} 号盘块，存放「${b.owner}」的第 ${b.part} 块` } : { label: '', says: `${at} 号盘块，空闲` };
};

export default function WriteWord() {
    const [s, set] = useState<State>(() => start('bare'));
    const [done, setDone] = useState<Partial<Record<Level, number>>>({});
    useGoal(0, s.level === 'bare' && s.won);
    useGoal(1, s.level === 'io' && s.spoilt);
    useGoal(2, LEVELS.every(l => done[l]));

    const act = (move: (s: State) => State) => {
        const next = move(s);
        set(next);
        if (next.won) setDone({ ...done, [next.level]: Math.min(done[next.level] ?? Infinity, next.steps) });
    };
    const key = (name: string, move: (s: State) => State, off = false, span = 'col-span-3') => (
        <button key={name} type="button" className={`btn-secondary btn-sm ${span}`} disabled={s.won || off} onClick={() => act(move)}>
            {name}
        </button>
    );
    const aims = (s.level === 'bare' || s.level === 'io') && !s.won;
    const low = s.level === 'bare';
    return (
        <>
            <Segmented aria-label="机器的层次" options={LEVELS.map(id => ({ id, label: NAMES[id] }))} value={s.level} onChange={l => set(start(l))} />
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5">
                {Array.from({ length: TRACKS }, (_, t) => (
                    <Fragment key={t}>
                        <span className="text-xs tabular-nums text-[var(--text-muted)]">磁道 {t}</span>
                        <Cells
                            cols={SECTORS}
                            label={`${t} 号磁道`}
                            items={s.disk.slice(t * SECTORS, (t + 1) * SECTORS).map((b, i) => cell(b, t * SECTORS + i))}
                            onPick={aims ? i => act(x => aim(x, t * SECTORS + i)) : undefined}
                            picked={aims && s.target !== undefined && Math.floor(s.target / SECTORS) === t ? s.target % SECTORS : undefined}
                        />
                    </Fragment>
                ))}
            </div>
            <Stats
                cols={4}
                items={[
                    { name: '状态', value: low ? (s.seen ?? '—') : '闲' },
                    { name: '磁道', value: String(s.track) },
                    { name: '扇区', value: String(s.sector) },
                    { name: '数据', value: s.loaded ? '猫' : '空' },
                ]}
            />
            <div className="grid min-h-[4.5rem] grid-cols-6 content-start gap-2">
                {low && [key('查状态', look, false, 'col-span-2'), key('寻道', seek, s.target === undefined, 'col-span-2'), key('选扇区', turn, s.target === undefined, 'col-span-2'), key('送数据', load), key('写入', write)]}
                {s.level === 'io' && key(`写入 ${s.target ?? '?'} 号盘块`, writeBlock, s.target === undefined, 'col-span-6')}
                {s.level === 'file' && [key('创建「猫.txt」', create), key('写入「猫.txt」', writeFile)]}
                {s.level === 'window' && (
                    <div className="col-span-6 flex items-center justify-between rounded-[12px] border border-[var(--border)] py-2 ps-4 pe-2">
                        <span className="text-sm">猫</span>
                        {key('保存', save)}
                    </div>
                )}
            </div>
            <Note lines={3} tone={s.tone}>
                {s.says}
            </Note>
            <Bars unit="步" max={10} items={LEVELS.map(l => ({ name: NAMES[l], value: l === s.level && !s.won ? s.steps || (done[l] ?? NaN) : (done[l] ?? NaN), tone: l === s.level ? 'on' : undefined }))} />
            <Row>
                <button type="button" className="btn-secondary btn-sm" disabled={!s.steps} onClick={() => set(start(s.level))}>
                    更换磁盘
                </button>
            </Row>
        </>
    );
}
