import type { Must } from '../../../scripts/learn.ts';
import { exercises } from './exercises.ts';

/* Every figure in the exercises, worked out again, and by other ways than the
   ones that drew the answers: a page is in under LRU if it's among the last n
   different ones, under FIFO if it's among the last n brought in, and the best
   there can be is found by trying everything. */

/* ── pages ── */

/** The last n different pages before place i. */
function recent(all: number[], i: number, n: number) {
    const seen = new Set<number>();
    while (--i >= 0 && seen.size < n) seen.add(all[i]);
    return seen;
}
const lru = (refs: number[], n: number, held: number[] = []) => {
    const all = [...held, ...refs];
    return refs.filter((p, i) => !recent(all, held.length + i, n).has(p)).length;
};
function fifo(refs: number[], n: number, held: number[] = []) {
    const came = [...held];
    for (const p of refs) if (!came.slice(-n).includes(p)) came.push(p);
    return came.length - held.length;
}
function fewest(refs: number[], n: number, held: number[] = []) {
    const known = new Map<string, number>();
    const go = (i: number, inside: number[]): number => {
        if (i === refs.length) return 0;
        const page = refs[i];
        if (inside.includes(page)) return go(i + 1, inside);
        const key = `${i}:${[...inside].sort()}`;
        if (!known.has(key)) {
            const next = inside.length < n ? [[...inside, page]] : inside.map(out => [...inside.filter(p => p !== out), page]);
            known.set(key, 1 + Math.min(...next.map(set => go(i + 1, set))));
        }
        return known.get(key)!;
    };
    return go(0, held);
}

interface Slot {
    page: number;
    a: number;
    m: number;
}
/** A ring of frames and a hand at its first: who is put out for each page that's not in, and how many of them are written back. */
function clock(ring: Slot[], wants: [page: number, writes: boolean][], fine: boolean) {
    let hand = 0;
    const out: Slot[] = [];
    const turn = (fits: (s: Slot) => boolean, clears: boolean) => {
        for (let k = 0; k < ring.length; k++) {
            const at = (hand + k) % ring.length;
            if (fits(ring[at])) return at;
            if (clears) ring[at].a = 0;
        }
        return -1;
    };
    for (const [page, writes] of wants) {
        let at = -1;
        while (at < 0) {
            if (fine) {
                at = turn(s => !s.a && !s.m, false);
                if (at < 0) at = turn(s => !s.a && !!s.m, true);
            } else at = turn(s => !s.a, true);
        }
        out.push(ring[at]);
        ring[at] = { page, a: 1, m: writes ? 1 : 0 };
        hand = (at + 1) % ring.length;
    }
    return { pages: out.map(s => s.page), writes: out.filter(s => s.m).length };
}

/** The pages from one address on, so many bytes long. */
const spans = (from: number, long: number, size: number) => {
    const pages: number[] = [];
    for (let p = Math.floor(from / size); p <= Math.floor((from + long - 1) / size); p++) pages.push(p);
    return pages;
};
const hex = (n: number, digits = 0) => n.toString(16).toUpperCase().padStart(digits, '0') + 'H';
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const least = <T>(list: T[], by: (x: T) => number) => list.reduce((a, b) => (by(b) < by(a) ? b : a));

