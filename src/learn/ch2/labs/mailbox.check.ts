import type { Must } from '../../../../scripts/learn.ts';
import { oneOf, rand } from '../../kit/rand.ts';
import { FOR, KINDS, SLOTS, START, WHO, able, again, asks, blocked, choose, finish, judge, may, outcome, request, room, type Ask, type Fate, type Kind, type Post, type Result, type Who } from './mailbox.sim.ts';

const SAID: Result[] = ['done', 'block', 'refuse'];
const FATES: Fate[] = ['stay', 'own', 'gone'];

/** One request, foreseen unless told otherwise. */
const act = (g: Post, who: Who, ask: Exclude<Ask, { op: 'end' }>, said?: Result) => {
    const asked = request(choose(g, who), ask);
    return judge(asked, said ?? outcome(asked, ask));
};
const send = (box: Kind, to: Who) => ({ op: 'send', box, to }) as const;
const take = (box: Kind) => ({ op: 'take', box }) as const;
const wide = (s: string) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.55 : 1), 0);
const held = (g: Post) => KINDS.flatMap(k => [...(g.boxes[k]?.cells ?? []), ...(g.boxes[k]?.wait.map(w => w.msg) ?? [])].filter(m => !!m));
/** The same but for the numbers messages go by. */
const plain = (g: Post) =>
    JSON.stringify(KINDS.map(k => g.boxes[k] && [[...g.boxes[k].cells].filter(c => !!c).sort((a, b) => a.id - b.id).map(c => c.from + c.to), g.boxes[k].wait.map(w => w.who + (w.msg?.to ?? ''))]));

function sound(must: Must, g: Post) {
    for (const k of KINDS) {
        const b = g.boxes[k];
        if (!b) continue;
        must(b.cells.length === SLOTS, '信箱格的数目变了');
        must(!b.wait.some(w => w.msg) || room(b) === 0, `${k} 有空格，发送进程却没有被唤醒`);
        must(b.wait.every(w => w.msg || !b.cells.some(c => c?.to === w.who)), `${k} 有消息，接收进程却没有被唤醒`);
        must(b.wait.every(w => may(k, w.who, w.msg ? 'send' : 'take')), '无权的进程进入了等待');
        must(b.cells.every(c => !c || FOR[k].includes(c.to)), '消息的收件人不对');
    }
    const waits = KINDS.flatMap(k => g.boxes[k]?.wait.map(w => w.who) ?? []);
    must(new Set(waits).size === waits.length, '一个进程同时在两处等待');
    must(g.who === null || able(g, g.who), '不能操作的进程仍被选中');
    must(new Set(held(g).map(m => m.id)).size === held(g).length, '同一条消息出现了两次');
    must(wide(g.told ?? '') <= 72, `说明过长（${wide(g.told ?? '')}）：${g.told}`);
}

