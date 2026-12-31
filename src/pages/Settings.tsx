import React, { useId, useState } from 'react';
import { QUESTIONS } from '../data';
import { DangerAsk } from '../components/DangerAsk';
import { Database, General, Info } from '../components/icons';
import PageHeader, { PAGE_COLUMN } from '../components/PageHeader';
import PixelCat from '../components/PixelCat';
import { Roll } from '../components/RollText';
import { rowBleed, settingsSection as section } from '../components/SettingsListItem';
import { FactRow, muted, NavRow, rowBase, rowLabel, rowOff, rowValue, SectionHeading } from '../components/SettingsRows';
import { SettingsTile } from '../components/SettingsTile';
import Switch from '../components/Switch';
import Tabs, { useSwitchAnimation } from '../components/Tabs';
import Tick from '../components/Tick';
import { usePixelCats, type CatStyle } from '../contexts/PixelCatContext';
import { useWide } from '../hooks/useWide';
import { useAllContent } from '../learn/index';
import { clearProgress, useLearnt } from '../learn/progress';
import { camera, sendFile, startOver, takeFile, useRecords } from '../lib/carry';
import { nothing } from '../lib/records';
import { backOr, go, type SettingsSub } from '../lib/router';
import { useChristmas, type ChristmasParts } from '../lib/season';
import { play, useSound } from '../lib/sound';
import { clearAnswers, clearExams, clearSaved, useAnswers, useExams, useSaved, useTheme, type ThemeChoice } from '../lib/store';
import { useTitle } from '../lib/title';

/* Settings, laid out as Journal's: on a phone three groups as tiles, each
   opening its own page; on a wide window the same groups as tabs. */

type Cat = 'general' | 'data' | 'about';
const ORDER: readonly Cat[] = ['general', 'data', 'about'];
const CATS: { id: Cat; label: string; Icon: React.ElementType; hint: string }[] = [
    { id: 'general', label: '通用', Icon: General, hint: '外观、音效、像素猫' },
    { id: 'data', label: '数据', Icon: Database, hint: '导出、导入、清除' },
    { id: 'about', label: '关于', Icon: Info, hint: '题数、学习步骤、快捷键' },
];

function SwitchRow({ label, desc, checked, onChange }: { label: string; desc: string; checked: boolean; onChange: (v: boolean) => void }) {
    const id = useId();
    return (
        <div className={`${rowBase} cursor-default`}>
            <label htmlFor={id} className="cursor-pointer">
                <span className={`block ${rowLabel}`}>{label}</span>
                <span id={`${id}-desc`} className={`block text-xs ${muted} mt-0.5`}>
                    {desc}
                </span>
            </label>
            <Switch id={id} checked={checked} onChange={onChange} label={label} describedBy={`${id}-desc`} />
        </div>
    );
}

/** A row that clears something, asking first in a line under itself. */
function ClearRow({ label, ask, count, unit, message, onClear }: { label: string; ask: string; count: number; unit: string; message: string; onClear: () => void }) {
    const [asking, setAsking] = useState(false);
    return (
        <div>
            <button type="button" onClick={() => setAsking(a => !a)} disabled={!count} className={`${rowBase} ${count ? rowBleed : rowOff}`}>
                <span className={`text-sm ${count ? 'text-[var(--danger)]' : rowLabel}`}>{label}</span>
                {count > 0 && <Roll className={`${rowValue} tabular-nums`} text={`${count} ${unit}`} />}
            </button>
            {asking && count > 0 && (
                <DangerAsk
                    className="mb-3.5"
                    title={ask}
                    message={message}
                    action="清除"
                    onKeep={() => setAsking(false)}
                    onConfirm={() => {
                        onClear();
                        setAsking(false);
                    }}
                />
            )}
        </div>
    );
}

const THEMES: { id: ThemeChoice; label: string }[] = [
    { id: 'light', label: '浅色' },
    { id: 'dark', label: '深色' },
    { id: 'system', label: '跟随系统' },
    { id: 'mono', label: '黑白' },
];
const HATS: { id: ChristmasParts['hat']; label: string }[] = [
    { id: 'holly', label: '冬青帽' },
    { id: 'slouch', label: '歪帽子' },
    { id: 'small', label: '小帽子' },
    { id: 'none', label: '不戴' },
];
const CAT_STYLES: { id: CatStyle; label: string; background: string }[] = [
    {
        id: 'flag',
        label: '旗帜',
        background:
            'linear-gradient(180deg, var(--pixel-blue) 0 20%, var(--pixel-pink) 20% 40%, var(--pixel-white) 40% 60%, var(--pixel-pink) 60% 80%, var(--pixel-blue) 80% 100%)',
    },
    { id: 'blue', label: '蓝色', background: 'var(--pixel-blue)' },
    { id: 'pink', label: '粉色', background: 'var(--pixel-pink)' },
];
const KEYS: [string, [string, string][]][] = [
    [
        '题目',
        [
            ['A B C D，或 1 2 3 4', '选择答案'],
            ['→，或作答之后按回车', '下一题'],
            ['←', '上一题'],
        ],
    ],
    [
        '术语卡',
        [
            ['空格', '翻面'],
            ['→', '已经记住'],
            ['←', '尚不熟悉'],
        ],
    ],
    ['快速分类', [['1 2 3 4', '归入对应的类']]],
];

