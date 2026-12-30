import type { Must } from '../../../scripts/learn.ts';
import type { Block, Exercise } from '../types.ts';
import { flat } from '../../../scripts/flat.ts';
import { exercises as written } from './exercises.ts';

const exercises = flat(written);

/* ── 算法 ── */

/** 查一张页表：换掉页号，偏移不动。 */
const through = (table: Record<number, number>, size: number, address: number) => {
    const page = Math.floor(address / size);
    if (table[page] === undefined) throw new Error(`第 ${page} 页没有映射`);
    return table[page] * size + (address % size);
};

/** 预复制一轮轮地走。到了 `rounds` 轮，或者剩下的脏页让 `enough` 满意，就停机。 */
function precopy(memory: number, band: number, dirty: number, enough: (left: number, rounds: number) => boolean) {
    const sent: number[] = [];
    let left = memory;
    let time = 0;
    do {
        sent.push(left);
        const spent = left / band;
        time += spent;
        left = Math.min(memory, spent * dirty);
    } while (!enough(left, sent.length) && sent.length < 1000);
    return { sent, left, rounds: sent.length, down: (left / band) * 1000, total: time + left / band, data: sent.reduce((a, b) => a + b, 0) + left };
}

/** 一级一级地查页表，数一数读了几次内存。`host` 是把客户机物理地址变成机器地址要读几次。 */
function walk(levels: number, host: number) {
    let reads = 0;
    for (let level = 0; level < levels; level++) {
        reads += host; // 这一级页表在哪里
        reads += 1; // 读它的一项
    }
    return reads + host; // 数据在哪里
}

/** 每一轮期间写了哪些页，各轮该传哪些页。 */
function rounds(pages: number, writes: number[][], limit: number) {
    const sent = [Array.from({ length: pages }, (_, i) => i)];
    for (const written of writes) {
        const dirty = [...new Set(written)].sort((a, b) => a - b);
        sent.push(dirty);
        if (dirty.length <= limit) return sent;
    }
    throw new Error('还没到停机的时候，写的记录就用完了');
}

/** 从 1 数起，第一个满足条件的数。 */
const first = (ok: (n: number) => boolean) => {
    for (let n = 1; n < 1e7; n++) if (ok(n)) return n;
    throw new Error('找不到');
};