export default function check(must: Must) {
    const table = KINDS.map(k => (['send', 'take'] as const).map(op => WHO.filter(w => may(k, w, op)).join('')).join('/')).join();
    must(table === '甲乙丙丁/甲,甲乙丙/甲乙丙,甲乙丙丁/乙丙', `权限表不对：${table}`);

    // Full, blocked, woken by the owner's taking one: the oldest goes, the held one comes in.
    let g = act(act(START, '丁', send('own', '甲')), '乙', send('own', '甲'));
    must(blocked(g, '乙') && !g.met[0], '信箱已满，发送进程没有阻塞');
    g = act(g, '甲', take('own'));
    must(able(g, '乙') && g.met[0] && g.boxes.own!.cells.map(c => c?.from).join('') === '乙丙丁', '发送进程没有被唤醒，或者消息没有投入');
    let blind = act(act(act(START, '丁', send('own', '甲')), '乙', send('own', '甲'), 'done'), '甲', take('own'));
    must(able(blind, '乙') && !blind.met[0], '没有预见的阻塞也算完成了任务');

    // Empty of anything for it: a receiver waits, and takes what comes.
    g = act(START, '丙', take('share'));
    must(blocked(g, '丙'), '没有自己的消息，接收进程却没有阻塞');
    g = act(g, '甲', send('share', '丙'));
    must(able(g, '丙') && room(g.boxes.share!) === 2, '接收进程没有被唤醒并取走消息');

    // Three refusals foreseen, and what a mistake in between does.
    const two = act(act(START, '丁', take('own')), '丁', send('open', '甲'));
    must(act(two, '甲', take('share')).met[1] && !two.met[1], '三次拒绝没有完成任务');
    blind = act(act(two, '乙', take('share'), 'refuse'), '甲', take('share'));
    must(!blind.met[1] && Object.keys(blind.refused).length === 1, '判断有误，拒绝记录却没有清零');

    const ending = request(two, { op: 'end' });
    must(finish(ending, 'own').met[2] && FATES.filter(f => finish(ending, f).met[2]).length === 1, '终止甲的判断不对');
    const ended = finish(ending, 'own');
    must(ended.boxes.own === null && !!ended.boxes.open && !!ended.boxes.share, '消失的不是私用信箱');
    const back = again(ended);
    must(back.boxes === START.boxes && back.met[2] && Object.keys(back.refused).length === 2, '恢复初始状态之后，成绩没有保留');

    // Every way there is, a few requests deep, right and wrong.
    let layer = [START];
    const seen = new Set([plain(START)]);
    const step = (from: Post, ask: Ask, wrong: boolean) => {
        const asked = request(from, ask);
        if (ask.op === 'end') return finish(asked, wrong ? 'gone' : 'own');
        const is = outcome(asked, ask);
        return judge(asked, wrong ? SAID.find(s => s !== is)! : is);
    };
    for (let deep = 0; deep < 4; deep++) {
        const next: Post[] = [];
        for (const from of layer)
            for (const w of WHO.filter(x => able(from, x)))
                for (const ask of asks(choose(from, w))) {
                    const to = step(choose(from, w), ask, false);
                    sound(must, to);
                    sound(must, step(choose(from, w), ask, true));
                    const name = plain(to);
                    if (seen.has(name)) continue;
                    seen.add(name);
                    next.push(to);
                }
        layer = next;
    }
    must(seen.size > 1000, `只走到 ${seen.size} 种局面`);

    const r = rand(11);
    let all = 0;
    let stuck = 0;
    for (let n = 0; n < 3000; n++) {
        let at = START;
        for (let i = 0; i < 40; i++) {
            const who = WHO.filter(w => able(at, w));
            if (!who.length || r() < 0.03) {
                if (!who.length) stuck++;
                if (!who.length) must(!!at.told?.includes('死锁'), '全部进程阻塞，却没有说明');
                at = again(at);
                continue;
            }
            const from = choose(at, oneOf(r, who));
            const ask = oneOf(r, asks(from));
            const asked = request(from, ask);
            const kept = held(from).length;
            const is = ask.op === 'end' ? undefined : outcome(asked, ask);
            at = ask.op === 'end' ? finish(asked, oneOf(r, FATES)) : judge(asked, oneOf(r, SAID));
            sound(must, at);
            // A message is only ever sent, taken, or lost with its box.
            if (is === 'refuse') must(plain(at) === plain(from), '被拒绝的操作改变了信箱');
            else if (ask.op === 'send') must(kept + 1 - held(at).length === (is === 'done' && blocked(from, ask.to) && !blocked(at, ask.to) ? 1 : 0), '发送之后消息的数目不对');
            else if (ask.op === 'take' && is === 'block') must(held(at).length === kept, '阻塞的接收改变了消息的数目');
        }
        if (at.met.every(Boolean)) all++;
    }
    must(stuck > 0, '随机操作从未陷入死锁');
    must(all / 3000 < 0.03, `随意操作也有 ${(all / 30).toFixed(1)}% 完成全部任务`);
}
