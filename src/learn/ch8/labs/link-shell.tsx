import { useMemo } from 'react';
import { Console, ENTER, Foot, RUB, ink, useDraft, useLevel, type PadKey } from '../../kit';
import { namesIn } from '../../lang/unix';
import { judge, LEVELS, SIZE, type Run } from './link-shell.sim';

/* The names of the files are the command line's affair. The disk above it knows
   none: it shows what lies there, under which number, and how many names still
   lead to it, which is all that decides whether it stays. */

const word = (text: string): PadKey => ({ text: `${text} `, show: text });
const all = (text: string): PadKey[] => text.split(' ').map(t => (/\/$/.test(t) ? t : word(t)));
const KEYS: readonly PadKey[][] = [
    [...all('ls -l -i cp rm df'), { text: 'find / ', show: 'find' }, ...all('-inum /归档/ /相机/ 录像 论文 会议 讲座 照片 .')],
    [...all('ls -l -i cat cp mv rm echo >>'), ...all('/归档/ 论文 旧稿 新稿 第三章')],
    [...all('ls -l -i cat cp rm cd ln -s save'), ...all('论文 桌面/ ../ /甲/')],
    // A number may be followed by more of a path.
    [...all('ls cat cp ps lsof kill df'), '/proc/', '/fd/', '41', '57', '63', '3', { text: ' > ', show: '>' }, word('论文')],
].map(keys => [...keys, ENTER, RUB]);

const Disk = ({ runs, used }: { runs: readonly Run[]; used: number }) => (
    <div className="grid gap-1.5">
        <p className="lab-label flex justify-between">
            <span>磁盘</span>
            <span className="tabular-nums">
                已用 {used} / {SIZE} 块
            </span>
        </p>
        <div
            className="relative h-11 overflow-hidden rounded-[8px] bg-[var(--surface-muted)]"
            role="img"
            aria-label={runs
                .filter(r => r.told)
                .map(r => `${r.id} 号文件，链接数 ${r.names}`)
                .join('；')}
        >
            {runs.map(r => (
                <span
                    key={`${r.id} ${r.from}`}
                    className="absolute inset-y-0 grid content-center overflow-hidden rounded-[4px] text-center text-xs leading-4 whitespace-nowrap tabular-nums transition-[width] duration-300"
                    style={{ ...ink(r.k), left: `${(r.from / SIZE) * 100}%`, width: `calc(${(r.len / SIZE) * 100}% - 1px)`, backgroundColor: r.k ? 'color-mix(in oklab, var(--c) 22%, var(--bg))' : 'color-mix(in oklab, var(--text-muted) 40%, var(--bg))', color: 'var(--c-ink, var(--c))' }}
                >
                    {r.told && r.len > 7 && (
                        <>
                            <span className="font-semibold">{r.id} 号</span>
                            <span>链接数 {r.names}</span>
                        </>
                    )}
                </span>
            ))}
        </div>
    </div>
);

function Play({ level }: { level: number }) {
    const l = LEVELS[level];
    const [text, keep] = useDraft(String(level), '');
    const lines = useMemo(() => text.split('\n').filter(Boolean), [text]);
    const v = useMemo(() => judge(level, lines), [level, lines]);
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
            <Disk runs={v.runs} used={v.used} />
            <Console name="命令行" title={l.title} prompt={v.prompt} turns={v.turns} rows={9} keys={KEYS[level]} names={namesIn(v.s)} onRun={line => keep([...lines, line].join('\n'))} />
            <Foot won={v.won} says={v.says} turn={lines.length} tone={v.won ? 'good' : v.says && !v.calm ? 'bad' : undefined} hints={l.hints}>
                <button type="button" className="btn-ghost btn-sm" disabled={!lines.length} onClick={() => keep(lines.slice(0, -1).join('\n'))}>
                    撤销
                </button>
            </Foot>
        </div>
    );
}

export default function LinkShell() {
    const [level] = useLevel();
    return <Play key={level} level={level} />;
}
