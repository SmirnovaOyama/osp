import type { Must } from '../../../scripts/learn.ts';
import type { Block, Choice, Cloze, Count, Exercise, Sort } from '../types.ts';
import { flat } from '../../../scripts/flat.ts';
import { exercises as written } from './exercises.ts';

const exercises = flat(written);

/* 用算法重算每道题里的数，和写在题里的答案比。能从题干里读出来的数据就从题干里读，
   这样题干抄错了也会露馅。最后一条规矩：每一个要填数的空都得在这里算过。 */

const K = 1024;
const M = K * K;
const G = K * M;
const T = K * G;
const UNIT: Record<string, number> = { B: 1, KB: K, MB: M, GB: G, TB: T };
/** '2048 MB' 是多少字节。 */
const bytes = (t: string) => {
    const [n, u] = t.split(' ');
    return Number(n) * UNIT[u];
};
const div = (a: number, b: number) => Math.floor(a / b);
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
/** 编出这么多个号，至少要几位。 */
const bitsFor = (n: number) => {
    let bits = 0;
    while (2 ** bits < n) bits++;
    return bits;
};

/** 混合索引：第 n 个逻辑块要过几层索引块，每层取第几项。 */
function route(n: number, direct: number, per: number): number[] {
    if (n < direct) return [];
    let left = n - direct;
    for (let level = 1; ; level++) {
        if (left < per ** level) return Array.from({ length: level }, (_, i) => div(left, per ** (level - 1 - i)) % per);
        left -= per ** level;
    }
}
/** 前 `levels` 层间址全用上，一共能管多少个数据块。 */
const reach = (direct: number, per: number, levels: number) => direct + sum(Array.from({ length: levels }, (_, i) => per ** (i + 1)));