export function Settings({ sub }: { sub?: SettingsSub }) {
    const wide = useWide();
    const cat: Cat = sub === 'data' || sub === 'about' ? sub : 'general';
    const enter = useSwitchAnimation(cat, ORDER);
    useTitle('设置');

    if (sub === 'appearance') return <Appearance />;
    if (sub === 'keys')
        return (
            <>
                <PageHeader title="快捷键" onBack={() => backOr({ page: 'settings', sub: 'about' })} />
                <div className={`${PAGE_COLUMN} space-y-7 pt-2 pb-8`}>
                    {KEYS.map(([where, keys]) => (
                        <div key={where}>
                            <SectionHeading title={where} />
                            <div className={section}>
                                {keys.map(([key, does]) => (
                                    <FactRow key={key} label={does} value={key} />
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </>
        );

    const content = cat === 'general' ? <GeneralPart /> : cat === 'data' ? <DataPart /> : <AboutPart />;
    if (!wide && sub)
        return (
            <>
                <PageHeader title={CATS.find(c => c.id === cat)!.label} onBack={() => backOr({ page: 'settings' })} />
                <div className={`${PAGE_COLUMN} pt-2 pb-8`}>{content}</div>
            </>
        );
    return (
        <>
            <PageHeader title="设置" />
            <div className={`${PAGE_COLUMN} pb-8`}>
                {wide ? (
                    <>
                        <Tabs tabs={CATS} value={cat} onChange={id => go({ page: 'settings', sub: id }, { replace: true })} className="mb-6" />
                        <div key={cat} className={enter}>
                            {content}
                        </div>
                    </>
                ) : (
                    <div className={section}>
                        {CATS.map(({ id, label, Icon, hint }) => (
                            <SettingsTile key={id} Icon={Icon} label={label} hint={hint} onClick={() => go({ page: 'settings', sub: id })} />
                        ))}
                    </div>
                )}
            </div>
        </>
    );
}

function GeneralPart() {
    const { choice } = useTheme();
    const { showCats, setShowCats, catStyle, setCatStyle } = usePixelCats();
    const christmas = useChristmas();
    const [sound, setSound] = useSound();
    return (
        <div>
            <SectionHeading title="显示" />
            <div className={section}>
                <NavRow label="外观" value={THEMES.find(t => t.id === choice)!.label} onClick={() => go({ page: 'settings', sub: 'appearance' })} />
                {christmas.season && <SwitchRow label="圣诞装饰" desc="圣诞帽、彩灯、雪花和圣诞树，保留至 1 月 6 日" checked={christmas.on} onChange={christmas.set} />}
                {christmas.season && christmas.on && (
                    <>
                        <div className={`${rowBase} cursor-default`}>
                            <span className={rowLabel}>帽子</span>
                            <div className="flex items-center gap-2">
                                {HATS.map(({ id, label }) => (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => christmas.setParts({ hat: id })}
                                        aria-label={label}
                                        title={label}
                                        aria-pressed={christmas.parts.hat === id}
                                        className={`grid h-10 w-12 shrink-0 place-items-end justify-center rounded-[var(--radius-md)] border-(length:--hairline) pb-1.5 ${
                                            christmas.parts.hat === id ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]' : 'border-[var(--border)]'
                                        }`}
                                    >
                                        <PixelCat pose="loaf" size={32} state="napping" hat={id === 'none' ? null : id} force />
                                    </button>
                                ))}
                            </div>
                        </div>
                        <SwitchRow label="像素彩灯" desc="彩灯装饰每一页的顶部" checked={christmas.parts.lights} onChange={v => christmas.setParts({ lights: v })} />
                        <SwitchRow label="像素雪" desc="雪花飘落在标题栏中" checked={christmas.parts.snow} onChange={v => christmas.setParts({ snow: v })} />
                        <SwitchRow label="圣诞树" desc="圣诞树和礼物衬在页面背景中" checked={christmas.parts.tree} onChange={v => christmas.setParts({ tree: v })} />
                    </>
                )}
                <SwitchRow
                    label="音效"
                    desc="实验中的操作发出轻微的声响"
                    checked={sound}
                    onChange={v => {
                        setSound(v);
                        play('switch');
                    }}
                />
                <SwitchRow label="像素猫" desc="搜索页显示像素猫" checked={showCats} onChange={setShowCats} />
                {showCats && (
                    <div className={`${rowBase} cursor-default`}>
                        <span className={rowLabel}>猫的颜色</span>
                        <div className="flex items-center gap-2.5">
                            {CAT_STYLES.map(({ id, label, background }) => (
                                <button
                                    key={id}
                                    type="button"
                                    onClick={() => setCatStyle(id)}
                                    aria-label={label}
                                    title={label}
                                    aria-pressed={catStyle === id}
                                    className={`h-6 w-6 shrink-0 rounded-full border-(length:--hairline) border-[var(--border)] ${
                                        catStyle === id ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg)]' : ''
                                    }`}
                                    style={{ background }}
                                />
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

function DataPart() {
    const { log } = useAnswers();
    const { ids } = useSaved();
    const { past } = useExams();
    const learnt = useLearnt();
    const none = nothing(useRecords());
    const [note, setNote] = useState('');
    const gone = '系统不能恢复已经清除的记录。';
    return (
        <div className="space-y-8">
            <div>
                <SectionHeading title="记录" />
                <div className={section}>
                    <button type="button" onClick={() => void sendFile()} disabled={none} className={`${rowBase} ${none ? rowOff : rowBleed}`}>
                        <span className={rowLabel}>导出文件</span>
                    </button>
                    <label className={`${rowBase} ${rowBleed} cursor-pointer`}>
                        <span className={rowLabel}>导入文件</span>
                        <input
                            type="file"
                            accept="application/json,.json"
                            className="sr-only"
                            onChange={async e => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                if (await takeFile(file)) go({ page: 'import' });
                                else setNote('这个文件不包含本站导出的记录。');
                            }}
                        />
                    </label>
                    <NavRow label="显示二维码" disabled={none} onClick={() => go({ page: 'settings', sub: 'code' })} />
                    <NavRow
                        label="扫描二维码"
                        onClick={() => {
                            startOver();
                            camera.wanted = true;
                            go({ page: 'import' });
                        }}
                    />
                </div>
                {note && (
                    <p className="m-appear text-sm mt-2" role="status">
                        {note}
                    </p>
                )}
            </div>
            <div>
                <SectionHeading title="本机记录" />
                <div className={section}>
                    <ClearRow label="清除做题记录" ask="是否清除做题记录？" count={log.length} unit="次作答" message={`系统将一并清空错题。${gone}`} onClear={clearAnswers} />
                    <ClearRow label="清除学习进度" ask="是否清除学习进度？" count={learnt} unit="项" message={`课文、实验、习题和术语卡的进度都将归零。${gone}`} onClear={clearProgress} />
                    <ClearRow label="清除收藏" ask="是否清除收藏？" count={ids.length} unit="道题" message={gone} onClear={clearSaved} />
                    <ClearRow label="清除模拟考试成绩" ask="是否清除模拟考试成绩？" count={past.length} unit="场" message={gone} onClear={clearExams} />
                </div>
                <p className={`text-xs ${muted} mt-2`}>浏览器在本机保存全部记录，本站不上传任何记录。</p>
            </div>
        </div>
    );
}

function AboutPart() {
    const all = [...useAllContent().values()];
    return (
        <div>
            <SectionHeading title="内容" />
            <div className={section}>
                <FactRow label="选择题" value={`${QUESTIONS.length} 道`} />
                <FactRow label="课文" value={`${all.reduce((n, c) => n + c.lessons.length, 0)} 节`} />
                <FactRow label="课后习题" value={`${all.reduce((n, c) => n + c.exercises.length, 0)} 道`} />
                <NavRow label="学习步骤" onClick={() => go({ page: 'start' }, { move: 'none' })} />
                <NavRow label="快捷键" onClick={() => go({ page: 'settings', sub: 'keys' })} />
            </div>
            <p className={`text-xs ${muted} mt-2`}>人工智能编写了全部解析。</p>
        </div>
    );
}

function Appearance() {
    const { choice, setChoice } = useTheme();
    return (
        <>
            <PageHeader title="外观" onBack={() => backOr({ page: 'settings', sub: 'general' })} />
            <div className={PAGE_COLUMN}>
                {THEMES.map(({ id, label }) => (
                    <button
                        key={id}
                        type="button"
                        onClick={() => setChoice(id)}
                        aria-pressed={choice === id}
                        className="w-full flex items-center justify-between py-4 border-b-(length:--hairline) border-[var(--border)] last:border-b-0 text-start"
                    >
                        <span className={`text-sm text-[var(--text)] ${choice === id ? 'font-semibold' : ''}`}>{label}</span>
                        <Tick on={choice === id} />
                    </button>
                ))}
            </div>
        </>
    );
}
