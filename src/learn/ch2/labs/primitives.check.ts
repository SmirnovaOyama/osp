import type { Must } from '../../../../scripts/learn.ts';
import keys from './primitives.key.ts';
import { DAYS, LEVELS, START, attempt, before, ideal, judge, live, runs, trials, type Op, type Prim, type Tracks } from './primitives.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    /** 't' takes, 'block1' writes, '>ready' puts, '>' puts by the flags, 'p' picks, 'm' masks, 'o' opens. */
    const track = (text: string): Op[] =>
        text
            .split(' ')
            .filter(Boolean)
            .map((x): Op => (x[0] === '>' ? { op: 'put', arg: x.slice(1) || 'flags' } : /\d$/.test(x) ? { op: 'write', arg: x } : { op: ({ t: 'take', p: 'pick', m: 'mask', o: 'open' } as const)[x as 't'] }));
    const set = (block: string, wake: string, hold = '', free = ''): Tracks => ({ block: track(block), wake: track(wake), hold: track(hold), free: track(free) });
    const good = { block: 't block1 > p', wake: 't block0 > p', hold: 't hold1 > p', free: 't hold0 > p' };
    const but = (more: Partial<Record<Prim, string>>, base = good) => {
        const g = { ...base, ...more };
        return set(g.block, g.wake, g.hold, g.free);
    };
    const verdict = (level: number, t: Tracks) => {
        const r = judge(level, t);
        return [r.verdict, r.says];
    };

    /* the answers shown to whoever asks, read as the cards are kept: `1:take 2:write:block1 …` */
    const laid = (text = ''): Op[] => text.split(' ').filter(Boolean).map(x => ({ op: x.split(':')[1] as Op['op'], ...(x.split(':')[2] ? { arg: x.split(':')[2] } : null) }));
    is('答案', keys.map(({ lay }: { lay: Partial<Record<Prim, string>> }, i) => judge(i, { block: laid(lay.block), wake: laid(lay.wake), hold: laid(lay.hold), free: laid(lay.free) }).won), LEVELS.map(() => true));

    /* the day itself: every state is met with, and the CPU is taken from someone more than once */
    is('第二关的事件', DAYS[1].length, 12);
    is('第一关的事件', DAYS[0].length, 6);
    const was = before(DAYS[1]);
    const met = new Set(DAYS[1].map((e, i) => `${e.prim}:${was[i].at[e.who]}`));
    is('事件覆盖的状态', [...met].sort(), ['block:cpu', 'free:blockS', 'free:readyS', 'hold:block', 'hold:cpu', 'hold:ready', 'wake:block', 'wake:blockS']);
    is('结束时执行的进程', runs(was[12]), 1);
    is('每个事件都有对象', DAYS.map(d => before(d).slice(0, -1).every((s, i) => JSON.stringify(ideal(s, d[i]).at) !== JSON.stringify(s.at))), [true, true]);

    /* level by level */
    const fixed = but({ block: 't block1 >block p', wake: 't block0 >ready p' });
    is('第一关', [judge(0, but({})).won, judge(0, fixed).won, judge(0, but({ block: 'block1 t p >' })).won], [true, true, true]);
    is('第一关不需要后两个原语', judge(0, but({ hold: '', free: '' })).won, true);
    is('第二关', judge(1, but({})).won, true);
    is('第一关的固定队列进入第二关', verdict(1, fixed), ['differ', 'P1 位于就绪队列，标志却是「阻塞 0，挂起 1」，调度程序不会选中它。']);
    const masked = { block: 'm t block1 > o p', wake: 'm t block0 > o p', hold: 'm t hold1 > o p', free: 'm t hold0 > o p' };
    is('第三关', judge(2, but({}, masked)).won, true);
    is('第二关的解法进入第三关', judge(2, but({})).verdict, 'missed');
    is('整个原语屏蔽中断', judge(2, set('m t block1 > p o', 'm t block0 > p o', 'm t hold1 > p o', 'm t hold0 > p o')).verdict, 'late');
    is('没有开放中断', judge(2, set('m t block1 > p', 'm t block0 > p', 'm t hold1 > p', 'm t hold0 > p')).verdict, 'shut');

    /* each mistake comes to its own end */
    is('先入队，后改标志', verdict(0, but({ block: 't > block1 p' })), ['differ', 'P1 位于就绪队列，标志却是「阻塞 1，挂起 0」，调度程序不会选中它。']);
    is('缺少调度', verdict(0, but({ block: 't block1 >' })), ['idle', 'CPU 已经空闲，就绪队列中的 P2、P3、P4 却没有得到调度。']);
    is('唤醒之后不调度', verdict(0, but({ wake: 't block0 >' })), ['low', 'P1 的优先级高于 P3，它却在就绪队列中等候，P3 仍然占用 CPU。']);
    is('没有取下', verdict(0, but({ block: 'block1 > p' }))[0], 'twice');
    is('唤醒时没有取下', verdict(0, but({ wake: 'block0 > p' })), ['twice', 'P1 尚未离开阻塞队列，系统又把它放入就绪队列。一个 PCB 不能同时登记在两处。']);
    is('没有入队', verdict(0, but({ block: 't block1 p' }))[0], 'nowhere');
    is('没有卡片', verdict(0, but({ block: '' })), ['wrong', 'P1 正在等待磁盘，但是没有被用户挂起，阻塞原语却使它占用 CPU。']);
    is('没有改写标志', verdict(0, but({ block: 't >block p' }))[0], 'differ');
    is('挂起时进入固定的队列', [judge(1, but({ hold: 't hold1 >readyS p' })).verdict, judge(1, but({ hold: 't hold1 >readyS p' })).frames.at(-1)!.n], ['differ', 2]);
    is('激活时进入固定的队列', [judge(1, but({ free: 't hold0 >ready p' })).verdict, judge(1, but({ free: 't hold0 >ready p' })).frames.at(-1)!.n], ['differ', 8]);
    is('唤醒时清除两个标志', judge(1, but({ wake: 't block0 hold0 > p' })).verdict, 'wrong');
    is('阻塞途中磁盘中断到来', judge(2, but({})).says, '磁盘中断到来时，P1 不在任何队列中，唤醒原语没有找到它。它随后进入阻塞队列，从此无人唤醒它。');
    is('在屏蔽之前改写标志', judge(2, but({ block: 'block1 m t > o p' }, masked)).verdict, 'missed');

    /* every way of building one of the four out of all the cards there are, the
       other three being right: only the order of taking and writing is free */
    const CARDS = ['t', 'block1', 'block0', 'hold1', 'hold0', '>', '>ready', '>block', '>readyS', '>blockS', 'p'];
    const every = (cards: readonly string[], n: number): string[][] => (n ? every(cards, n - 1).flatMap(x => cards.map(c => [...x, c])) : [[]]);
    const four = every(CARDS, 4).map(x => x.join(' '));
    const pass = (level: number, prim: Prim, list: readonly string[], base = good) => list.filter(x => judge(level, but({ [prim]: x }, base)).won);
    is('三张卡片不足以完成任何原语', (['block', 'wake', 'hold', 'free'] as const).flatMap(p => pass(1, p, every(CARDS, 3).map(x => x.join(' ')))), []);
    const named = four.filter(x => !x.split(' ').includes('>'));
    const ways = { block: pass(0, 'block', named), wake: pass(0, 'wake', named) };
    is('第一关四张卡片的解法', [ways.block.length, ways.wake.length], [8, 3]);
    is('第二关四张卡片的解法', (['block', 'wake', 'hold', 'free'] as const).map(p => pass(1, p, four).length), [13, 2, 5, 2]);
    /* with masking: six cards, of which the four that do the work are any that will do unmasked */
    const cover = (list: readonly string[]) => list.flatMap(x => {
        const c = x.split(' ');
        return Array.from({ length: 5 }, (_, a) => Array.from({ length: 5 - a }, (_, b) => [...c.slice(0, a), 'm', ...c.slice(a, a + b), 'o', ...c.slice(a + b)].join(' '))).flat();
    });
    const last = (['block', 'wake', 'hold', 'free'] as const).map(p => pass(2, p, cover(pass(1, p, four)), masked));
    is('第三关屏蔽的都是同样的三步', last.map(l => l.every(x => /^m [^p]+ o p$/.test(x))), [true, true, true, true]);
    is('第三关的解法', last.map(l => l.length > 0), [true, true, true, true]);
    is('只有唤醒原语不屏蔽中断', judge(2, but({ wake: good.wake }, masked)).verdict, 'missed');
    is('只有激活原语不屏蔽中断', judge(2, but({ free: good.free }, masked)).verdict, 'missed');

    /* any program comes to an end with something to say, and chance won't do */
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const ALL = [...CARDS, 'm', 'o'];
    const any = () => Array.from({ length: 3 + Math.floor(next() * 5) }, () => ALL[Math.floor(next() * ALL.length)]).join(' ');
    const by = [0, 0, 0];
    let [longest, frames] = [0, 0];
    const see = (r: { says: string; frames: readonly unknown[] }) => {
        longest = Math.max(longest, r.says.length);
        frames = Math.max(frames, r.frames.length);
        if (!r.says) is('没有说明', r.says, '说明');
    };
    for (let i = 0; i < 4000; i++) {
        const t = set(any(), any(), any(), any());
        [0, 1, 2].forEach(l => {
            const r = judge(l, t);
            if (r.won) by[l]++;
            see(r);
        });
        // One of the four gone wrong, and everything that can come in the middle of it.
        const prim = (['block', 'wake', 'hold', 'free'] as const)[i % 4];
        const one = but({ [prim]: any() }, masked);
        see(judge(2, one));
        if (i % 40 === 0)
            for (const x of trials(one)) {
                const r = attempt(one, x);
                if (r.verdict !== 'ok') see(r);
            }
    }
    is('随机拼成的原语', by, [0, 0, 0]);
    is('长度', [longest <= 57, LEVELS.every(l => [l.learnt, ...l.hints].every(x => x.length <= 57)), frames <= 110], [true, true, true]);
    is('没有事件时的开始', live(but({}), START, DAYS[0]).frames[0].at, START.at);
}
