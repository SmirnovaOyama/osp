import type { Must } from '../../../../scripts/learn.ts';
import { between, oneOf, rand } from '../../kit/rand.ts';
import { COUNT, KIND, KINDS, NAME, PLACES, ROOM, fault, finish, goOn, lossOf, move, ops, perform, redo, running, start, told, write, type Game, type Pcb, type Place, type System } from './primitives.sim.ts';

/** How many Chinese characters wide; the note has room for three lines of nineteen. */
const wide = (t: string) => [...t].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.55 : 1), 0);
const FITS = 57;

/** Told apart from the lab's own way: the whole outcome from who was where. */
function expected(s: System, who: number): Record<number, Place>[] {
    const out = Object.fromEntries(s.map(p => [p.id, p.at])) as Record<number, Place>;
    const at = out[who];
    const cpu = s.find(p => p.at === 'run')!;
    const me = s.find(p => p.id === who)!;
    const heir = [...s].filter(p => p.at === 'ready').sort((a, b) => b.prio - a.prio)[0];
    const make = (more: Record<number, Place>) => ({ ...out, ...more });
    if (at === 'run') return heir ? [make({ [who]: 'block', [heir.id]: 'run' }), make({ [who]: 'readyS', [heir.id]: 'run' })] : [];
    if (at === 'ready') return [make({ [who]: 'readyS' })];
    if (at === 'block') return [make({ [who]: 'ready' }), make({ [who]: 'blockS' })];
    if (at === 'blockS') return [make({ [who]: 'readyS' }), make({ [who]: 'block' })];
    return [me.prio > cpu.prio ? make({ [who]: 'run', [cpu.id]: 'ready' }) : make({ [who]: 'ready' })];
}
const places = (s: System) => JSON.stringify(Object.fromEntries([...s].sort((a, b) => a.id - b.id).map(p => [p.id, p.at])));

/** Does by hand what the operation asks: first out of the CPU, then into it. */
function play(g: Game): Game {
    const goal = perform(g.was, g.op).filter(p => g.was.find(x => x.id === p.id)!.at !== p.at);
    let t = g;
    for (const p of goal.sort((a, b) => Number(a.at === 'run') - Number(b.at === 'run'))) t = write(move(t, p.id, p.at), p.id, p.at);
    return t;
}

export default function check(must: Must) {
    // Every way five processes can stand with one of them running.
    for (let code = 0; code < 5 ** COUNT; code++) {
        const s: Pcb[] = Array.from({ length: COUNT }, (_, i) => {
            const at = PLACES[Math.floor(code / 5 ** i) % 5];
            return { id: i + 1, prio: i + 1, state: at, at };
        });
        if (s.filter(p => p.at === 'run').length !== 1) continue;
        const list = ops(s);
        must(list.length > 0, `${places(s)} 没有可做的操作`);
        for (const op of list) {
            const after = perform(s, op);
            must(expected(s, op.who).some(e => JSON.stringify(e) === places(after)), `${op.kind} P${op.who} 的结果不对：${places(s)} → ${places(after)}`);
            must(after.length === COUNT && after.every(p => p.state === p.at) && after.filter(p => p.at === 'run').length === 1, `${op.kind} 之后系统不一致`);
            must(fault(after, s, op) === null, `${op.kind} 的正确结果被判为错误`);
            must(fault(s, s, op) !== null, `${op.kind} 什么也没做却被判为正确`);
            must(wide(told(s, op)) <= FITS, `说明太长（${wide(told(s, op))}）：${told(s, op)}`);
            // Taken off the CPU for no reason: told so, and not that somebody else should be dispatched.
            const cpu = running(s)!;
            if (running(after)!.id === cpu.id) must(!!fault(after.map(p => (p.id === cpu.id ? { ...p, at: 'ready', state: 'ready' } : p)), s, op)?.includes(`与 P${cpu.id} 无关`), `${op.kind} 与 P${cpu.id} 无关，说明却不是这样写的`);
            // Any one process anywhere else is noticed.
            for (const p of after)
                for (const to of PLACES)
                    if (to !== p.at) {
                        const says = fault(after.map(x => (x.id === p.id ? { ...x, at: to, state: to } : x)), s, op);
                        must(says !== null && wide(says) <= FITS, `P${p.id} 放错位置没有被发现，或说明太长：${says}`);
                    }
        }
    }
    for (const at of PLACES) for (const state of PLACES) must(wide(lossOf({ id: 10, prio: 1, at, state })) <= FITS, `丢失的说明太长（${wide(lossOf({ id: 10, prio: 1, at, state }))}）：${lossOf({ id: 10, prio: 1, at, state })}`);
    for (const k of KINDS) must(wide(KIND[k].says('P10')) <= 28, `${k} 的任务超过两行`);
    must(new Set(Object.values(NAME)).size === 5, '状态重名');

    for (let seed = 1; seed <= 200; seed++) {
        let g = start(seed);
        const seen = new Set<string>();
        for (let i = 1; i <= 60; i++) {
            const kind = g.op.kind;
            g = finish(play(g));
            must(g.right === i && !g.gone, `种子 ${seed} 第 ${i} 项（${kind}）照规则做，却没有通过`);
            seen.add(kind);
            must(running(g.now)!.prio >= Math.max(...g.now.filter(p => p.at === 'ready').map(p => p.prio), 0), '就绪队列中有优先级更高的进程');
        }
        must(seen.size === KINDS.length, `种子 ${seed}：六十项操作只出现了 ${seen.size} 种`);

        // The CPU holds one; a lost process earns nothing; a second try at it can't count.
        g = start(seed);
        const other = g.now.find(p => p.at === 'ready')!;
        must(move(g, other.id, 'run').now === g.now, 'CPU 容纳了两个进程');
        const cut = finish(write(g, other.id, 'block'));
        must(cut.lost.length === 1 && cut.gone === 1 && cut.right === 0, '状态与队列不一致，却没有丢失进程');
        must(finish(play(redo(cut))).right === 0, '重做的一项计入了正确完成');
        must(goOn(cut).was.length === COUNT && !goOn(cut).was.some(p => p.id === other.id), '丢失的进程又出现了');
    }
    let first = 0;
    for (let seed = 1; seed <= 200; seed++) {
        let g = start(seed);
        for (let i = 1; !g.seized; i++) {
            g = finish(play(g));
            first = Math.max(first, i);
        }
    }
    must(first <= 12, `最多要做 ${first} 项才出现抢占`);

    // Pressing at random keeps the system whole, and seldom gets five right.
    let lucky = 0;
    for (let seed = 1; seed <= 200; seed++) {
        const r = rand(seed);
        let g = start(seed);
        let row = 0;
        for (let i = 0; i < 400; i++) {
            const p = oneOf(r, g.now).id;
            const what = between(r, 0, 9);
            g = what < 4 ? move(g, p, oneOf(r, PLACES)) : what < 8 ? write(g, p, oneOf(r, PLACES)) : what === 8 ? finish(g) : g.lost.length ? goOn(g) : redo(g);
            row = Math.max(row, g.right);
            must(g.now.length === COUNT && PLACES.every(x => g.now.filter(q => q.at === x).length <= (x === 'run' ? 1 : ROOM)), '队列放不下');
            must(g.was.filter(q => q.at === 'run').length === 1 && g.was.every(q => q.state === q.at), '操作开始之前系统已经不一致');
            must(!g.said || wide(g.said.text) <= FITS, `说明太长：${g.said?.text}`);
        }
        if (row >= 5) lucky++;
    }
    must(lucky === 0, `任意操作有 ${lucky} 局完成了五项`);
}