export default function check(must: Must) {
    const seen = new Set<string>();
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

    const of = (topic: string): Exercise => {
        const found = exercises.filter(x => x.topic === topic);
        must(found.length === 1, `考点「${topic}」有 ${found.length} 道题`);
        return found[0];
    };
    const counts = (x: Exercise) => x.ask.flatMap(a => ('count' in a ? [a.count] : []));
    const picks = (x: Exercise): Choice[] => x.ask.flatMap(a => ('pick' in a ? [a.pick] : []));
    const sorts = (x: Exercise): Sort[] => x.ask.flatMap(a => ('sort' in a ? [a.sort] : []));
    const cloze = (x: Exercise): Cloze => x.ask.flatMap(a => ('cloze' in a ? [a.cloze] : []))[0];
    const tables = (list: Block[]) => list.flatMap(b => (typeof b === 'object' && 'table' in b ? [b.table] : []));
    const codes = (list: Block[]) => list.flatMap(b => (typeof b !== 'object' ? [] : 'code' in b ? [b.code] : 'codes' in b ? b.codes.map(c => c.code) : []));

    /** 题干的全部文字。 */
    const asked = (topic: string) => JSON.stringify(of(topic).stem);
    /** 题干里写着的那些号码：'11、12、16' 或 '11、12 和 16'。 */
    const listed = (topic: string, near: RegExp) => (asked(topic).match(near)?.[1].match(/\d+/g) ?? []).map(Number);
    /** 下面用到的条件，题干里真的这么写着。 */
    const states = (topic: string, ...parts: string[]) => {
        for (const p of parts) must(asked(topic).includes(p), `「${topic}」的题干里没有「${p}」`);
    };

    /** 第 nth 组空（从 0 数）的答案就是算出来的这些，一个不多，一个不少。 */
    const gives = (topic: string, nth: number, want: Record<string, number>) => {
        const c: Count | undefined = counts(of(topic))[nth];
        must(!!c && c.fields.length === Object.keys(want).length, `「${topic}」第 ${nth + 1} 组空的个数和算出来的对不上`);
        for (const f of c?.fields ?? []) {
            seen.add(`${topic}/${nth}/${f.name}`);
            must(f.name in want && Math.abs(f.answer - want[f.name]) < 0.005, `「${topic}」第 ${nth + 1} 组「${f.name}」写的是 ${f.answer}，算出 ${want[f.name]}`);
        }
    };
    /** 单选或多选里，合条件的正好是标为正确的那几个。 */
    const chooses = (topic: string, nth: number, fits: (option: string) => boolean) => {
        const q = picks(of(topic))[nth];
        const right = q.options.flatMap((o, i) => (fits(o) ? [i] : []));
        must(same(right, [q.answer].flat()), `「${topic}」第 ${nth + 1} 道选择题标的是 ${[q.answer].flat()}，算出 ${right}`);
    };
    /** 归类题里每一件的归属都和算出来的一样。 */
    const sorted = (topic: string, nth: number, bin: (thing: string) => string) => {
        const q = sorts(of(topic))[nth];
        for (const [thing, b] of q.items) must(q.bins[b] === bin(thing), `「${topic}」里「${thing}」归到「${q.bins[b]}」，算出「${bin(thing)}」`);
    };
    /** 答案的文字里写着这些算出来的式子。 */
    const says = (topic: string, ...parts: string[]) => {
        const text = JSON.stringify([of(topic).why, of(topic).ask]);
        for (const p of parts) must(text.includes(p), `「${topic}」的讲解里没有「${p}」`);
    };

    /* ── 簇与 FAT ── */
    {
        const [t] = tables(of('引入簇的原因').why);
        for (const [size, ...most] of t.rows) {
            const s = bytes(String(size));
            const limits = [2 ** 12 * s, 2 ** 16 * s, Math.min(2 ** 28 * s, 2 ** 32 * 512)];
            most.forEach((cell, i) => cell !== '—' && must(bytes(String(cell)) === limits[i], `簇 ${size} 时 ${t.head[i + 1]} 写的是 ${cell}，算出 ${limits[i] / M} MB`));
        }
        must((2 ** 12 * 512 * 4) / M === 8 && (2 ** 12 * 8 * 512 * 4) / M === 64, 'FAT12 一簇 1 个和 8 个扇区时，磁盘最大不是 8 MB 和 64 MB');
        must((8 * G) / 2 ** 16 === 128 * K, 'FAT16 管 8 GB 分区时一簇不是 128 KB');
    }
    {
        const chains: Record<string, number[]> = { A: listed('画出 FAT', /A 占用 ([\d、]+) 这 4 个/), B: listed('画出 FAT', /B 占用 ([\d、]+) 这 3 个/) };
        must(chains.A.length === 4 && chains.B.length === 3, '题干里两个文件的盘块个数不对');
        const fat = new Map<number, string>();
        for (const c of Object.values(chains)) c.forEach((b, i) => fat.set(b, i + 1 < c.length ? String(c[i + 1]) : 'EOF'));
        const x = of('画出 FAT');
        const code = cloze(x).code;
        for (const [name, c] of Object.entries(chains)) must(code.includes(`${name} 的 FCB   首块 = {{${c[0]}}}`), `文件 ${name} 的首块不对`);
        const filled = [...code.matchAll(/FAT\[(\d+)\] = \{\{(\w+)\}\}/g)].map(m => [Number(m[1]), m[2]]);
        must(same(filled, [...fat].sort((a, b) => a[0] - b[0])), 'FAT 的填空和两条链对不上');
        for (const [block, next, whose] of tables(x.why)[0].rows) must(String(next) === (fat.get(Number(block)) ?? ''), `FAT 表 ${block} 号写的是「${next}」（${whose}）`);
    }
    {
        states('FAT 的表示能力', '64K 个指针', '512 B', '512 MB');
        const pointers = 64 * K;
        let cluster = 1;
        while (pointers * cluster * 512 < 512 * M) cluster *= 2;
        gives('FAT 的表示能力', 0, { 最多能表示: (pointers * 512) / M, 需要的指针: (512 * M) / 512 / K });
        gives('FAT 的表示能力', 1, { 一簇的盘块数: cluster });
        const judge = of('FAT 的表示能力').ask.flatMap(a => ('judge' in a ? [a.judge] : []))[0];
        must(judge.holds === pointers * 512 >= 512 * M, '64K 个指针能不能表示 512 MB，判断错了');
    }
    {
        states('FAT 的大小', '200 GB', '4 KB');
        const blocks = (200 * G) / (4 * K);
        const bits = bitsFor(blocks);
        gives('FAT 的大小', 0, { 盘块数: blocks / M, 至少: bits });
        chooses('FAT 的大小', 0, o => (o === '16 位' ? bits <= 16 : bits > 16 && bits <= 32));
        gives('FAT 的大小', 1, { 'FAT 的大小': (blocks * 4) / M });
        says('FAT 的大小', String(blocks * 4).replace(/\B(?=(\d{3})+$)/g, ' '), `${((200 * G) / 2 ** 16 / M).toFixed(1)} MB`);
    }
    {
        states('簇的大小与空间开销', '4 GB', '10 000 个文件', '半簇', '65 536 个簇', '簇取 4 KB', 'FAT16，表项占 2 B', 'FAT32，表项占 4 B');
        const cluster = (4 * G) / 65536;
        const small = 4 * K;
        const files = 10_000;
        gives('簇的大小与空间开销', 0, { 一簇: cluster / K, FAT: (65536 * 2) / K, 浪费: (files * cluster) / 2 / M });
        gives('簇的大小与空间开销', 1, { FAT: (((4 * G) / small) * 4) / M, 浪费: Math.round(((files * small) / 2 / M) * 100) / 100 });
        says('簇的大小与空间开销', `${Math.round((files * (cluster - small)) / 2 / M)} MB`, `FAT 增大到原来的 ${(((4 * G) / small) * 4) / (65536 * 2)} 倍`);
    }

    /* ── 位示图和空闲空间 ── */
    {
        const x = of('位示图');
        states('位示图', '行号、列号都从 0 开始编号', '盘块从 1 开始编号', '分配两个盘块', '第 300 块', '每行 16 位');
        const map = codes(x.stem)[0]
            .split('\n')
            .filter(l => /^\d/.test(l))
            .map(l => l.replace(/^\d+\s+/, '').replaceAll(' ', ''));
        must(map.length === 5 && map.every(r => r.length === 16), '题干里的位示图不是 5 行 16 列');
        // 一位一位数过去，不用公式：第一位是 1 号盘块。
        const at: [number, number][] = [];
        for (let i = 0; i < 40; i++) for (let j = 0; j < 16; j++) at.push([i, j]);
        const free = at.flatMap(([i, j], n) => (map[i]?.[j] === '0' ? [{ i, j, block: n + 1 }] : []));
        const [a, b] = free;
        gives('位示图', 0, { 第一个的行号: a.i, 第一个的列号: a.j, 第一个的盘块号: a.block, 第二个的行号: b.i, 第二个的列号: b.j, 第二个的盘块号: b.block });
        const [i, j] = at[300 - 1];
        gives('位示图', 1, { 行号: i, 列号: j });
        chooses('位示图', 0, o => o === `map[${a.i}, ${a.j}] 和 map[${b.i}, ${b.j}] 改成 1`);
        says('位示图', `map[${i}, ${j}]`);
    }
    {
        states('位示图的大小', '500 个盘块', '0–499', '字长为 32 位', '这 500 个盘块');
        const words = Math.ceil(500 / 32);
        gives('位示图的大小', 0, { 需要: words, 合: words * 4 });
        // 盘块一个接一个地排进字节里。
        const place = (block: number) => {
            let [byte, bit] = [0, 0];
            for (let b = 0; b < block; b++) if (++bit === 8) [byte, bit] = [byte + 1, 0];
            return { byte, bit };
        };
        const all = Array.from({ length: 500 }, (_, b) => ({ b, ...place(b) }));
        gives('位示图的大小', 1, { 盘块号: all.find(p => p.byte === 37 && p.bit === 5)!.b, 字节号: all[499].byte, 位号: all[499].bit });
        const forms: Record<string, (i: number, j: number) => number> = { '8i + j': (i, j) => 8 * i + j, '32i + j': (i, j) => 32 * i + j, '8j + i': (i, j) => 8 * j + i, '8(i − 1) + j': (i, j) => 8 * (i - 1) + j };
        chooses('位示图的大小', 0, o => all.every(p => forms[o](p.byte, p.bit) === p.b));
        says('位示图的大小', `最后 ${words * 32 - 500} 位`);
    }
    {
        const x = of('空闲区的合并');
        type Hole = [first: number, size: number];
        const holes = tables(x.stem)[0].rows.map(r => [Number(r[1]), Number(r[2])] as Hole);
        const first = holes.find(h => h[1] >= 3)!;
        const best = holes.filter(h => h[1] >= 3).sort((p, q) => p[1] - q[1])[0];
        const back = listed('空闲区的合并', /释放了 ([\d、]+) 号盘块/);
        states('空闲区的合并', '要 3 个连续的盘块');
        must(back.length > 0, '题干里没写释放了哪些盘块');
        gives('空闲区的合并', 0, { 首次适应: first[0], 最佳适应: best[0] });
        // 用一个个盘块来算：分走三块，放回几块，再看连成几段。
        const free = new Set(holes.flatMap(([f, n]) => Array.from({ length: n }, (_, k) => f + k)));
        for (let b = first[0]; b < first[0] + 3; b++) free.delete(b);
        for (const b of back) (must(!free.has(b), `${b} 号本来就空着，谈不上释放`), free.add(b));
        const runs: Hole[] = [];
        for (const b of [...free].sort((p, q) => p - q)) {
            const last = runs[runs.length - 1];
            if (last && last[0] + last[1] === b) last[1]++;
            else runs.push([b, 1]);
        }
        gives('空闲区的合并', 1, { 项数: runs.length, '第 1 项的首块号': runs[0][0], '第 1 项的块数': runs[0][1] });
        must(same(tables(x.why)[0].rows, runs.map((r, i) => [i + 1, ...r])), '合并以后的空闲盘块表不对');
    }
    {
        // 按柱面、磁头、扇区的次序走遍磁盘，每 4 个扇区一个盘块。
        states('从位到扇区', '200 个柱面', '8 条磁道', '32 个扇区', '4 个连续扇区', '第 100 字的第 21 位', '次序从 0 开始编号', '字长 32 位', '盘块 32i + j', '都从 0 编号');
        const starts: [number, number, number][] = [];
        let n = 0;
        for (let c = 0; c < 200; c++) for (let h = 0; h < 8; h++) for (let s = 0; s < 32; s++) if (n++ % 4 === 0) starts.push([c, h, s]);
        gives('从位到扇区', 0, { 盘块总数: starts.length, 位示图: starts.length / 8 });
        const block = 32 * 100 + 21;
        const [c, h, s] = starts[block];
        gives('从位到扇区', 1, { 盘块号: block, 柱面号: c, 磁头号: h, 起始扇区号: s });
        const shown = of('从位到扇区').why.flatMap(b => (typeof b === 'object' && 'bits' in b ? b.bits.fields.map(f => Number(f.value)) : []));
        must(same(shown, [c, h, s]), `三维地址画的是 ${shown}`);
    }

    /* ── 成组链接：真的有一个栈和一张磁盘 ── */
    {
        type Stack = { n: number; free: number[] };
        const x = of('成组链接法');
        const lines = codes(x.stem)[0];
        const cell = (i: number) => Number(lines.match(new RegExp(`free\\[${i}\\]\\s+(\\d+)`))![1]);
        const n = Number(lines.match(/S\.free\s+(\d+)/)![1]);
        // 图里省略的那些盘块号，用不会撞上的数代替。
        const free = Array.from({ length: n }, (_, i) => 10_000 + i);
        for (const i of [0, 1, 96, 97, 98]) free[i] = cell(i);
        let S: Stack = { n, free };
        const disk = new Map<number, Stack>();
        let io = 0;
        const release = (b: number) => {
            if (S.n === 100) (disk.set(b, S), io++, (S = { n: 0, free: [] }));
            S = { n: S.n + 1, free: [...S.free, b] };
        };
        const alloc = () => {
            const b = S.free[S.n - 1];
            if (S.n > 1) S = { n: S.n - 1, free: S.free.slice(0, -1) };
            else (io++, (S = disk.get(b)!));
            return b;
        };
        const sizes = listed('成组链接法', /释放物理块 ([\d、]+)，/).map(b => (release(b), S.n));
        must(sizes.length === 3, '题干没有写明释放的三个盘块');
        const held = S;
        gives('成组链接法', 0, { 'S.free': S.n, 'free[0]': S.free[0], 'free[1]': S.free[1], '135 号块里的盘块号': disk.get(135)!.free.length });
        const written = disk.get(135)!.free;
        states('成组链接法', '申请 4 个物理块');
        const got = Array.from({ length: 4 }, () => [alloc(), S.n]);
        gives('成组链接法', 1, Object.fromEntries(got.map(([b], i) => [`第 ${i + 1} 块`, b])));
        gives('成组链接法', 2, { 'S.free': S.n, 'free[0]': S.free[0], 'free[97]': S.free[97] });
        must(same(tables(x.why)[0].rows.map(r => r[2]), [...sizes, ...got.map(g => g[1])]), '分配回收一步步的 S.free 和表里写的不一样');
        must(io === 2, `读写盘 ${io} 次，讲解里说两次`);
        const [stack, block, after] = codes(x.why);
        must(stack === `S.free    ${held.n}\n${held.free.map((b, i) => `free[${i}]   ${b}`).join('\n')}`, 'A 释放之后的栈和算出来的不一样');
        must(same(block.match(/\d+/g)!.map(Number), [written.length, written[0], written[1], ...written.slice(-4)]), '135 号盘块的内容和算出来的不一样');
        must(after.includes(`S.free    ${S.n}\nfree[0]   ${S.free[0]}`) && after.includes(`free[96]  ${S.free[96]}\nfree[97]  ${S.free[97]}\nfree[98]\n`), 'B 申请之后的图和算出来的不一样');
    }
    {
        // 把填好的程序真的跑起来：随便分、随便收，一个盘块都不能丢，也不能分给两个人。
        const q = cloze(of('成组链接的程序'));
        const whole = q.code.replace(/\{\{(.*?)\}\}/g, '$1');
        must(whole === codes(of('成组链接的程序').why)[0], '填空的答案和讲解里的全部代码不一样');
        const js = whole.replace('int alloc()', 'function alloc()').replace('void release(int b)', 'function release(b)').replace('int b =', 'let b =');
        const make = new Function('S', 'lock', 'unlock', 'read', 'write', `${js}\nreturn { alloc, release };`);
        const works = (program: typeof make) => {
            const S = { n: 1, free: [0] };
            const disk = new Map<number, { n: number; free: number[] }>();
            let locked = false;
            const { alloc, release } = program(
                S,
                () => (locked = true),
                () => (locked = false),
                (b: number) => Object.assign(S, { n: disk.get(b)!.n, free: [...disk.get(b)!.free] }),
                (b: number) => disk.set(b, { n: S.n, free: S.free.slice(0, S.n) }),
            ) as { alloc: () => number; release: (b: number) => void };
            const free = new Set<number>();
            const used = Array.from({ length: 450 }, (_, i) => i + 1);
            let seed = 9;
            const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
            const give = () => {
                const [b] = used.splice(roll(used.length), 1);
                release(b);
                free.add(b);
            };
            const take = () => {
                const b = alloc();
                if (free.size ? !free.delete(b) : b !== 0) return false;
                if (b) (used.push(b), disk.delete(b)); // 分出去就被用户写掉了
                return !locked;
            };
            for (let i = 0; i < 330; i++) give();
            for (let i = 0; i < 4000; i++) if (used.length && (roll(2) || !free.size)) give();
                else if (!take()) return false;
            while (free.size) if (!take()) return false;
            return take();
        };
        must(works(make), '成组链接的程序跑出了错');
    }

    /* ── 偏移量落在哪一块 ── */
    {
        const at = (offset: number, data: number) => ({ block: div(offset, data), rest: offset % data });
        states('偏移量转换为盘块号', '偏移量 3500', '1 KB', '占 4 B');
        const [plain, linked] = [at(3500, K), at(3500, K - 4)];
        gives('偏移量转换为盘块号', 0, { 逻辑块号: plain.block, 块内位移: plain.rest });
        gives('偏移量转换为盘块号', 1, { 逻辑块号: linked.block, 块内位移: linked.rest });
        says('偏移量转换为盘块号', `3500 = ${plain.block} × 1024 + ${plain.rest}`, `3500 = ${linked.block} × 1020 + ${linked.rest}`, `440 + 4 = ${linked.rest + 4}`);

        const chain = listed('同一字节的两种定位', /依次占用 ([\d、]+) 号盘块/);
        const [offset] = listed('同一字节的两种定位', /偏移量为 (\d+)/);
        states('同一字节的两种定位', '1 KB', '占 4 B', '最后 4 B');
        const [hidden, open] = [at(offset, K - 4), at(offset, K)];
        gives('同一字节的两种定位', 0, { 盘块号: chain[hidden.block], 块内位移: hidden.rest, 读盘: hidden.block + 1 });
        gives('同一字节的两种定位', 1, { 盘块号: chain[open.block], 块内位移: open.rest, 读盘: 1 });
        says('同一字节的两种定位', `错开 ${hidden.block * 4} B`, `依次读 ${chain.slice(0, hidden.block).join('、')} 号盘块取指针，再读 ${chain[hidden.block]} 号盘块`, `沿 FAT 查得 ${chain.slice(0, open.block + 1).join(' → ')}`);
    }
    {
        const stops = [/最后一次访问的是 (\d+) 号/, /FCB 位于 (\d+) 号/, /依次占据了 ([\d、]+) 这 4 个/].flatMap(r => listed('寻道距离', r));
        states('寻道距离', '80 个柱面', '18 个盘块');
        must(same(tables(of('寻道距离').why)[0].rows.map(r => r[1]), stops), '寻道的表里盘块号和题干不一样');
        const cylinder = stops.map(b => div(b, 18));
        const legs = cylinder.slice(1).map((c, i) => Math.abs(c - cylinder[i]));
        const x = of('寻道距离');
        must(cylinder[0] === cylinder[1], '50 号和 51 号不在同一个柱面');
        gives('寻道距离', 0, { '50 号和 51 号': cylinder[0], '20 号': cylinder[2], '500 号': cylinder[3], '750 号': cylinder[4], '900 号': cylinder[5] });
        gives('寻道距离', 1, { 寻道距离: sum(legs) });
        must(same(tables(x.why)[0].rows.map(r => r[2]), cylinder) && same(tables(x.why)[0].rows.slice(1).map(r => r[3]), legs), '寻道的表和算出来的不一样');
        for (const b of x.why) if (typeof b === 'object' && 'disk' in b) must(same(b.disk.path, cylinder) && b.disk.max === 79, `磁头图画的是 ${b.disk.path}`);
        says('寻道距离', `${legs.join(' + ')} = ${sum(legs)}`);
        must(80 * 18 === 1440, '软盘的容量对不上');
    }

    /* ── 索引 ── */
    {
        states('最大文件长度', '1000 GB', '10 个盘块', '前 9 个为直接地址', '512 B');
        const blocks = (1000 * G) / 512;
        const bits = bitsFor(blocks);
        const width = Math.ceil(bits / 8);
        gives('最大文件长度', 0, { 盘块数: blocks / M, 至少: bits, 盘块号占: width });
        gives('最大文件长度', 1, { 一个索引块放: 512 / width, 最大文件: ((9 + 512 / width) * 512) / K });
    }
    {
        states('混合索引', '10 个直接块', '1 个三级间接块', '均为 512 B', '大小为 4 B', '第 10 MB');
        const per = 512 / 4;
        const most = reach(10, per, 3) * 512;
        gives('混合索引', 0, { 最大: 10 * 512 });
        gives('混合索引', 1, { 一个索引块放: per, '1 GB 又': div(most % G, M), 再加: (most % M) / K });
        must(div(most, G) === 1, '最大文件不是 1 GB 多');
        const reads = (offset: number) => route(div(offset, 512), 10, per).length + 1;
        gives('混合索引', 2, { 访问磁盘: reads(10 * M) });
        must([9 * M, 10 * M - 1, 10 * M].every(o => reads(o) === reads(10 * M)), '「第 10 MB」两种理解的次数不一样');
        says('混合索引', `${String(reach(10, per, 3)).replace(/\B(?=(\d{3})+$)/g, ' ')} × 512 B`);
        must(reach(10, per, 2) * 512 === 8 * M + 69 * K, '前两级间接管不到 8 MB + 69 KB');
    }
    {
        // 盘块里写着什么，全从题干的图里读。
        const x = of('索引节点换算');
        const [node, ...rest] = codes(x.stem);
        const addr = new Map([...node.matchAll(/i\.addr\((\d+)\)\s+(\d+)/g)].map(m => [Number(m[1]), Number(m[2])]));
        const inside = (code: string) => new Map([...code.matchAll(/\[(\d+)\]\s+(\d+)/g)].map(m => [Number(m[1]), Number(m[2])]));
        const block = new Map([428, 9123, 331].map((n, i) => [n, inside(rest[i])]));
        must(addr.size === 13, `索引节点里有 ${addr.size} 个地址项`);
        const find = (offset: number) => {
            const n = div(offset, K);
            const way = route(n, 10, 256);
            let at = addr.get(way.length ? 9 + way.length : n)!;
            for (const i of way) at = block.get(at)?.get(i) ?? NaN;
            return { 物理盘块号: at, 块内位移: offset % K };
        };
        states('索引节点换算', '1 KB', '占 4 B', '256 个地址', '① 9999；② 18 000；③ 420 000');
        [9999, 18_000, 420_000].forEach((o, i) => {
            gives('索引节点换算', i, find(o));
            const row = tables(x.why)[0].rows[i];
            must(same([row[1], row[3], row[4]], [div(o, K), find(o).物理盘块号, find(o).块内位移]), `偏移量 ${o} 那一行写错了`);
        });
        must(10 + 256 + 256 ** 2 - 1 === 65_801, '二次间址的范围写错了');
    }
    {
        states('混合索引换算', '13 个地址项', '第 0–9 个地址项为直接地址', '第 10 个地址项为一次', '第 11 个地址项为二次', '第 12 个地址项为三次', '512 B', '占 3 B', '170 个', '5000、15 000、150 000');
        const per = div(512, 3);
        must(per === 170, '每个盘块放不了 170 个盘块地址');
        const where = (offset: number) => {
            const n = div(offset, 512);
            const way = route(n, 10, per);
            return { n, item: way.length ? 9 + way.length : n, way, rest: offset % 512 };
        };
        const [a, b, c] = [5000, 15_000, 150_000].map(where);
        gives('混合索引换算', 0, { 逻辑块号: a.n, 地址项: a.item, 块内偏移: a.rest });
        gives('混合索引换算', 1, { 逻辑块号: b.n, 地址项: b.item, 索引块的第几项: b.way[0], 块内偏移: b.rest });
        gives('混合索引换算', 2, { 逻辑块号: c.n, 地址项: c.item, 第一层取第几项: c.way[0], 第二层取第几项: c.way[1], 块内偏移: c.rest });
        const reads = [0, 10, 10 + per, 10 + per + per ** 2].map(n => route(n, 10, per).length + 1);
        gives('混合索引换算', 3, { 最少: Math.min(...reads), 最多: Math.max(...reads) });
    }
    {
        states('设计索引节点', '大小为 4 KB', '占 4 B', '前 48 KB 中的任何一个字节，系统读盘 1 次', '前 4 MB 中的任何一个字节，系统最多读盘 2 次', '前 4 GB 中的任何一个字节，系统最多读盘 3 次', '16 GB');
        const [block, per] = [4 * K, K];
        // 试遍每种搭配，合要求的里面地址项最少的只有一种。
        const fits: number[][] = [];
        for (let d = 0; d <= 16; d++)
            for (let one = 0; one <= 5; one++)
                for (let two = 0; two <= 5; two++)
                    for (let three = 0; three <= 2; three++) {
                        const upto = [d, d + one * per, d + one * per + two * per ** 2, d + one * per + two * per ** 2 + three * per ** 3].map(n => n * block);
                        if (upto[0] >= 48 * K && upto[1] >= 4 * M && upto[2] >= 4 * G && upto[3] >= 16 * G) fits.push([d, one, two, three]);
                    }
        const least = Math.min(...fits.map(sum));
        const best = fits.filter(f => sum(f) === least);
        must(best.length === 1, `地址项最少的搭配有 ${best.length} 种`);
        const [d, one, two, three] = best[0];
        gives('设计索引节点', 0, { 直接地址: d, 一次间址: one, 二次间址: two, 三次间址: three });
        must(Math.min(...fits.filter(f => f[3] === 0).map(sum)) === 17, '不用三次间址时不是 17 个地址项');
        const data = (10 * M) / block;
        // 一块一块地分，用到没见过的索引块就记一个。
        const index = new Set<string>();
        for (let n = 0; n < data; n++) {
            const way = route(n, d, per);
            way.forEach((_, i) => index.add([way.length, ...way.slice(0, i)].join('/')));
        }
        gives('设计索引节点', 1, { 数据块: data, 索引块: index.size, 读盘: route(data - 1, d, per).length + 1 });
        says('设计索引节点', `共 ${least} 个`);
    }

    /* ── 搬动盘块：真的读，真的写 ── */
    {
        states('移动一个数据块', '100 个数据块', '将首个数据块移到文件尾部');
        let io = 0;
        {
            // 连续：盘块在哪个位置，就是第几块。
            const disk = Array.from({ length: 100 }, (_, i) => i + 1);
            const read = (i: number) => (io++, disk[i]);
            const write = (i: number, v: number) => void (io++, (disk[i] = v));
            const last = read(99);
            for (let i = 98; i >= 0; i--) write(i + 1, read(i));
            write(0, last);
            must(same(disk, [100, ...Array.from({ length: 99 }, (_, i) => i + 1)]), '连续方式搬完，次序不对');
        }
        const contiguous = io;
        io = 0;
        const next = new Map(Array.from({ length: 100 }, (_, i) => [i + 1, i + 2 <= 100 ? i + 2 : 0] as [number, number]));
        const fcb = { first: 1, last: 100 };
        const read = (b: number) => (io++, next.get(b)!);
        const write = (b: number, to: number) => void (io++, next.set(b, to));
        const second = read(fcb.first);
        read(fcb.last);
        write(fcb.last, fcb.first);
        write(fcb.first, 0);
        Object.assign(fcb, { first: second, last: fcb.first });
        const order: number[] = [];
        for (let b = fcb.first; b; b = next.get(b)!) order.push(b);
        must(same(order, [...Array.from({ length: 99 }, (_, i) => i + 2), 1]) && fcb.last === 1, '隐式链接搬完，链不对');
        gives('移动一个数据块', 0, { '① 连续': contiguous, '② 单级索引': 0, '③ 显式链接': 0, '④ 隐式链接': io });
    }
    {
        states('插入一条记录', '200 条记录', '第 30 条记录', '1 KB，其中 4 B 存放指针');
        const [records, at] = [200, 30];
        const forward = (at - 1) * 2 + 1;
        const backward = (records - at + 1) * 2 + 1;
        gives('插入一条记录', 0, { 最少: Math.min(forward, backward) });
        must(forward < backward, '往前挪并不省');
        says('插入一条记录', `${records - at + 1} × 2 + 1 = ${backward} 次`);
        gives('插入一条记录', 1, { 最少: at - 1 + 1 + 1, 最大长度: (2 ** 32 * (K - 4)) / G });
    }

    /* ── 速度 ── */
    {
        const time = (pieces: number, each: number, seek: number, wait: number, move: number) => pieces * (seek + wait + each * move);
        const rows = tables(of('磁盘碎片整理').why)[0].rows;
        const [far, near] = [time(50, 1, 6, 3, 0.2), time(1, 50, 6, 3, 0.2)].map(t => Math.round(t * 1000) / 1000);
        must(same(rows.map(r => r[2]), [`${far} ms`, `${near} ms`]), `碎片整理的例子算出 ${far} 和 ${near}`);
        says('磁盘碎片整理', `${far - near} ms`);
        states('盘块分布与读盘速度', '100 个盘块全部分散', '100 个盘块恰好占满', '8 ms', '6000 转/分', '每条磁道有 100 个盘块', '占 100 个盘块', '每 4 个相邻的盘块', '25 个簇');
        const turn = 60_000 / 6000;
        const move = turn / 100;
        gives('盘块分布与读盘速度', 0, { 平均旋转延迟: turn / 2, 传输一块: move });
        const [a, b, c] = [time(100, 1, 8, turn / 2, move), time(25, 4, 8, turn / 2, move), time(1, 100, 8, turn / 2, move)];
        gives('盘块分布与读盘速度', 1, { '① 全部分散': a, '② 按簇分散': b, '③ 一条磁道': c });
        must(Math.round(a / c) === 57 && Math.round(a / b) === 4, `三种摆法差 ${a / c} 倍和 ${a / b} 倍`);
    }
    {
        states('缓存命中与写回', '0.1 ms', '一共需要 10 ms');
        const mean = (hit: number) => hit * 0.1 + (1 - hit) * 10;
        gives('缓存命中与写回', 0, { '命中率 95%': mean(0.95), '命中率 90%': mean(0.9) });
        const slower = mean(0.9) / mean(0.95) - 1;
        must(slower > 0.8 && slower < 0.9, `命中率降 5 个百分点，慢了 ${slower}`);
    }
    {
        const size = 2;
        gives('RAID 的校验', 0, { 'RAID 0': 8 * size, 'RAID 1': 4 * size, 'RAID 5': 7 * size });
        const xor = (list: string[]) => Number(list.reduce((a, b) => a ^ parseInt(b, 2), 0).toString(2));
        gives('RAID 的校验', 1, { 校验块: xor(['0110', '1101', '0011']), '盘 2 的数据': xor(['0101', '1100', '0010']) });
        states('RAID 的校验', '8 块 2 TB', 'RAID 0、RAID 1、RAID 5', '有 4 块盘', '3 块盘存数据，1 块盘存奇偶校验', '0110、1101、0011', '0101、1100、0010');
    }

    /* ── 一致性 ── */
    {
        type Step = { note: [string, number, number] } | { set: [string, number] };
        const lines = codes(of('先记录，后修改').stem)[0].split('\n');
        const steps = lines.flatMap((l): Step[] => {
            const note = l.match(/记 <T, (\w), (\d+), (\d+)>/);
            const set = l.match(/改 (\w)：\d+ -> (\d+)/);
            return note ? [{ note: [note[1], Number(note[2]), Number(note[3])] }] : set ? [{ set: [set[1], Number(set[2])] }] : [];
        });
        must(steps.length === 4, '转账的步骤没有读全');
        states('先记录，后修改', 'A 有 500 元，B 有 200 元', '从 A 转 100 元到 B');
        for (const [who, from, to] of [['A', 500, 400], ['B', 200, 300]] as const) must(lines.some(l => l.endsWith(`改 ${who}：${from} -> ${to}`)) && lines.some(l => l.endsWith(`记 <T, ${who}, ${from}, ${to}>`)), `${who} 的修改和记录对不上`);
        must(lines.length === 6 && lines[0].endsWith('记 <T 开始>') && lines[5].endsWith('记 <T 托付>') && lines.every((l, i) => l.startsWith(`${i + 1} `)), '转账的六步写乱了');
        /** 做完前 n 步就断电，再按记录表恢复；没有托付，一律 undo。 */
        const crash = (list: Step[], n: number) => {
            const disk: Record<string, number> = { A: 500, B: 200 };
            const log: [string, number, number][] = [];
            for (const s of list.slice(0, n)) {
                if ('note' in s) log.push(s.note);
                else disk[s.set[0]] = s.set[1];
            }
            for (const [x, old] of log.reverse()) disk[x] = old;
            return disk;
        };
        const right = [steps[1], steps[0], steps[2], steps[3]];
        gives('先记录，后修改', 0, crash(steps, 1));
        gives('先记录，后修改', 1, crash(right, 2));
        const total = (d: Record<string, number>) => d.A + d.B;
        must([0, 1, 2, 3, 4].every(n => total(crash(right, n)) === 700), '改对以后仍有断电的时刻会丢钱');
        must(total(crash(steps, 1)) === 600 && [2, 3, 4].every(n => total(crash(steps, n)) === 700), '放反的后果和讲解里说的不一样');
        // 哪两步该对调：对调以后，开始在最前，托付在最后，每次修改之前都已经记过。
        const safe = (list: string[]) =>
            list[0].includes('<T 开始>') &&
            list[5].includes('<T 托付>') &&
            list.every((l, i) => {
                const who = l.match(/改 (\w)/)?.[1];
                return !who || list.slice(0, i).some(p => p.includes(`记 <T, ${who},`));
            });
        must(!safe(lines), '原来的次序并没有错');
        chooses('先记录，后修改', 0, o => {
            const [a, b] = o.match(/\d/g)!.map(n => Number(n) - 1);
            const list = [...lines];
            [list[a], list[b]] = [list[b], list[a]];
            return safe(list);
        });
    }
    {
        const x = of('按日志恢复');
        const log = codes(x.stem)[0]
            .split('\n')
            .flatMap(l => l.match(/<(.*)>/)?.[1] ?? []);
        const point = log.indexOf('检查点');
        must(codes(x.stem)[0].split('\n').slice(0, -1).every((l, i) => l.trim().startsWith(`${i + 1} `)), '日志的序号不连续');
        const names = [...new Set(log.flatMap(l => l.match(/^T\d/) ?? []))];
        const begun = (t: string) => log.indexOf(`${t} 开始`);
        const given = (t: string) => log.indexOf(`${t} 托付`);
        const last = names.filter(t => begun(t) < point).pop()!;
        const deal = (t: string) => (begun(t) < begun(last) || (given(t) >= 0 && given(t) < point) ? '无须处理' : given(t) >= 0 ? 'redo' : 'undo');
        sorted('按日志恢复', 0, deal);
        must(names.filter(t => begun(t) < begun(last)).every(t => given(t) >= 0 && given(t) < point), '检查点之前还有别的事务没做完，只看最后一个会漏');
        const changes = log.flatMap((l, i) => {
            const m = l.match(/^(T\d), (\w), (\d+), (\d+)$/);
            return m ? [{ i, t: m[1], x: m[2], old: Number(m[3]), now: Number(m[4]) }] : [];
        });
        for (const c of changes) {
            const before = changes.filter(p => p.x === c.x && p.i < c.i).pop();
            must(!before || before.now === c.old, `第 ${c.i + 1} 条的旧值和前一次写进去的新值接不上`);
        }
        // 检查点之后的修改，故障时哪些已经落盘说不准：每一种都要恢复成同一个结果。
        const late = changes.filter(c => c.i > point);
        const ends = new Set<string>();
        for (let on = 0; on < 2 ** late.length; on++) {
            const disk: Record<string, number> = {};
            for (const c of [...changes].reverse()) disk[c.x] = c.old;
            for (const c of changes) if (c.i < point || on & (1 << late.indexOf(c))) disk[c.x] = c.now;
            for (const c of [...changes].reverse()) if (deal(c.t) === 'undo') disk[c.x] = c.old;
            for (const c of changes) if (deal(c.t) === 'redo') disk[c.x] = c.now;
            ends.add(JSON.stringify(Object.entries(disk).sort()));
        }
        must(ends.size === 1, `恢复出 ${ends.size} 种结果`);
        gives('按日志恢复', 0, Object.fromEntries(JSON.parse([...ends][0]) as [string, number][]));
        for (const b of x.why)
            if (typeof b === 'object' && 'gantt' in b)
                for (const l of b.gantt.lanes) must(same(l.bars, [[begun(l.name) + 1, given(l.name) >= 0 ? given(l.name) + 1 : log.length + 1, l.name]]), `时间线上 ${l.name} 画错了`);
        must(point + 1 === 6 && log.length + 1 === 12, '检查点和故障的序号变了');
    }
    {
        sorted('共享锁与互斥锁', 0, thing => {
            const [held, want] = thing.split('，');
            return held === '没有锁' || (held === '有共享锁' && want === '申请共享锁') ? '立即获得' : '必须等待';
        });
        for (const [held, share, own] of tables(of('共享锁与互斥锁').why)[0].rows) must(share === (held === '互斥锁' ? '等待' : '得到') && own === (held === '没有' ? '得到' : '等待'), `锁的表里「${held}」一行错了`);
        gives('共享锁与互斥锁', 0, { 只有互斥锁: 10 * 20, 用共享锁: 20 });
    }
    {
        const x = of('链接计数的检查');
        const [entries, nodes] = tables(x.stem);
        states('链接计数的检查', `${entries.rows.length} 个目录项`);
        const real = new Map<number, number>();
        for (const [, node] of entries.rows) real.set(Number(node), (real.get(Number(node)) ?? 0) + 1);
        const kept = new Map(nodes.rows.map(r => [Number(r[0]), Number(r[1])]));
        gives('链接计数的检查', 0, Object.fromEntries([...real].map(([node, n]) => [`${node} 号`, n])));
        chooses('链接计数的检查', 0, o => {
            const node = Number(o.split(' ')[0]);
            return kept.get(node)! < real.get(node)!;
        });
        for (const [node, n, count, says] of tables(x.why)[0].rows) {
            const [a, b] = [real.get(Number(node))!, kept.get(Number(node))!];
            must(n === a && count === b && String(says).startsWith(a === b ? '正确' : b > a ? 'count 偏大' : 'count 偏小'), `${node} 号那一行不对`);
        }
        const wrong = [...real].filter(([node, n]) => kept.get(node) !== n).map(([node, n]) => `${node} 号改成 ${n}`);
        says('链接计数的检查', ...wrong);
    }

    /* ── 每个要填的数都算过 ── */
    for (const x of exercises) counts(x).forEach((c, i) => c.fields.forEach(f => must(seen.has(`${x.topic}/${i}/${f.name}`), `「${x.topic}」第 ${i + 1} 组「${f.name}」没有重算过`)));
}
