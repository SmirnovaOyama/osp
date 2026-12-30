import { useState } from 'react';
import { MemMap, Note, Stats, ink, useGoal } from '../../kit';
import { SPACE, deck } from './be-cpu.sim';

/* The reader is the hardware: with the mode bit and the bounds in front of
   them, each instruction runs or is stopped. One let through does its harm. */

export default function BeCpu() {
    const [seed] = useState(() => 1 + Math.floor(Math.random() * 9999));
    const [n, setN] = useState(0);
    const [streak, setStreak] = useState(0);
    const [last, setLast] = useState<{ says: string; tone: 'good' | 'bad' }>();
    /** One was judged wrong, and the machine stands still over it. */
    const [broke, setBroke] = useState(false);
    const [met, setMet] = useState({ harm: false, bound: false });
    const card = deck(seed, Math.floor(n / 10))[n % 10];
    const user = card.mode === 1;
    useGoal(0, streak >= 10);
    useGoal(1, met.harm);
    useGoal(2, met.bound);

    const judge = (stop: boolean) => {
        if (stop === card.stop) {
            setLast({ says: `硬件${stop ? '拦截' : '执行'}了 \`${card.code}\`。${card.why}`, tone: 'good' });
            setStreak(streak + 1);
            setN(n + 1);
            if (stop && card.at !== undefined) setMet({ ...met, bound: true });
        } else {
            setLast({ says: `${card.harm}${card.why}`, tone: 'bad' });
            setStreak(0);
            setBroke(true);
            if (card.stop) setMet({ ...met, harm: true });
        }
    };
    const on = () => {
        setBroke(false);
        setLast(undefined);
        setN(n + 1);
    };
    return (
        <>
            <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] items-stretch gap-3 @min-[30rem]:grid-cols-[minmax(0,1fr)_12rem]">
                <div className="flex flex-col justify-between rounded-[12px] border border-[var(--border)] p-4" style={ink(user ? 1 : 2)}>
                    <p className="text-sm">{user ? '用户程序' : '操作系统'}</p>
                    <p className="flex items-baseline gap-2.5 text-[var(--c-ink)]">
                        <span className="font-display text-[2.5rem] leading-none font-light tabular-nums">{card.mode}</span>
                        <span className="text-sm font-medium">{user ? '用户态' : '内核态'}</span>
                    </p>
                    <div>
                        <p className="font-mono text-[0.9375rem] leading-6 break-words @min-[30rem]:text-xl @min-[30rem]:leading-7">{card.code}</p>
                        <p className="mt-1 min-h-[2.75rem] text-sm text-[var(--text-muted)] @min-[30rem]:min-h-0">{card.says}</p>
                    </div>
                </div>
                <MemMap
                    size={1200}
                    h={236}
                    unit="KB"
                    segs={[
                        { id: 'user', from: SPACE[0], len: SPACE[1] - SPACE[0], name: '用户空间', k: 1 },
                        { id: 'low', from: 0, len: SPACE[0], name: '系统', k: 2 },
                        { id: 'high', from: SPACE[1], len: 1200 - SPACE[1], name: '其他程序', k: 3 },
                    ]}
                />
            </div>
            <div className="grid grid-cols-2 gap-2">
                {broke ? (
                    <button type="button" className="btn-primary col-span-2" onClick={on}>
                        重新启动
                    </button>
                ) : (
                    <>
                        <button type="button" className="btn-secondary" onClick={() => judge(false)}>
                            执行
                        </button>
                        <button type="button" className="btn-secondary" onClick={() => judge(true)}>
                            拦截
                        </button>
                    </>
                )}
            </div>
            <Note lines={3} tone={last?.tone}>
                {last?.says}
            </Note>
            <Stats
                items={[
                    { name: '连续正确', value: streak, unit: '条' },
                    { name: '已经判断', value: n, unit: '条' },
                ]}
            />
        </>
    );
}
