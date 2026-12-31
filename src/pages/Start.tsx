import { useEffect, type CSSProperties, type ReactNode } from 'react';
import logo from '../assets/logo.png';
import KeptImage from '../components/KeptImage';
import PixelLights from '../components/PixelLights';
import PixelSnow from '../components/PixelSnow';
import { ArrowLeft } from '../components/icons';
import { useRecords } from '../lib/carry';
import { kept } from '../lib/kept';
import { nothing } from '../lib/records';
import { backOr, go, useRoute } from '../lib/router';
import { useTitle } from '../lib/title';
import { useNextLesson } from './learn/shared';

/* What someone new sees first, where Journal has its introduction: how to
   learn here, a step under a step, and the two ways in. Each picture is a
   piece of the site as if printed, and on it the one mark a pen makes there:
   a line under a phrase, an arrow, a loop, a tick. It's one pen, and it goes
   down the list. Two of the steps are taken elsewhere, and say where. */

const MET = 'os-quiz.met.v1';
const met = kept<boolean>(MET, false, raw => raw === true);
/** Storage that can't be read would show this on every visit: it isn't shown at all. */
const shut = (() => {
    try {
        localStorage.getItem(MET);
        return false;
    } catch {
        return true;
    }
})();

/** Whether whoever is here is new: nothing done yet, and no other page seen. */
export function useStranger(): boolean {
    const { page } = useRoute();
    const known = met.use();
    const none = nothing(useRecords());
    const inside = !none || !['home', 'start', 'import'].includes(page);
    useEffect(() => {
        if (inside && !met.get()) met.set(true);
    }, [inside]);
    return !shut && !known && none;
}

/** One stroke of the pen: `at` and `takes` are in ms, from when it comes to this picture. */
const pen = (d: string, at = 0, takes = 340) => <path className="start-pen" pathLength={1} d={d} style={{ '--at': `${at}ms`, '--takes': `${takes}ms` } as CSSProperties} />;

const STEPS: { name: string; does: string; art: ReactNode }[] = [
    {
        name: '观看网课',
        does: '读者可以在 B 站上观看网课视频',
        art: (
            <>
                <rect x="12.5" y="13.5" width="31" height="22" rx="3.5" />
                <path d="M12.5 42.5H22M28 42.5H43.5" />
                <circle cx="25" cy="42.5" r="2.25" />
                {pen('M25.1 19.7c.2 3.2.2 6.4-.1 9.7 3-1.4 5.8-3 8.4-4.9-2.6-1.8-5.4-3.4-8.7-4.9')}
            </>
        ),
    },
    {
        name: '阅读课文',
        does: '课文讲解原理，并在文中提出问题',
        art: (
            <>
                <path d="M13.5 14.5H42.5M13.5 22H42.5M13.5 35H42.5M13.5 42.5H31" />
                {pen('M19.6 28c1.2-2.3 2.7-2.3 3.9 0s2.7 2.3 3.9 0 2.7-2.3 3.9 0 2.7 2.3 3.9 0 2.7-2.3 3.9 0 2.3 2.2 3.4.3')}
            </>
        ),
    },
    {
        name: '操作实验',
        does: '引导逐步提出问题，读者动手解答',
        art: (
            <>
                <rect x="12.5" y="13.5" width="13" height="7.5" rx="2.5" />
                <rect x="19.5" y="24.25" width="9.5" height="7.5" rx="2.5" />
                <rect x="30.5" y="35" width="13" height="7.5" rx="2.5" />
                {pen('M29.2 17c5.9-.2 9.1 4 8.6 13.6')}
                {pen('M34 27.2c1.5.9 2.8 2.1 3.7 3.7 1-1.6 2.2-2.8 3.7-3.7', 300, 140)}
            </>
        ),
    },
    {
        name: '完成习题',
        does: '每道选择题都附有逐项解析',
        art: (
            <>
                {['A', 'B', 'C', 'D'].map((x, i) => (
                    <text key={x} x={i % 2 ? 36 : 17.5} y={i < 2 ? 24.5 : 43}>
                        {x}
                    </text>
                ))}
                {pen('M39.5 12.2c-5.4-1.9-11.8 1.5-12.1 7.8-.2 5.9 4.3 9.3 9.1 9 5.2-.4 8.5-4.5 8-9.6-.4-4.7-4.6-7.9-10.3-7.1')}
            </>
        ),
    },
    {
        name: '购买习题',
        does: '读者可以在拼多多上购买更多习题',
        art: (
            <>
                <rect x="15.5" y="12" width="25" height="32" rx="3.5" />
                <path d="M21 12V44" />
                {pen('M25.7 19.3c1.6 2.7 3.3 5.3 5.1 7.9 1.7-2.5 3.3-5.2 4.8-8', 0, 150)}
                {pen('M30.8 27.2c.1 3.2.1 6.4-.1 9.7', 150, 90)}
                {pen('M26.2 28.9c3-.2 6.1-.3 9.2-.2', 240, 80)}
                {pen('M26.3 33c3-.2 6-.3 9-.2', 320, 80)}
            </>
        ),
    },
    {
        name: '重做错题',
        does: '网站收录错题，供读者再次练习',
        art: (
            <>
                <path d="M41.5 28A13.5 13.5 0 1 1 28 14.5c4.2 0 7.9 1.7 10.7 4.7l2.8 2.9M41.5 15.3v6.8h-6.8" />
                {pen('M22 28.6c1.6 1.2 2.9 2.6 3.9 4.3 1.7-3.8 3.9-6.9 6.6-9.3')}
            </>
        ),
    },
];

export function Start({ again }: { again: boolean }) {
    const next = useNextLesson();
    useTitle(again ? '学习步骤' : undefined);
    return (
        <div className="start main-view scrollbar-hide">
            <PixelSnow />
            <PixelLights />
            <header className="start-top">
                {again && (
                    <button type="button" className="btn-ghost !px-2 -ms-2" onClick={() => backOr({ page: 'settings', sub: 'about' })} aria-label="返回">
                        <ArrowLeft size={22} />
                    </button>
                )}
                <KeptImage id="start-logo" src={logo} width={30} height={30} className="size-[30px] rounded-full" />
                <span className="text-xl leading-none tracking-[-0.02em]">
                    <span className="font-medium">Oyama</span> <span className="text-[var(--text-muted)]">Osp</span>
                </span>
            </header>
            <main className="start-main">
                <h1 className="font-display text-[1.625rem] font-semibold leading-8 tracking-[-0.02em]">学习操作系统分为六个步骤</h1>
                <ol className="start-steps">
                    {STEPS.map((s, i) => (
                        <li key={s.name} style={{ '--i': i } as CSSProperties}>
                            <svg viewBox="0 0 56 56" className="start-pic" aria-hidden="true">
                                {s.art}
                            </svg>
                            <span>
                                <span className="block text-sm font-semibold">{s.name}</span>
                                <span className="mt-0.5 block text-xs text-[var(--text-muted)]">{s.does}</span>
                            </span>
                        </li>
                    ))}
                </ol>
                <div className="start-keys">
                    <button type="button" className="btn-primary" onClick={() => go({ page: 'lesson', id: next?.id ?? 1, lesson: next?.n ?? 1 }, { replace: true })}>
                        开始学习
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => go({ page: 'import' })}>
                        导入学习进程
                    </button>
                </div>
            </main>
        </div>
    );
}