/** 用算法重算每道计算题，和题里写的答案比。 */
export default function check(must: Must) {
    const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
    const by = (topic: string): Exercise => {
        const found = exercises.filter(x => x.topic === topic);
        must(found.length === 1, `考点“${topic}”的题有 ${found.length} 道`);
        return found[0];
    };
    const worked = new Set<string>();

    /** 这道题所有的空，都要和算出来的一样，一个不多，一个不少。 */
    const gives = (topic: string, result: Record<string, number>) => {
        const fields = by(topic).ask.flatMap(a => ('count' in a ? a.count.fields : []));
        must(new Set(fields.map(f => f.name)).size === fields.length, `“${topic}”有两个空同名`);
        must(fields.length === Object.keys(result).length, `“${topic}”有 ${fields.length} 个空，算了 ${Object.keys(result).length} 个`);
        for (const f of fields) must(near(result[f.name], f.answer), `“${topic}”的“${f.name}”写的是 ${f.answer}，算出来是 ${result[f.name]}`);
        worked.add(topic);
    };
    /** 解析里的第 n 张表，各行要和算出来的一样。 */
    const shows = (topic: string, n: number, rows: (string | number)[][], from: Block[] = by(topic).why) => {
        const table = from.flatMap(b => (typeof b === 'object' && 'table' in b ? [b.table] : []))[n];
        must(JSON.stringify(table?.rows) === JSON.stringify(rows), `“${topic}”的第 ${n + 1} 张表和算出来的不一样：${JSON.stringify(rows)}`);
    };
    /** 题干里的第 n 张表。 */
    const told = (topic: string, n = 0) => by(topic).stem.flatMap(b => (typeof b === 'object' && 'table' in b ? [b.table] : []))[n];
    /** 题干里的页表，读成从第一列到第二列的映射。 */
    const given = (topic: string, n: number) => Object.fromEntries(told(topic, n).rows.filter(r => typeof r[1] === 'number').map(r => [Number(r[0]), Number(r[1])])) as Record<number, number>;
    /** 单选、多选题的答案。 */
    const picks = (topic: string, right: string[]) => {
        const pick = by(topic).ask.flatMap(a => ('pick' in a ? [a.pick] : []))[0];
        must(JSON.stringify([pick.answer].flat().map(i => pick.options[i])) === JSON.stringify(right), `“${topic}”应选 ${right}`);
        worked.add(topic);
    };

    /* 两级内存映射 */
    {
        const [guest, vmm] = [given('两级内存映射', 0), given('两级内存映射', 1)];
        const physical = through(guest, 4096, 8300);
        const machine = through(vmm, 4096, physical);
        gives('两级内存映射', { 客户机物理地址: physical, 机器地址: machine });
        const [a, b, c] = [8300, physical, machine].map(x => [Math.floor(x / 4096), x % 4096]);
        shows('两级内存映射', 0, [
            [`虚拟 8300`, ...a, `查客户机页表，${a[0]} → ${b[0]}`],
            [`客户机物理 ${physical}`, ...b, `查 VMM 的表，${b[0]} → ${c[0]}`],
            [`机器 ${machine}`, ...c, '访问真正的内存'],
        ]);
    }

    /* 4 个核，每个核 8 台虚拟机；并行的部分只能摊到真正的核上 */
    {
        const cores = 4;
        const nodes = Array.from({ length: cores }, () => 8).reduce((a, b) => a + b, 0);
        const time = (on: number) => 20 + 80 / Math.min(on, cores);
        gives('多核虚拟化的困难', { 节点数: nodes, 加速比: time(1) / time(nodes) });
    }

    /* 在线迁移：2048 MB，256 MB/s，64 MB/s，剩 10 MB 停机 */
    {
        const run = precopy(2048, 256, 64, left => left <= 10);
        const [one, two, three, four] = run.sent;
        must(run.rounds === 4, `在线迁移举例应跑 4 轮，算出 ${run.rounds}`);
        gives('在线迁移举例', { '第 1 轮': one, '第 2 轮': two, '第 3 轮': three, '第 4 轮': four, 停机时: run.left, 停机时间: run.down, 总迁移时间: run.total, 传输总量: run.data });
        shows('在线迁移举例', 0, [
            ...run.sent.map((mb, i) => [`第 ${i + 1} 轮`, `${mb} MB`, `${mb / 256} s`, `${(mb / 256) * 64} MB`]),
            ['停机', `${run.left} MB`, `${run.left / 256} s`, '已挂起'],
        ]);
        // 甘特图上的时刻
        const ends = run.sent.reduce<number[]>((t, mb) => [...t, t[t.length - 1] + mb / 256], [0]);
        ends.push(run.total);
        const chart = by('在线迁移举例').why.flatMap(b => (typeof b === 'object' && 'gantt' in b ? [b.gantt] : []))[0];
        must(JSON.stringify(chart.lanes[1].bars.map(b => [b[0], b[1]])) === JSON.stringify(ends.slice(1).map((t, i) => [ends[i], t])), '在线迁移的甘特图和算出来的时刻不一样');
        must(chart.lanes[0].bars[0][1] === ends[4] && chart.lanes[2].bars[0][0] === run.total, '在线迁移的甘特图：停业的那一段不对');
        must(run.data - 2048 === 680 && 2048 / 256 === 8, '和静态迁移的比较不对');
        // 弄脏得和传得一样快，就停不下来；慢一点，总能停
        must(precopy(2048, 256, 256, left => left <= 10).left === 2048 && precopy(2048, 256, 240, left => left <= 10).left <= 10, '弄脏的速度到了 256 MB/s 才停不下来');
    }

    /* 停机时间不超过 60 ms */
    {
        const fast = (left: number) => (left / 1250) * 1000 <= 60;
        const day = precopy(16000, 1250, 250, fast);
        const night = precopy(16000, 1250, 625, fast);
        gives('在线迁移的目标', { 白天的轮数: day.rounds, 白天停机: day.down, 晚高峰的轮数: night.rounds, 晚高峰停机: night.down, 白天: day.data, 晚高峰: night.data });
        const tidy = (x: number) => Number(x.toFixed(6));
        shows(
            '在线迁移的目标',
            0,
            [1, 2, 3, 4, 5].map(n => {
                const run = precopy(16000, 1250, 250, (_, done) => done === n);
                return [`${n} 轮`, `${tidy(run.down)} ms`, `${tidy(run.data)} MB`];
            }),
        );
        must(near(night.total, 25.55) && Math.round(day.total) === 16 && Math.round((night.data / day.data - 1) * 10) === 6, '晚高峰的总时间、多传的比例和解析里说的不一样');
    }

    /* 敏感指令都会陷入，才能用陷入再模拟 */
    {
        const table = told('哪台机器可虚拟化');
        const fit = table.head.slice(2).filter((_, m) => table.rows.every(r => r[1] === '否' || r[m + 2] === '陷入'));
        picks('哪台机器可虚拟化', fit);
    }

    /* 段选择器的最低两位 */
    gives('特权级露了馅', Object.fromEntries(['0060', '0061', '0073'].map(h => [`${h}H`, parseInt(h, 16) & 3])));

    /* 三种软件办法：100 万条指令，敏感的占 0.5%，每条的周期数在题干的表里 */
    {
        const all = 1_000_000;
        const sensitive = all * 0.005;
        const plain = all - sensitive;
        // 单位：百万周期
        const ways = told('三种技术算算账').rows.map(r => r.slice(1).map(Number));
        const [read, patch, translate] = ways.map(([ready, one, other]) => (times: number) => (all * ready + times * (plain * one + sensitive * other)) / 1e6);
        const once = first(n => translate(n) < patch(n));
        must(translate(once - 1) >= patch(once - 1) && translate(1000) < patch(1000), '二进制翻译的分界不对');
        gives('三种技术算算账', { 解释执行: read(100), 扫描与修补: patch(100), 二进制翻译: translate(100), 遍数: once });
        const row = (name: string, f: (n: number) => number, ready: number) => [name, ready, Number((f(2) - f(1)).toFixed(6)), f(100), `${Number((f(100) / 100).toFixed(6))} 倍`];
        shows('三种技术算算账', 0, [['真机', 0, 1, 100, '1 倍'], row('解释执行', read, ways[0][0]), row('扫描与修补', patch, ways[1][0]), row('二进制翻译', translate, ways[2][0])]);
        must(near(patch(1), 12.995) && near(translate(1), 51.195) && read(1) === 50, '只执行一遍的数不对');
    }

    /* 影子页表：两张表接起来 */
    {
        const [guest, vmm] = [given('影子页表', 0), given('影子页表', 1)];
        const shadow = Object.fromEntries(Object.entries(guest).map(([page, physical]) => [page, vmm[physical]])) as Record<number, number>;
        const at = through(shadow, 4096, 8000);
        must(at === through(vmm, 4096, through(guest, 4096, 8000)), '影子页表和两级映射走到了不同的地方');
        gives('影子页表', { '虚拟页 0': shadow[0], '虚拟页 1': shadow[1], '虚拟页 2': shadow[2], 机器地址: at, 机器页框: vmm[0] });
        shows('影子页表', 0, [...Object.entries(guest).map(([page, physical]) => [Number(page), physical, vmm[physical]]), [3, '无效', '无效']]);
    }

    /* Type 2：客户机虚拟 → 客户机物理 → 主机虚拟 → 主机物理 */
    {
        const [guest, host] = [given('三次地址变换', 0), given('三次地址变换', 1)];
        const physical = through(guest, 1024, 2500);
        const virtual = 65536 + physical;
        const machine = through(host, 1024, virtual);
        gives('三次地址变换', { 客户机物理地址: physical, 主机虚拟地址: virtual, 主机物理地址: machine });
        const [a, b, c, d] = [2500, physical, virtual, machine].map(x => [Math.floor(x / 1024), x % 1024]);
        shows('三次地址变换', 0, [
            ['客户机虚拟 2500', ...a, `客户机 OS 查自己的页表，${a[0]} → ${b[0]}`],
            [`客户机物理 ${physical}`, ...b, 'VMM 加上起点 65536'],
            [`主机虚拟 ${virtual}`, ...c, `主机 OS 查 VMM 进程的页表，${c[0]} → ${d[0]}`],
            [`主机物理 ${machine}`, ...d, '访问真正的内存'],
        ]);
    }

    /* 嵌套查页表 */
    {
        const [shadow, nested] = [walk(4, 0), walk(4, 4)];
        for (let g = 1; g <= 5; g++) for (let h = 1; h <= 5; h++) must(walk(g, h) === (g + 1) * (h + 1) - 1, `${g} 级和 ${h} 级的公式对不上`);
        const average = (reads: number) => (98 * 100 + 2 * (reads + 1) * 100) / 100;
        const more = average(nested) - average(shadow);
        gives('嵌套查页表', { 用影子页表: shadow, '用 EPT': nested, 用影子页表时: average(shadow), '用 EPT 时': average(nested), 改页表的次数: (more * 1_000_000) / 2000 });
        shows('嵌套查页表', 0, [...[1, 2, 3, 4].map(g => [`第 ${g} 级客户机页表`, '4 次', '1 次']), ['数据所在的页', '4 次', '不算']]);
    }

    /* 脏页追踪 */
    {
        const sent = rounds(8, told('脏页追踪').rows.map(r => String(r[1]).split('、').map(Number)), 1);
        must(sent.length === 4, `脏页追踪应传 4 次，算出 ${sent.length}`);
        gives('脏页追踪', { '第 2 轮': sent[1].length, '第 3 轮': sent[2].length, 停机时: sent[3].length, 一共: sent.flat().length, '4 号页': sent.filter(s => s.includes(4)).length });
        const say = (pages: number[]) => pages.join('、');
        shows('脏页追踪', 0, [
            ['第 1 轮', '0 到 7 号', sent[0].length, say(sent[1])],
            ['第 2 轮', say(sent[1]), sent[1].length, say(sent[2])],
            ['第 3 轮', say(sent[2]), sent[2].length, say(sent[3])],
            ['停机', say(sent[3]), sent[3].length, '已挂起'],
        ]);
    }

    /* 许可证 */
    {
        const copies = (machines: number) => {
            let n = 0;
            while (n * 2 < machines) n++;
            return n;
        };
        const standard = (machines: number) => copies(machines) * 6000;
        gives('许可证怎么买', { 份数: copies(9), 花费: standard(9), 台数: first(n => standard(n) > 42000), 全用标准版: 2 * standard(8 + 8), 全用数据中心版: 2 * 42000 });
        shows('许可证怎么买', 0, [8, 9, 14, 15, 16].map(n => [`${n} 台`, `${copies(n)} 份，${standard(n)} 元`, '42000 元']));
        must(2 * standard(8) === 48000, '平时两台物理机的标准版价钱不对');
    }

    /* 自建还是上云 */
    {
        let used = 0;
        for (let hour = 0; hour < 24; hour++) used += hour === 20 || hour === 21 ? 40 : 4;
        const [own, rent] = [40 * 10.8, used * 0.9];
        // 利用率是 x 时，每台自建服务器的活放到云上要花 24 × 0.9 × x
        gives('自建还是上云', { 用量: used, 自建的利用率: (used / (40 * 24)) * 100, 自建: own, 上云: rent, 价钱的倍数: (24 * 0.9) / 10.8, 利用率的界线: (10.8 / (24 * 0.9)) * 100 });
        must(near(rent / own, 0.35), '上云的总价应是自建的 35%');
        shows('自建还是上云', 0, [
            ['备多少', '一直 40 台', '平时 4 台，抢票时 40 台'],
            ['每天的台时', `${40 * 24}`, `${used}`],
            ['每天的花费', `${own} 元`, `${Number(rent.toFixed(6))} 元`],
        ]);
    }

    /* 机房改造：一台一台地往里放，放不下为止 */
    {
        const fits = (need: number, room: number) => {
            let n = 0;
            while ((n + 1) * need <= room + 1e-9) n++;
            return n;
        };
        const [cpu, memory] = [fits(10 / 3, 75 - 5), fits(12, 192 - 12)];
        const each = Math.min(cpu, memory);
        const least = first(n => n * each >= 30);
        gives('机房改造方案', { '按 CPU 算': cpu, 按内存算: memory, 至少: least, 允许坏一台: first(n => (n - 1) * each >= 30) });
        shows('机房改造方案', 0, [
            ['CPU', `75% − 5% = ${75 - 5}%`, `10% ÷ 3 ≈ ${(10 / 3).toFixed(2)}%`, `${cpu} 台`],
            ['内存', `192 − 12 = ${192 - 12} GB`, '12 GB', `${memory} 台`],
        ]);
    }

    /* 有空要填数的题，一道都不能漏 */
    for (const x of exercises) must(!x.ask.some(a => 'count' in a) || worked.has(x.topic), `“${x.topic}”有计算，还没有重算`);
}
