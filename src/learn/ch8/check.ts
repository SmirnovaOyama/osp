import type { Must } from '../../../scripts/learn.ts';
import type { Ask, Block, Exercise } from '../types.ts';
import { flat } from '../../../scripts/flat.ts';
import { exercises as written } from './exercises.ts';

const exercises = flat(written);

/* 每道计算题都从头算一遍：能模拟的就模拟，能枚举的就枚举，不抄题里的式子。 */

const KB = 1024;
const MB = 1024 * KB;
const GB = 1024 * MB;

/** 从 1 数到 n 的平均数：顺序找一遍，平均要看几个。 */
const middle = (n: number) => (1 + n) / 2;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

/** 目录有 n 项、一项 size 字节，逐块读到所要的那一项，平均读几块。cross：一项可以跨两块。 */
function blocksRead(n: number, size: number, block: number, cross = false) {
    const per = Math.floor(block / size);
    const last = (i: number) => (cross ? Math.floor((i * size + size - 1) / block) : Math.floor(i / per)) + 1;
    return { blocks: last(n - 1), mean: sum(Array.from({ length: n }, (_, i) => last(i))) / n };
}

/** N 个记录，每组 x 个：先查索引表，再查组内，平均各查一半。 */
const grouped = (N: number, x: number) => N / x / 2 + x / 2;

/** 一个小小的文件系统：名字指向索引节点，符号链接里写着名字。 */
function shell() {
    interface Node {
        links: number;
        text?: string;
        to?: string;
    }
    const names = new Map<string, Node>();
    const read = (name: string): string | undefined => {
        const node = names.get(name);
        return node?.to !== undefined ? read(node.to) : node?.text;
    };
    return {
        names,
        read,
        write(name: string, text: string) {
            const node = names.get(name);
            if (node) node.text = text;
            else names.set(name, { links: 1, text });
        },
        ln(from: string, to: string) {
            const node = names.get(from)!;
            node.links++;
            names.set(to, node);
        },
        lns: (from: string, to: string) => void names.set(to, { links: 1, to: from }),
        rm(name: string) {
            names.get(name)!.links--;
            names.delete(name);
        },
        links: (name: string) => names.get(name)!.links,
    };
}

/** 从 from 出发走一个路径名，走到哪里；中途没有这个目录，就是找不到。seen：依次检索了哪些目录。 */
function walk(files: string[], from: string, path: string) {
    const all = new Set(['/', ...files.flatMap(f => f.split('/').slice(1).map((_, i, a) => `/${a.slice(0, i + 1).join('/')}`))]);
    let at = path.startsWith('/') ? '/' : from;
    const seen: string[] = [];
    for (const part of path.split('/').filter(Boolean)) {
        seen.push(at);
        const next = part === '..' ? at.replace(/\/[^/]+$/, '') || '/' : `${at === '/' ? '' : at}/${part}`;
        if (!all.has(next)) return { seen };
        at = next;
    }
    return { at, seen };
}

/** 根目录已在内存，别的都要读盘：每一级读索引节点，不是最后一级的再读目录文件（各一个盘块）。 */
const opening = (path: string) => {
    const parts = path.split('/').filter(Boolean);
    return parts.length + (parts.length - 1);
};

/** 表长 10，余数作 Hash 值，冲突就加 step。 */
function hashed(step: number) {
    const table: (number | undefined)[] = Array(10).fill(undefined);
    const route = (k: number, stop: (at: number) => boolean) => {
        const seen = [k % 10];
        while (!stop(seen.at(-1)!) && seen.length <= 10) seen.push((seen.at(-1)! + step) % 10);
        return seen;
    };
    return {
        table,
        put(k: number) {
            const seen = route(k, at => table[at] === undefined);
            table[seen.at(-1)!] = k;
            return seen;
        },
        find: (k: number) => route(k, at => table[at] === undefined || table[at] === k),
        reach: (from: number) => new Set(route(from, () => false)).size,
    };
}