export default function check(must: Must) {
    const of = (topic: string) => {
        const found = exercises.filter(x => x.topic === topic);
        must(found.length === 1, `「${topic}」有 ${found.length} 道`);
        return found[0];
    };
    const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

    /** The k-th numbers asked for, held against the ones worked out here. */
    const counts = (topic: string, ...worked: number[][]) => {
        const asked = of(topic).ask.flatMap(a => ('count' in a ? [a.count.fields] : []));
        must(asked.length === worked.length, `「${topic}」有 ${asked.length} 组数，只算了 ${worked.length} 组`);
        asked.forEach((fields, k) => {
            must(fields.length === worked[k]?.length, `「${topic}」第 ${k + 1} 组有 ${fields.length} 个数，算了 ${worked[k]?.length} 个`);
            fields.forEach((f, i) => {
                const right = worked[k]?.[i];
                must(f.near ? Math.abs(f.answer - right) <= f.near : near(f.answer, right), `「${topic}」的「${f.name}」写着 ${f.answer}，算出来是 ${right}`);
            });
        });
    };
    /** Its answer in full says these. */
    const says = (topic: string, ...bits: (string | number)[]) => {
        const all = JSON.stringify(of(topic));
        for (const b of bits) must(all.includes(String(b)), `「${topic}」里没有写出 ${b}`);
    };
    const gaps = (topic: string) => of(topic).ask.flatMap(a => ('cloze' in a ? [...a.cloze.code.matchAll(/\{\{(.*?)\}\}/g)].map(m => m[1]) : []));
    const tables = (topic: string) => of(topic).why.flatMap(b => (typeof b === 'object' && 'table' in b ? [b.table.rows] : []));
    const drawn = (topic: string) => of(topic).why.flatMap(b => (typeof b === 'object' && 'frames' in b ? [b.frames] : []));
    const sorts = (topic: string) => of(topic).ask.flatMap(a => ('sort' in a ? [a.sort] : []));

    /* ── one instruction, many pages ── */
    {
        const touched = new Set([...spans(0x2ffe, 6, 4096), ...spans(0x6f00, 512, 4096), ...spans(0x9e00, 512, 4096)]);
        const absent = [...touched].filter(p => ![2, 7].includes(p));
        // The worst there is: every start tried.
        const most = (long: number) => Math.max(...Array.from({ length: 4096 }, (_, at) => spans(at, long, 4096).length));
        const direct = most(6) + most(512) + most(512);
        counts('一条指令多次缺页', [touched.size, absent.length], [direct, direct + 2]);
        says('一条指令多次缺页', hex(0x2ffe + 6 - 1), hex(0x6f00 + 512 - 1), hex(0x9e00 + 512 - 1));
    }

    /* ── a stack of page numbers ── */
    {
        const past = [7, 0, 4, 2, 5];
        const inside = recent([...past, 0], 6, 5);
        const gone = past.find(p => !recent([...past, 0, 3], 7, 5).has(p))!;
        must(!inside.has(3), '访问第 3 页时应当缺页');
        counts('LRU 的硬件支持', [gone, [...recent([...past, 0, 3], 7, 5)].at(-1)!]);
    }

    /* ── working sets ── */
    {
        const refs = [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5];
        const sets = [3, 5, 8].map(w => [...new Set(refs.slice(-w))].sort((a, b) => a - b));
        counts('工作集', sets.map(s => s.length));
        says('工作集', refs.slice(0, -1).join('、'), ...sets.map(s => `{${s.join(', ')}}`), ...[3, 5, 8].map(w => `'${refs.slice(-w).join(', ')}'`.slice(1, -1)));
    }

    /* ── addresses ── */
    {
        const blocks = new Map([[0, 5], [1, 10], [2, 4], [3, 7]]);
        const to = (a: number) => {
            const [p, w] = [Math.floor(a / 1024), a % 1024];
            return p >= 6 ? '越界中断' : blocks.has(p) ? hex(blocks.get(p)! * 1024 + w) : '缺页中断';
        };
        const asked = [0x0a5c, 0x103c, 0x1a5c];
        counts('逻辑地址变换', asked.map(a => a >> 10));
        must(gaps('逻辑地址变换').join() === asked.map(to).join(), `三个地址应变换成 ${asked.map(to)}`);
        const bits = of('逻辑地址变换').why.find(b => typeof b === 'object' && 'bits' in b);
        const value = typeof bits === 'object' && 'bits' in bits ? bits.bits.fields.map(f => f.value).join('').replace(/ /g, '') : '';
        must(parseInt(value, 2) === 0x0a5c && value.length === 15, `位段图写的是 ${value}`);
        for (const a of asked) says('逻辑地址变换', `${a % 1024}`);
        says('逻辑地址变换', '0001 0000 0011 1100', '0001 1010 0101 1100');
        must(0b0001000000111100 === 0x103c && 0b0001101001011100 === 0x1a5c, '两个二进制写错了');
    }
    {
        const cached = new Map([0, 1, 2, 3].map(p => [p, p + 1]));
        const stored = new Map([4, 5, 6, 7, 8, 9].map(p => [p, p + 1]));
        const asked = ['101', '204', '576'].map(o => parseInt(o, 8));
        const split = asked.map(a => [Math.floor(a / 32), a % 32]);
        counts('快表与内存页表', split.flat());
        const paths = split.flatMap(([p, w]) =>
            p >= 320 / 32 ? ['产生越界中断'] : cached.has(p) ? ['快表命中', `(f${cached.get(p)}, ${w})`] : ['查内存页表', `(f${stored.get(p)}, ${w})`],
        );
        must(gaps('快表与内存页表').join() === paths.join(), `三个地址应当是 ${paths}`);
        const binary = split.map(([p, w]) => `${p.toString(2).padStart(4, '0')} | ${w.toString(2).padStart(5, '0')}`);
        says('快表与内存页表', ...binary, ...asked);
    }

    /* ── times ── */
    {
        const service = 0.7 * 20 + 0.3 * 8;
        const most = (2 - 1) / (service * 1000);
        counts('可接受的缺页率', [service], [most * 1e5]);
        must(Math.abs((1 - most) * 1 + most * (service * 1000 + 1) - 2) < 1e-9, '缺页率取最大值时应当正好 2 µs');
        must(Math.abs(1 / 16399 - 1 / 16400) < 1e-8, '两种写法相差应不到一亿分之一');
    }
    {
        const disk = 20 * 1000;
        const parts = [
            [0.8, 1],
            [0.18, 2],
            [0.02, disk + 2],
        ];
        counts('有效访问时间', parts.map(([share]) => share * 100), [sum(parts.map(([share, time]) => share * time))]);
        const again = 0.8 + 0.36 + 0.02 * (disk + 3);
        must(Math.abs(again - 401.22) < 1e-9 && Math.abs(again - 401.2) < 0.5, '另一种算法应是 401.22，也要判对');
        const [rows] = tables('有效访问时间');
        rows.forEach((r, i) => must(near(Number(r[3]), parts[i][0] * parts[i][1]), `「有效访问时间」表的第 ${i + 1} 行应是 ${parts[i][0] * parts[i][1]}`));
    }
    {
        // Two frames, a cached copy of the table, and what each step costs.
        const frames = new Map([[0, 0x101], [2, 0x254]]);
        const cached = new Set<number>();
        const used: number[] = [];
        const visit = (a: number) => {
            const page = a >> 12;
            let time = 0;
            for (;;) {
                time += 10;
                if (!cached.has(page)) {
                    time += 100;
                    if (!frames.has(page)) {
                        const out = least([...frames.keys()], p => used.lastIndexOf(p));
                        frames.set(page, frames.get(out)!);
                        frames.delete(out);
                        cached.delete(out);
                        cached.add(page);
                        time += 1e8;
                        continue;
                    }
                    cached.add(page);
                }
                used.push(page);
                return { time: time + 100, at: frames.get(page)! * 4096 + (a % 4096) };
            }
        };
        const went = [0x2362, 0x1565, 0x25a5].map(visit);
        counts('快表、缺页与时间', went.map(w => w.time));
        const asked = of('快表、缺页与时间').ask.flatMap(a => ('pick' in a ? [a.pick] : []))[0];
        must(asked.options[asked.answer as number] === hex(went[1].at, 6), `1565H 的物理地址应是 ${hex(went[1].at, 6)}`);
        must(tables('快表、缺页与时间')[0].map(r => r[2]).join() === went.map(w => w.time).join(), '三次用时的表和答案不一致');
    }
    {
        const now = { hit: 0.9, every: 10000, fault: 8e6 };
        const parts = ({ hit, every, fault }: typeof now) => [10, Math.round((1 - hit) * 100 * 1e6) / 1e6, 100, fault / every];
        const ways = [now, { ...now, hit: 0.99 }, { ...now, every: 20000 }, { ...now, fault: 5e6 }, { ...now, fault: 0.2e6 }].map(parts);
        counts('升级哪一样', ways.map(sum), [sum(parts({ ...now, hit: 0.99, fault: 0.2e6 }))]);
        const [rows] = tables('升级哪一样');
        rows.forEach((r, i) => must(r.slice(1).join() === [...ways[i], sum(ways[i])].join(), `「升级哪一样」表的第 ${i + 1} 行应是 ${[...ways[i], sum(ways[i])]}`));
        must(Math.round(((140 - 131) / 140) * 100) === 6 && Math.round(((920 - 911) / 920) * 100) === 1, '省下的百分比不对');
    }
    {
        let s = 1;
        while (s * (10 + 1) <= 10 + 8) s++;
        counts('请求调页与预调页', [s]);
    }

    /* ── a matrix, two ways ── */
    {
        const walk = (each: number, byRow: boolean) => {
            const pages: number[] = [];
            for (let x = 0; x < 100; x++) for (let y = 0; y < 100; y++) pages.push(Math.floor((byRow ? x * 100 + y : y * 100 + x) / each));
            return pages;
        };
        const runs = [walk(200, true), walk(200, false), walk(100, true), walk(100, false)];
        counts('按行与按列访问', runs.map(r => lru(r, 2)));
        must(runs.every(r => lru(r, 2) === fifo(r, 2)), 'LRU 和 FIFO 的结果应当一样');
    }

    /* ── the same program, six times ── */
    {
        const topic = '影响缺页率的因素';
        /** Two touches an element: the page the loop counts on, then the element's own. */
        const walk = (size: number, byRow: boolean) =>
            Array.from({ length: 64 * 64 }, (_, k) => {
                const [x, y] = [Math.floor(k / 64), k % 64];
                return [-1, Math.floor(((byRow ? x * 64 + y : y * 64 + x) * 4) / size)];
            }).flat();
        const shown = of(topic).stem.flatMap(b => (typeof b === 'object' && 'table' in b ? [b.table.rows] : []))[0];
        const faults = shown.map(([, size, frames, way, loop]) => (way === 'LRU' ? lru : fifo)(walk(parseInt(String(size)), loop === '按行'), Number(frames)));
        must(shown.map(r => r[5]).join() === faults.join(), `六次运行的缺页次数应是 ${faults}`);

        const all = walk(256, true).length;
        const columns = walk(256, false);
        let enough = 2;
        while (lru(columns, enough) === faults[3]) enough++;
        counts(topic, [faults[0], faults[3]].map(f => (f / all) * 100), [enough, lru(columns, enough)]);
        must(all === 8192 && enough === (64 * 64 * 4) / 256 + 1, '访问次数或页数不对');

        // Each pair of runs set side by side is alike but for the one thing named.
        const places: Record<string, number> = { 页面大小: 1, 物理块数: 2, 置换算法: 3, 程序的写法: 4 };
        for (const [what, runs] of of(topic).ask.flatMap(a => ('match' in a ? a.match.pairs : []))) {
            const [a, b] = [...runs.matchAll(/\d/g)].map(m => shown[Number(m[0]) - 1]);
            const apart = [1, 2, 3, 4].filter(i => a[i] !== b[i]);
            must(apart.length === 1 && apart[0] === places[what], `${runs}差的不只是${what}`);
        }
        const big = lru(walk(512, false), 8);
        says(topic, `少缺页 ${faults[4] - faults[5]} 次`, `只缺页 ${big} 次`, `还少 ${faults[5] - big} 次`, `多出来的 ${faults[1] - faults[0]} 次`);
        must(Math.floor(faults[3] / faults[0] / 10) === 6, '应当差 60 多倍');
    }

    /* ── which page goes ── */
    {
        const refs = [1, 2, 4, 2, 6, 2, 1, 5, 6, 1];
        const held = [1, 2, 3];
        const best = fewest(refs, 3, held);
        const last = lru(refs, 3, held);
        counts('最佳置换与 LRU', [best, (best / refs.length) * 100, last, (last / refs.length) * 100]);
        const figures = drawn('最佳置换与 LRU');
        must(figures.length === 2 && figures.every(f => f.refs.join() === refs.slice(2).join()), '两张页框图应从第三次访问画起');
        figures.forEach((f, i) => {
            const faults = f.fault.filter(Boolean).length;
            must(faults === [best, last][i] && !!f.caption?.includes(`${faults} 次`), `第 ${i + 1} 张页框图画了 ${faults} 次缺页`);
        });
        const all = [...held, ...refs];
        figures[1].frames.forEach((f, i) => must([...f].sort().join() === [...recent(all, 3 + 2 + i + 1, 3)].sort().join(), `LRU 页框图第 ${i + 1} 列不对`));
        // Each fault changes one page and no more.
        for (const f of figures) f.frames.forEach((s, i) => must(i === 0 || s.filter(p => !f.frames[i - 1].includes(p)).length === (f.fault[i] ? 1 : 0), `页框图第 ${i + 1} 列换得不对`));
    }
    {
        const pages = [
            { page: 0, came: 60, used: 161, m: 1 },
            { page: 1, came: 130, used: 160, m: 0 },
            { page: 2, came: 26, used: 162, m: 0 },
            { page: 3, came: 20, used: 163, m: 1 },
        ];
        const out = [least(pages, p => p.came), least(pages, p => p.used)];
        counts('FIFO 与 LRU 选页', out.map(p => p.page), out.map(p => p.m));
    }
    {
        const pages = [
            { page: 0, came: 126, used: 279, a: 0, m: 0 },
            { page: 1, came: 230, used: 260, a: 1, m: 0 },
            { page: 2, came: 120, used: 272, a: 1, m: 1 },
            { page: 3, came: 160, used: 280, a: 1, m: 1 },
        ];
        // Wherever the hand stands, and whichever way round they are.
        const rings = [0, 1, 2, 3].flatMap(k => [[0, 1, 2, 3], [2, 0, 3, 1]].map(o => [...o.slice(k), ...o.slice(0, k)]));
        const chosen = (fine: boolean) => new Set(rings.map(r => clock(r.map(i => ({ ...pages[i] })), [[9, false]], fine).pages[0]));
        must(chosen(false).size === 1 && chosen(true).size === 1, '指针停在哪里不应影响结果');
        counts('四种算法选页', [least(pages, p => p.came).page, least(pages, p => p.used).page, [...chosen(false)][0], [...chosen(true)][0]]);
        must([...pages].sort((a, b) => a.came - b.came).map(p => p.page).join('、') === '2、0、3、1', '按装入次序应是 2、0、3、1');
    }
    {
        const refs = [2, 0, 5, 3, 2, 0, 7, 2, 0, 7, 3, 5, 3, 7];
        counts('Belady 异常', [fifo(refs, 3), fifo(refs, 4), lru(refs, 3), lru(refs, 4)]);
        says('Belady 异常', refs.join(', '), `涉及 ${new Set(refs).size} 页`, `访问 ${refs.length} 次`);
        const figures = drawn('Belady 异常');
        figures.forEach((f, i) => {
            const n = 3 + i;
            const came: number[] = [];
            const faults = f.fault.filter(Boolean).length;
            must(f.refs.join() === refs.join() && faults === fifo(refs, n) && !!f.caption?.includes(`${n} 块：缺页 ${faults} 次`), `FIFO ${n} 块的页框图画了 ${faults} 次缺页`);
            refs.forEach((p, k) => {
                if (!came.slice(-n).includes(p)) came.push(p);
                must([...f.frames[k]].sort().join() === came.slice(-n).sort().join(), `FIFO ${n} 块的页框图第 ${k + 1} 列不对`);
            });
        });
        // How near each page is among the ones used last: enough frames for that, and it's in.
        const depth = refs.map((p, i) => (refs.slice(0, i).includes(p) ? new Set(refs.slice(refs.lastIndexOf(p, i - 1), i)).size : Infinity));
        const rows = depth.flatMap((d, i) => (Number.isFinite(d) ? [[i + 1, refs[i], d, d <= 3 ? '中' : '缺', d <= 4 ? '中' : '缺']] : []));
        must(JSON.stringify(tables('Belady 异常')[0]) === JSON.stringify(rows), `最近用过的次序应是 ${JSON.stringify(rows)}`);
        must(depth.filter(d => d > 3).length === lru(refs, 3) && depth.filter(d => d > 4).length === lru(refs, 4), '两种算法算出的 LRU 缺页次数不一致');
        // Fewer frames hold nothing that more frames don't.
        must(refs.every((_, i) => [...recent(refs, i + 1, 3)].every(p => recent(refs, i + 1, 4).has(p))), '3 块里的页应当都在 4 块里');
        must(fewest(refs, 3) <= lru(refs, 3) && fewest(refs, 4) <= Math.min(lru(refs, 4), fifo(refs, 4)), '最佳置换不应比别的差');
    }
    {
        const ring = (): Slot[] => [[2, 1, 1], [5, 1, 1], [1, 1, 1], [7, 1, 0], [4, 1, 0]].map(([page, a, m]) => ({ page, a, m }));
        const wants: [number, boolean][] = [[8, false], [3, true], [6, false]];
        const [plain, fine] = [clock(ring(), wants, false), clock(ring(), wants, true)];
        counts('两种 Clock 的差别', [...plain.pages, plain.writes], [...fine.pages, fine.writes]);
        const [a, b] = tables('两种 Clock 的差别');
        must(a.map(r => r[2]).join() === plain.pages.map(p => `第 ${p} 页`).join() && a.filter(r => r[3] === '写').length === plain.writes, '简单 Clock 的表和答案不一致');
        must(b.map(r => r[2]).join() === fine.pages.map(p => `第 ${p} 页`).join() && b.filter(r => r[3] === '写').length === fine.writes, '改进型 Clock 的表和答案不一致');
    }
    {
        let marks = [0b01101011, 0b00000111, 0b00011111, 0b00000001, 0b00101000];
        const touch = (...pages: number[]) => (marks = marks.map((r, i) => (pages.includes(i + 1) ? r | 0b10000000 : r)));
        const ones = (r: number) => r.toString(2).replace(/0/g, '').length;
        touch(1, 2);
        marks = marks.map(r => r >> 1);
        touch(2, 4);
        const pages = marks.map((r, i) => ({ page: i + 1, r }));
        const [old, rare] = [least(pages, p => p.r), least(pages, p => ones(p.r))];
        must(pages.filter(p => p.r === old.r).length === 1 && pages.filter(p => ones(p.r) === ones(rare.r)).length === 1, '最小的应当只有一个');
        counts('LRU 与 LFU 的分歧', [old.page, rare.page]);
        const rows = pages.map(p => [p.page, p.r.toString(2).padStart(8, '0'), p.r, ones(p.r)]);
        must(JSON.stringify(tables('LRU 与 LFU 的分歧')[0]) === JSON.stringify(rows), `寄存器应是 ${JSON.stringify(rows)}`);
    }

    /* ── designs ── */
    {
        const [KB, MB, GB] = [2 ** 10, 2 ** 20, 2 ** 30];
        const [frame, slot] = [Math.log2((256 * MB) / (4 * KB)), Math.log2((2 * GB) / (4 * KB))];
        const flags = 3 + 2;
        const shared = Math.max(frame, slot) + flags;
        counts('页表项的设计', [frame, slot, frame + slot + flags], [shared, ((2 ** 32 / (4 * KB)) * 4) / MB]);
        must(frame + slot + flags > 32 && frame + slot + flags - 1 > 32 && frame + 11 + flags === 32 && shared <= 32, '四个选项的位数不对');
        for (const b of of('页表项的设计').why) if (typeof b === 'object' && 'bits' in b) must(sum(b.bits.fields.map(f => f.bits ?? 0)) === 32, `「${b.bits.caption}」不是 32 位`);
        must(((2 ** 32 / (4 * KB)) * 8) / MB === 8 && 2 ** (32 - shared) * 256 === 65536, '页表项的另外几个数不对');
        // The frame number may grow until it's as long as the slot's, and into the bits left over.
        must(Math.log2((2 * GB) / (4 * KB)) + flags <= 32, '内存 2 GB 时一项应当还放得下');
    }
    {
        const pages = [20, 50, 130, 200];
        const needs = [6, 12, 9, 10];
        const share = pages.map(p => (p / sum(pages)) * 40);
        const short = (given: number[]) => given.filter((g, i) => g < needs[i]).length;
        counts('四十块怎么分', share, [short(pages.map(() => 40 / 4)), short(share), short(needs)], [sum(needs), 40 - sum(needs)]);
        must(sum(needs) + 5 > 40, '新作业的工作集应当放不下');
        const cell = (g: number, i: number) => (g < needs[i] ? `${g}，不够` : `${g}`);
        const rows = needs.map((w, i) => [`P${i + 1}`, w, cell(10, i), cell(share[i], i), cell(w, i)]);
        must(JSON.stringify(tables('四十块怎么分')[0]) === JSON.stringify(rows), `四种分法应是 ${JSON.stringify(rows)}`);
    }

    /* ── segments ── */
    {
        const table = [
            { long: 1200, at: 4000, may: '执行', in: true },
            { long: 800, at: 9600, may: '读', in: true },
            { long: 2000, at: 0, may: '读写', in: false },
            { long: 500, at: 7000, may: '读写', in: true },
        ];
        const visit = (way: string, s: number, w: number) => {
            if (s >= table.length || w >= table[s].long) return '越界中断';
            if (!table[s].may.includes(way)) return '保护中断';
            return table[s].in ? table[s].at + w : '缺段中断';
        };
        const [reach, rings] = sorts('分段的保护');
        const got: number[] = [];
        for (const [thing, bin] of reach.items) {
            const [, way, s, w] = thing.match(/^(\S+) \((\d+), (\d+)\)$/)!;
            const end = visit(way, Number(s), Number(w));
            if (typeof end === 'number') got.push(end);
            must(reach.bins[bin] === (typeof end === 'number' ? '得到物理地址' : end), `「${thing}」应当是 ${end}`);
        }
        counts('分段的保护', got);
        for (const [thing, bin] of rings.items) {
            const to = Number(thing.match(/\d/)![0]);
            const may = thing.startsWith('调用') ? to <= 1 : to >= 1;
            must(rings.bins[bin] === (may ? '允许' : '不允许'), `「${thing}」归错了`);
        }
    }
    {
        const events: [string, number][] = [['P1', 1], ['P2', 1], ['P3', 1], ['P2', -1], ['P4', 1], ['P1', -1], ['P3', -1], ['P4', -1], ['P5', 1]];
        const using = new Set<string>();
        let loads = 0;
        const after = events.map(([who, way]) => {
            if (way > 0 && !using.size) loads++;
            if (way > 0) using.add(who);
            else must(using.delete(who), `${who} 没有在用，不能释放`);
            return using.size;
        });
        counts('共享段表', [after[4], after.indexOf(0) + 1, loads, (after[4] - 1) * 160]);
        const [rows] = tables('共享段表');
        must(rows.map(r => r[2]).join() === after.join(), `count 应依次是 ${after}`);
        must(rows.every((r, i) => r[1] === `${events[i][0]} ${events[i][1] > 0 ? '访问' : '释放'}`), '共享段表的事件次序和题干不一致');
    }

    /* ── two systems ── */
    {
        const buddy = (n: number) => 2 ** Math.ceil(Math.log2(n));
        const each = Math.floor(4096 / 200);
        counts('XP 和 Linux', [sum([50, 120, 200, 345].map(p => p - 50))], [buddy(5), (buddy(5) - 5) * 4, 100 * 4, Math.ceil(100 / each) * 4]);
        must(each === 20 && Math.round((1 - 200 / 4096) * 100) === 95, '一页放几个、空着多少不对');
    }
}