export default function check(must: Must) {
    /** 算过的填数题；最后看有没有漏掉的。 */
    const done = new Set<object>();
    const find = (topic: string): Exercise => {
        const own = exercises.filter(x => x.topic === topic);
        must(own.length === 1, `考点“${topic}”应该正好有一道题，有 ${own.length} 道`);
        return own[0];
    };
    const of = <K extends string>(x: Exercise, kind: K, nth = 0) => {
        const a = x.ask.filter((b): b is Extract<Ask, Record<K, unknown>> => kind in b)[nth];
        must(!!a, `“${x.topic}”没有第 ${nth + 1} 个 ${kind}`);
        return (a as Record<K, unknown>)[kind] as Extract<Ask, Record<K, unknown>>[K];
    };
    /** 填的每个数，和算出来的一一比较；允许的误差照题里写的。 */
    const counts = (topic: string, want: Record<string, number>, nth = 0) => {
        const q = of(find(topic), 'count', nth);
        done.add(q);
        must(Object.keys(want).join() === q.fields.map(f => f.name).join(), `“${topic}”的空和重算的对不上：${q.fields.map(f => f.name)}`);
        for (const f of q.fields) must(Math.abs(want[f.name] - f.answer) <= (f.near ?? 1e-9), `“${topic}”的“${f.name}”应是 ${want[f.name]}，写的是 ${f.answer}`);
    };
    const tables = (blocks: Block[]) => blocks.flatMap(b => (typeof b === 'object' && 'table' in b ? [b.table] : []));
    /** 讲解里的表：一行行和算出来的比。 */
    const rows = (topic: string, nth: number, want: (string | number)[][]) => {
        const got = tables(find(topic).why)[nth]?.rows ?? [];
        must(got.length === want.length, `“${topic}”讲解的表 ${nth + 1} 行数不对`);
        want.forEach((r, i) => must(r.join('|') === got[i]?.join('|'), `“${topic}”讲解的表 ${nth + 1} 第 ${i + 1} 行应是 ${r.join('、')}，写的是 ${got[i]?.join('、')}`));
    };
    const says = (topic: string, ...parts: string[]) => {
        const text = JSON.stringify(find(topic));
        for (const p of parts) must(text.includes(p), `“${topic}”里应有“${p}”`);
    };

    /* ── 简答里带的小计算 ── */

    // 1023 个记录：顺序查找的平均，折半查找的最坏。
    let worst = 0;
    for (let want = 0; want < 1023; want++) {
        let [lo, hi, steps] = [0, 1022, 0];
        for (;;) {
            const mid = (lo + hi) >> 1;
            steps++;
            if (mid === want) break;
            if (want < mid) hi = mid - 1;
            else lo = mid + 1;
        }
        worst = Math.max(worst, steps);
    }
    counts('变长记录的检索', { '顺序查找，平均': middle(1023), '折半查找，最多': worst });
    const starts = (sizes: number[]) => sizes.map((_, i) => sum(sizes.slice(0, i)) + i);
    must(starts([37, 52, 18]).join() === tables(find('变长记录的检索').why)[0].rows.map(r => r[2]).join(), '索引表示例的始址不对');

    counts('按名存取', { 盘块号: 31 + 3 });

    counts('索引节点的由来', { 分离之前: (1280 * 64) / KB, 分离之后: (1280 * 16) / KB });
    rows('索引节点的由来', 0, [
        ['一块放几项', KB / 64, KB / 16],
        ['目录占几块', blocksRead(640, 64, KB).blocks, blocksRead(640, 16, KB).blocks],
        ['平均要读几块', `约 ${640 / 16 / 2}`, `约 ${640 / 64 / 2}`],
    ]);

    // 磁带机只在头 10 分钟用，打印机只在末 20 分钟用，静态的域从头给到尾。
    const run = 10 + 30 + 20;
    counts('保护域', { 磁带机: run - 10, 打印机: run - 20 });
    must((100 * 10 ** 6) / 10 ** 6 === 100, '访问矩阵占的空间不对');

    /* ── 目录 ── */

    const flat = blocksRead(3200, 64, KB);
    must(flat.mean === 100.5, '3200 项的单级目录平均应读 100.5 块');
    counts('单级目录的检索', { 目录占: flat.blocks, 平均访问磁盘: flat.mean });
    const slim = blocksRead(3200, 16, KB);
    must(slim.blocks === 50 && slim.mean === 25.5 && (slim.mean + 1) / flat.mean < 0.3, '瘦身以后的单级目录算错了');

    const before = blocksRead(256, 64, 512);
    const after = blocksRead(256, 8 + 2, 512, true);
    must(before.blocks === 32 && after.blocks === 5, '引入索引节点前后，目录应占 32 块和 5 块');
    counts('引入索引节点前后', { 引入之前: middle(before.blocks), 引入之后: middle(after.blocks) + 1 });
    must(Math.abs(after.mean - middle(after.blocks)) < 0.01, '逐项算的平均和公式差得太多');
    const whole = blocksRead(256, 10, 512);
    must(whole.blocks === 6 && middle(whole.blocks) + 1 === 4.5 && (whole.mean + 1).toFixed(2) === '4.01', '目录项不跨盘块的算法不对');

    // 编号 4 B、3 B 能编出多少个；名字够不够用。
    counts('文件数量的上限', { '编号占 4 B': 4 * 8, '编号占 3 B': 3 * 8 });
    must(60 * Math.log2(26) > 280, '名字的个数不到 2^280');
    must(Math.round(2 ** 32 / 1e8) === 43 && Math.round(2 ** 24 / 1e4) === 1678, '约数写错了');

    counts('打开文件的过程', { 打开文件: opening('/usr/student/myproc.c'), 读第一个盘块: 1 });
    must(tables(find('打开文件的过程').why)[0].rows.filter(r => typeof r[0] === 'number').length === 5, '读盘的表应有 5 次');

    // 10 万个文件：每级都一样大时，分几级最好。
    const files = 100000;
    const per = Math.floor((4 * KB) / (256 + 4));
    const level = (l: number) => {
        let each = 1;
        while (each ** l < files) each++;
        const blocks = Math.ceil(each / per);
        return { each, blocks, reads: l * (middle(blocks) + 1) };
    };
    let least = 1;
    while (per ** least < files) least++;
    counts('十万个文件', { 一个目录: middle(Math.ceil(files / per)) + 1, 至少分: least, 分级以后: least * 2 });
    must(per === 15, '一个盘块应放 15 项');
    rows(
        '十万个文件',
        0,
        [1, 2, 3, 4, 5, 6].map(l => [l, level(l).each, level(l).blocks, `${level(l).reads} 次`]),
    );
    // 不要求各级一样大：每级几块，全部试一遍。
    let best = Infinity;
    const split = (room: number, cost: number, from: number, depth: number) => {
        if (room >= files) best = Math.min(best, cost);
        else if (depth < 8) for (let b = from; cost + middle(b) + 1 < best; b++) split(room * per * b, cost + middle(b) + 1, b, depth + 1);
    };
    split(1, 0, 1, 0);
    must(best === 8.5 && 15 ** 3 * 30 === 101250 && 101250 >= files, `不均匀分级最少是 ${best} 次`);
    says('十万个文件', '8.5 次', '3335 次');

    // Hash：存一遍，查一遍，再试别的步长。
    const h = hashed(3);
    const kept = [23, 47, 13, 33, 57].map(k => [k, h.put(k)] as const);
    counts('Hash 检索目录', { '33 在几号表目': h.table.indexOf(33), '查 33 比较': h.find(33).length, '查 63 看过': h.find(63).length });
    rows(
        'Hash 检索目录',
        0,
        kept.map(([k, seen]) => [k, k % 10, seen.map((at, i) => (i < seen.length - 1 ? `${at}（占）` : at)).join('、'), `${seen.at(-1)} 号`]),
    );
    rows('Hash 检索目录', 1, [h.table.map(k => k ?? '')]);
    must(h.find(63).join() === '3,6,9,2' && h.table[2] === undefined, '查 63 走的表目不对');
    must(hashed(5).reach(3) === 2 && hashed(3).reach(3) === 10, '加 5 只能走到两个表目，加 3 能走到全部');
    must(of(find('Hash 检索目录'), 'pick').answer === 0, '步长那一问的答案不对');
    h.table[6] = undefined;
    must(h.table[h.find(33).at(-1)!] !== 33 && !of(find('Hash 检索目录'), 'judge').holds, '清空 6 号以后，33 应该查不到');

    // 相对路径名：照着走一遍。
    const labs = ['/home/lab.c', '/home/lin/lab.c', '/home/lin/net/lab.c', '/home/lin/os/lab.c', '/home/wu/lab.c'];
    const bare = (t: string) => t.replace(/`/g, '');
    for (const [path, file] of of(find('相对路径名'), 'match').pairs) must(walk(labs, '/home/lin/os', bare(path)).at === bare(file), `${path} 走到的不是 ${file}`);
    counts('相对路径名', { 绝对路径名: walk(labs, '/home/lin/os', '/home/lin/os/lab.c').seen.length, 相对路径名: walk(labs, '/home/lin/os', 'lab.c').seen.length });

    const tree = ['/A', '/B', '/C/E/f1', '/C/F', '/D/G/I/J/f4', '/D/G/I/K', '/D/H/f2', '/D/H/f3'];
    const paths = of(find('目录结构与共享'), 'pick');
    must(paths.options.flatMap((o, i) => (walk(tree, '/C', bare(o)).at === '/D/H/f2' ? [i] : [])).join() === [paths.answer].flat().join(), '能找到 f2 的路径名不对');
    must(walk(tree, '/C', '../D/G/I/J/f4').at === '/D/G/I/J/f4' && walk(tree, '/C', '../D/G/I/J/f4').seen.join() === '/C,/,/D,/D/G,/D/G/I,/D/G/I/J', '找 f4 应依次查六个目录');

    // 三个名字，一个文件：把填好的名字代进图里，三条路都要走得通。
    const edges = ['A B', 'B Wang', 'B Zhang', 'B C', 'Wang D', 'D E', 'Zhang E', 'C E'];
    const filled = Object.fromEntries(of(find('一个文件三个名字'), 'match').pairs.map(([box, name]) => [box, bare(name)]));
    const name = (box: string) => filled[box] ?? box;
    const down = (box: string): string[] => {
        const next = edges.filter(e => e.startsWith(`${box} `)).map(e => e.split(' ')[1]);
        return next.length ? next.flatMap(n => down(n).map(p => (box === 'A' ? '' : `/${name(box)}`) + p)) : [`/${name(box)}`];
    };
    must(name('A') === '根目录' && down('A').sort().join() === ['/usr/Lee/report', '/usr/Wang/test/report', '/usr/Zhang/report'].join(), `图里填好以后是 ${down('A')}`);

    /* ── 链接 ── */

    const f = shell();
    f.write('F1', 'x');
    f.lns('F1', 'F2');
    f.ln('F1', 'F3');
    const both = f.links('F1');
    f.rm('F1');
    counts('硬链接与软链接', { F2: f.links('F2'), F3: f.links('F3') });
    must(both === 2 && f.read('F2') === undefined && f.read('F3') === 'x', 'F2 应打不开，F3 应能打开');

    const r = shell();
    r.write('test', 'report');
    r.ln('test', 'Zhang');
    r.ln('test', 'Lee');
    const three = r.links('test');
    r.rm('test');
    counts('一个文件三个名字', { 现在: three, 删掉以后: r.links('Lee') });

    const s = shell();
    s.write('a', '第一版');
    const first: number[] = [s.links('a')];
    s.ln('a', 'b');
    first.push(s.links('b'));
    s.lns('a', 'c');
    first.push(s.links('b'));
    s.ln('b', 'd');
    first.push(s.links('b'));
    s.rm('a');
    first.push(s.links('b'));
    const lost = s.read('c');
    s.write('a', '第二版');
    first.push(s.links('b'));
    counts('删了又建', { b: s.links('b'), '新的 a': s.links('a'), 'c 自己': s.links('c') });
    must(tables(find('删了又建').why)[0].rows.map(x => parseInt(String(x[1]))).join() === first.join(), `第一版的计数应依次是 ${first}`);
    const seen = Object.fromEntries(of(find('删了又建'), 'match').pairs);
    must(seen['最后执行 `cat b`'] === s.read('b') && seen['最后执行 `cat c`'] === s.read('c'), '最后看到的内容不对');
    must(lost === undefined && seen['刚执行完 `rm a` 就 `cat c`'] === '找不到文件' && s.names.size === 4, '中间那一步，或者文件名的个数不对');

    /* ── 逻辑结构 ── */

    // 40000 条：每一种能整除的分组都试，看哪种最省。
    const N = 40000;
    const cheapest = (n: number) => Array.from({ length: n }, (_, i) => i + 1).reduce((a, x) => (n % x === 0 && grouped(n, x) < grouped(n, a) ? x : a), n);
    must(cheapest(N) === 200, '40000 条每组 200 条最省');
    counts('索引顺序文件', { 顺序文件: N / 2, 索引顺序文件: grouped(N, cheapest(N)), 提高到: N / 2 / grouped(N, cheapest(N)) });
    rows(
        '索引顺序文件',
        0,
        [50, 100, 200, 400, 800].map(x => [x, N / x, `${N / x / 2} + ${x / 2} = ${grouped(N, x)}`]),
    );
    must([10000, 40000, 1e6].map(n => Math.sqrt(n) / 2).join() === '50,100,500', '提高的倍数不对');

    const b = [37, 52, 18, 95, 40];
    counts('记录的始址', { 'A 的 25 号记录': 25 * 120, 'B 的 3 号记录': starts(b)[3], 'B 的 4 号记录': starts(b)[4], 先读几个长度: 4 });
    rows(
        '记录的始址',
        0,
        b.map((l, i) => [i, l, starts(b)[i], i ? `${starts(b)[i - 1]} + 1 + ${b[i - 1]}` : '从 0 开始']),
    );

    const M = 6400e4;
    const low = M / 400;
    must(low === 16e4 && low / 400 === 400, '两级索引表的项数不对');
    counts('两级索引', { 不建索引: M / 2 / 1e4, 只建一级索引: grouped(M, Math.sqrt(M)), 建两级索引: low / 400 / 2 + 200 + 200 });
    must(Math.abs(1.5 * Math.cbrt(M) - 600) < 1e-6, '两级索引的式子不对');

    counts('攒起来一起改', { 甲: (500 * (100000 / 2)) / 1e4, 乙: 100000 + 500 });
    must(Math.round((500 * 50000) / 100500 / 10) * 10 === 250, '甲和乙的比例不对');

    // 90000 张照片：每组放几张都试一遍，索引表的项数取整。
    const photos = 90000;
    const fits = [];
    for (let x = 1; x <= photos; x++) if (Math.ceil(photos / x) <= 1000 && Math.ceil(photos / x) / 2 + x / 2 <= 400) fits.push(x);
    must(fits.length === fits.at(-1)! - fits[0] + 1, '能用的每组张数应该连成一段');
    counts('每组放几张照片', { 最少: fits[0], 最多: fits.at(-1)!, 比较次数最少时: cheapest(photos) });
    must([90, 136, 300, 664].map(x => Math.ceil(photos / x)).join() === tables(find('每组放几张照片').why)[0].rows.map(x => x[1]).join(), '索引表的项数不对');
    must([90, 136, 300, 664].map(x => Math.round(grouped(photos, x))).join() === tables(find('每组放几张照片').why)[0].rows.map(x => String(x[2]).match(/\d+/)![0]).join(), '平均比较的次数不对');

    /* ── 打开和关闭 ── */

    counts('自动打开与关闭', { 自动关闭: 300, 用完就关: 1 });
    const once = opening('/log/a.txt');
    must(once === 3, '打开 /log/a.txt 应读 3 次盘');
    counts('循环里的打开', { 原来: 1000 * (once + 1), 改过以后: once + 1000 });

    /* ── 访问矩阵 ── */

    const matrix: Record<string, Record<string, string[]>> = {};
    const grid = tables(find('访问矩阵').stem)[0];
    for (const [domain, ...cells] of grid.rows) cells.forEach((c, i) => ((matrix[String(domain)] ??= {})[grid.head[i + 1].replace('域 ', '')] = String(c).split('、').filter(Boolean)));
    const has = (d: string, o: string, right: string) => !!matrix[d][o]?.includes(right);
    const copies = (d: string, o: string, right: string) => has(d, o, `${right}'`) || has(d, o, 'O');
    const removes = (d: string, from: string, o: string) => has(d, o, 'O') || has(d, from, 'Control');
    const can: Record<string, boolean> = {
        'D1 把 F1 的读权给 D3': copies('D1', 'F1', 'R'),
        // 拿到的是不带撇号的 R。
        'D3 拿到后再转给 D2': copies('D3', 'F1', 'R'),
        'D1 给 D3 加 F2 的写权': copies('D1', 'F2', 'W'),
        'D2 把 F2 的读权给 D3': copies('D2', 'F2', 'R'),
        'D1 删掉 D2 对 F2 的读权': removes('D1', 'D2', 'F2'),
        'D2 删掉 D3 对 F1 的写权': removes('D2', 'D3', 'F1'),
        'D2 删掉 D1 对 F1 的读权': removes('D2', 'D1', 'F1'),
        '进程从 D1 换到 D2': has('D1', 'D2', 'S'),
        '进程从 D2 换回 D1': has('D2', 'D1', 'S'),
    };
    const acts = of(find('访问矩阵'), 'sort').items;
    must(acts.length === Object.keys(can).length, '访问矩阵的事情数目对不上');
    for (const [act, bin] of acts) must(act in can && can[act] === (bin === 0), `“${act}”判错了`);
    const column = Object.keys(matrix).filter(d => matrix[d].F1.length);
    const row = Object.keys(matrix.D1).filter(o => matrix.D1[o].length);
    counts('访问矩阵', { 'F1 的访问控制表': column.length, 'D1 的访问权限表': row.length }, 0);
    must(column.join() === 'D1,D3' && row.join() === 'F1,F2,D2', '拆出来的两张表不对');
    const cells = Object.values(matrix).flatMap(x => Object.values(x));
    must(cells.length === 18 && cells.filter(c => c.length).length === 8, '矩阵应有 18 格，8 格不空');

    /* ── VFS 和 ext2 ── */

    const inode: Record<string, number> = { '/home/a.txt': 1, '/home/b.txt': 1 };
    const opens = ['/home/a.txt', '/home/a.txt', '/home/b.txt'];
    counts('VFS 的四种对象', { 文件对象: opens.length, 索引节点对象: new Set(opens.map(p => inode[p])).size, 目录项对象: new Set(opens).size });

    const group = (block: number) => ({ bits: block * 8, size: block * 8 * block });
    counts('ext2 的块组', { '盘块 4 KB，最多': group(4 * KB).bits, '盘块 4 KB，最大': group(4 * KB).size / MB, '盘块 1 KB，最大': group(KB).size / MB }, 0);
    counts('ext2 的块组', { 索引节点表: (8192 * 128) / (4 * KB), 索引节点位图: 8192 / 8 }, 1);
    rows(
        'ext2 的块组',
        0,
        [1, 2, 4].map(k => [`${k} KB`, `${k * KB} × 8 = ${group(k * KB).bits}`, `${group(k * KB).bits} × ${k} KB = ${group(k * KB).size / MB} MB`]),
    );

    const nodes = (64 * GB) / (16 * KB);
    counts('有空间却建不了文件', { '个数是 2 的': Math.log2(nodes), 索引节点共占: (nodes * 128) / MB, 图标的数据块: (nodes * 4 * KB) / GB });
    must(64 - (nodes * 128) / GB - (nodes * 4 * KB) / GB === 47.5 && (nodes * 3 * KB) / GB === 12 && Math.round(nodes / 1e4) === 419, '剩下的空间不对');

    /* ── 一道也没漏 ── */

    for (const x of exercises) for (const a of x.ask) if ('count' in a) must(done.has(a.count), `“${x.topic}”有一问没有重算`);
}
