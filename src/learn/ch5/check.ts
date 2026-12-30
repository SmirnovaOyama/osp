import type { Must } from '../../../scripts/learn.ts';
import { flat } from '../../../scripts/flat.ts';
import { exercises as written } from './exercises.ts';

const exercises = flat(written);

type Hole = [at: number, size: number];
type Way = 'FF' | 'NF' | 'BF' | 'WF';

/** 动态分区：空闲分区表和四种找法。 */
class Memory {
    holes: Hole[];
    used = new Map<string, Hole>();
    next = 0;
    way: Way;
    constructor(holes: Hole[], way: Way) {
        this.holes = holes.map(h => [...h] as Hole).sort((a, b) => a[0] - b[0]);
        this.way = way;
    }
    find(n: number): number {
        const fit = this.holes.map((h, i) => ({ i, h })).filter(x => x.h[1] >= n);
        if (!fit.length) return -1;
        if (this.way === 'FF') return fit[0].i;
        if (this.way === 'BF') return fit.reduce((a, b) => (b.h[1] < a.h[1] ? b : a)).i;
        if (this.way === 'WF') return fit.reduce((a, b) => (b.h[1] > a.h[1] ? b : a)).i;
        return (fit.find(x => x.h[0] >= this.next) ?? fit[0]).i;
    }
    ask(who: string, n: number): number {
        const i = this.find(n);
        if (i < 0) return -1;
        const [at, size] = this.holes[i];
        this.used.set(who, [at, n]);
        this.next = i + 1 < this.holes.length ? this.holes[i + 1][0] : 0;
        if (size === n) this.holes.splice(i, 1);
        else this.holes[i] = [at + n, size - n];
        return at;
    }
    free(who: string) {
        this.holes.push(this.used.get(who)!);
        this.used.delete(who);
        this.holes.sort((a, b) => a[0] - b[0]);
        for (let i = 0; i + 1 < this.holes.length;) {
            const [a, b] = [this.holes[i], this.holes[i + 1]];
            if (a[0] + a[1] === b[0]) {
                this.holes[i] = [a[0], a[1] + b[1]];
                this.holes.splice(i + 1, 1);
            } else i++;
        }
    }
    /** 像题里那样写：240K 起 70，460K 起 180。 */
    say(): string {
        return this.holes.map(([at, n]) => `${at ? `${at}K` : 0} 起 ${n}`).join('，');
    }
    /** 按地址排好的占用情况，可以和图里的条比。 */
    bars(): [number, number, string][] {
        return [...this.used].map(([who, [at, n]]) => [at, at + n, who] as [number, number, string]).sort((a, b) => a[0] - b[0]);
    }
}

/** 伙伴系统：伙伴的地址是起始地址和块的大小按位异或。 */
class Buddy {
    free = new Map<number, number>();
    used = new Map<string, Hole>();
    constructor(size: number) {
        this.free.set(0, size);
    }
    ask(who: string, n: number): number {
        let want = 1;
        while (want < n) want *= 2;
        const fit = [...this.free].filter(([, size]) => size >= want).sort((a, b) => a[1] - b[1] || a[0] - b[0])[0];
        if (!fit) return -1;
        let [at, size] = fit;
        this.free.delete(at);
        while (size > want) {
            size /= 2;
            this.free.set(at + size, size);
        }
        this.used.set(who, [at, size]);
        return at;
    }
    /** 返回连着合并了几次。 */
    give(who: string): number {
        let [at, size] = this.used.get(who)!;
        this.used.delete(who);
        let merged = 0;
        while (this.free.get(at ^ size) === size) {
            this.free.delete(at ^ size);
            at = Math.min(at, at ^ size);
            size *= 2;
            merged++;
        }
        this.free.set(at, size);
        return merged;
    }
    bars(): [number, number, string][] {
        return [...this.used].map(([who, [at, size]]) => [at, at + size, who] as [number, number, string]).sort((a, b) => a[0] - b[0]);
    }
}

/** 快表按最近最久未用替换，数没命中的次数。 */
function misses(pages: Iterable<number>, slots: number): number {
    const table: number[] = [];
    let n = 0;
    for (const p of pages) {
        const i = table.indexOf(p);
        if (i >= 0) table.splice(i, 1);
        else {
            n++;
            if (table.length === slots) table.shift();
        }
        table.push(p);
    }
    return n;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const K = 1024;

/** 用算法重算每道计算题，和题里写的答案比。 */
export default function check(must: Must) {
    const got = new Set<string>();
    const of = (topic: string) => {
        const e = exercises.find(x => x.topic === topic);
        if (!e) throw new Error(`没有这道题：${topic}`);
        return e;
    };
    /** 第几个 count 里，各空依次应该是这些数。 */
    const counts = (topic: string, ...want: number[][]) => {
        const has = of(topic).ask.flatMap(a => ('count' in a ? [a.count] : []));
        must(has.length === want.length, `${topic}：有 ${has.length} 个填数的问，算了 ${want.length} 个`);
        got.add(topic);
        want.forEach((row, i) => {
            const fields = has[i]?.fields ?? [];
            must(fields.length === row.length, `${topic} 第 ${i + 1} 问：有 ${fields.length} 个空，算了 ${row.length} 个`);
            row.forEach((v, j) => {
                const f = fields[j];
                if (!f) return;
                const near = f.near ?? (Number.isInteger(f.answer) ? 1e-9 : Math.max(0.005, Math.abs(f.answer) * 0.002));
                must(Math.abs(f.answer - v) <= near, `${topic} 第 ${i + 1} 问，${f.name}：写的是 ${f.answer}，算出来是 ${v}`);
            });
        });
    };
    /** 第几个选择题选中的那几项的文字。 */
    const picks = (topic: string, ...want: (string | string[])[]) => {
        const has = of(topic).ask.flatMap(a => ('pick' in a ? [a.pick] : []));
        must(has.length === want.length, `${topic}：有 ${has.length} 个选择，核对了 ${want.length} 个`);
        want.forEach((w, i) => {
            const p = has[i];
            if (!p) return;
            const text = [p.answer].flat().map(n => p.options[n]);
            must(same(text, [w].flat()), `${topic} 第 ${i + 1} 个选择：选的是 ${text.join('、')}，应当是 ${[w].flat().join('、')}`);
        });
    };
    const tables = (topic: string) => [...of(topic).stem, ...of(topic).why].flatMap(b => (typeof b === 'object' && 'table' in b ? [b.table] : []));
    const gantts = (topic: string) => [...of(topic).stem, ...of(topic).why].flatMap(b => (typeof b === 'object' && 'gantt' in b ? [b.gantt] : []));
    const rows = (topic: string, i: number, want: (string | number)[][]) => {
        const has = tables(topic)[i]?.rows;
        must(same(has, want), `${topic} 第 ${i + 1} 张表：写的是 ${JSON.stringify(has)}，算出来是 ${JSON.stringify(want)}`);
    };
    const lanes = (topic: string, i: number, want: [string, [number, number, string][]][]) => {
        const has = gantts(topic)[i]?.lanes.map(l => [l.name, l.bars]);
        must(same(has, want), `${topic} 第 ${i + 1} 张图：写的是 ${JSON.stringify(has)}，算出来是 ${JSON.stringify(want)}`);
    };

    // 简答题里的小计算。
    {
        const at = 20000;
        counts('重定位', [at + 1200, at + 3400, 3400]);
        rows('重定位', 0, [['取数指令', 1200, at + 1200], ['要取的数', 3400, at + 3400]]);
        const size = [3000, 1800, 2600];
        const from = size.map((_, i) => size.slice(0, i).reduce((a, b) => a + b, 0));
        const all = size.reduce((a, b) => a + b, 0);
        counts('静态链接', [from[1], from[2], from[1] + 450, all]);
        rows('静态链接', 0, ['A', 'B', 'C'].map((m, i) => [m, size[i], from[i], `${from[i]}–${from[i] + size[i] - 1}`]));
        const [code, data, users, page] = [120, 36, 25, 4];
        counts('分段的共享与保护', [(code / page) * users, users, code + users * data, users * (code + data)]);
        rows('分段的共享与保护', 0, [['每个进程的表项', code / page, 1], ['25 个进程合计', (code / page) * users, users]]);
        must((100 + 40 * 4) / 100 === 2.6, '内存保护靠谁：慢几倍算错了');
    }

    // 有效访问时间。
    {
        const eat = (t: number, tlb: number, hit: number) => hit * (tlb + t) + (1 - hit) * (tlb + 2 * t);
        counts('有效访问时间', [eat(1, 0.1, 0.85)]);
        must(Math.abs(eat(1, 0.1, 0.85) - (2 * 1 + 0.1 - 1 * 0.85)) < 1e-12, '有效访问时间：两种写法不相等');
        counts('快表的作用', [2 * 0.2, eat(0.2, 0, 0.9)]);
    }

    // 页号、页表项各要几位。
    {
        const [pages, page] = [32, 2 * K];
        const bits = (n: number) => Math.ceil(Math.log2(n));
        counts('页表项的位数', [bits(pages), bits(page)], [pages, bits((K * K) / page)]);
        must(bits((K * K) / 2 / page) === 8, '页表项的位数：减半以后应是 8 位');
        picks('页表项的位数', '页表仍有 32 项，每项可以缩短 1 位');
    }

    // 分页的地址变换。
    {
        const table = [2, 4, 6, 7];
        const to = (a: number) => {
            const [p, d] = [Math.floor(a / K), a % K];
            return [a, p, d, table[p] ?? '越界', p < table.length ? table[p] * K + d : '无'];
        };
        counts('分页的地址变换', [1023, 2500, 3500].map(a => to(a)[4] as number));
        rows('分页的地址变换', 0, [1023, 2500, 3500, 4500].map(to));
        rows('分页的地址变换', 1, table.map((b, p) => [p, b]));
        must(8 * K + 404 === 8596 && 7 * K + 404 === 7572, '分页的地址变换：两个错的选项算法不对');
        picks('分页的地址变换', '页号越界，系统产生越界中断');
    }

    // 多级页表要几层。
    {
        const [offset, per] = [12, Math.log2((4 * K) / 4)];
        const levels = Math.ceil((64 - offset) / per);
        counts('多级页表的层数', [levels]);
        must(64 - offset - per * (levels - 1) === 2, '多级页表的层数：最高层应剩 2 位');
        must((2 ** (64 - offset - per * 4) * 4) / K === 16, '多级页表的层数：5 层时最高层应占 16 KB');
    }

    // 分段的地址变换。
    {
        const table = [[50, 10], [60, 3], [70, 5], [120, 8], [150, 4]];
        const to = (s: number, d: number) => (s >= table.length ? '段号越界' : d >= table[s][1] * K ? '段内地址越界' : table[s][0] * K + d);
        const ask = of('分段的地址变换').ask;
        const sort = ask.flatMap(a => ('sort' in a ? [a.sort] : []))[0];
        for (const [thing, bin] of sort.items) {
            const [s, d] = thing.match(/\d+/g)!.map(Number);
            const r = to(s, d);
            must(sort.bins[bin] === (typeof r === 'number' ? '能变换' : r), `分段的地址变换：${thing} 分错了类`);
        }
        counts('分段的地址变换', [to(0, 137) as number, to(2, 3600) as number]);
        rows('分段的地址变换', 0, table.map(([at, n], s) => [s, `${at}K`, `${n} KB`]));
        const line = (s: number, d: number) => {
            const r = to(s, d);
            const n = table[s] ? table[s][1] * K : '';
            const test = r === '段号越界' ? `${s} ≥ ${table.length}` : typeof r === 'number' ? `${d} < ${n}` : `${d} ≥ ${n}`;
            return [`(${s}, ${d})`, n, test, typeof r === 'number' ? `${table[s][0] * K} + ${d} = ${r}` : '越界中断'];
        };
        rows('分段的地址变换', 1, [line(0, 137), line(1, 4000), line(2, 3600), line(5, 230)]);
    }

    // 首次适应算法走完一串请求。
    {
        const m = new Memory([[40, 600]], 'FF');
        const steps: [string, number][] = [['1', 200], ['2', 70], ['3', 150], ['2', 0], ['4', 80], ['3', 0], ['5', 100], ['6', 60], ['7', 50], ['6', 0]];
        const table: string[][] = [];
        const image: [string, [number, number, string][]][] = [];
        for (const [who, n] of steps) {
            const at = n ? m.ask(who, n) : (m.free(who), 0);
            table.push([n ? `作业 ${who} 申请 ${n}` : `作业 ${who} 释放`, n ? `${at}K` : '', m.say()]);
            image.push([`${n ? '+' : '−'}${who}`, [[0, 40, 'S'], ...m.bars()]]);
        }
        counts('首次适应算法', ['1', '4', '5', '7'].map(j => m.used.get(j)![0]), m.holes.map(h => h[1]));
        rows('首次适应算法', 0, table);
        lanes('首次适应算法', 0, image);
    }

    // 首次适应和最佳适应对着走。
    {
        const steps = [300, 100, -300, 150, 50, 90];
        const walk = (way: Way) => {
            const m = new Memory([[0, 512]], way);
            const said = steps.map(n => (n > 0 ? m.ask(String(n), n) : m.free(String(-n)), m.say()));
            return { m, said };
        };
        const [ff, bf] = [walk('FF'), walk('BF')];
        counts('首次与最佳适应', ff.m.holes.flat(), bf.m.holes.flat());
        rows('首次与最佳适应', 0, steps.map((n, i) => [`${n > 0 ? '申请' : '释放'} ${Math.abs(n)}`, ff.said[i], bf.said[i]]));
        lanes('首次与最佳适应', 0, [['首次', ff.m.bars()], ['最佳', bf.m.bars()]]);
        must(ff.m.ask('80', 80) === 400 && same(ff.m.holes, [[290, 10], [480, 32]]), '首次与最佳适应：首次适应再申请 80 KB 的结果不对');
        must(bf.m.ask('80', 80) === -1 && bf.m.holes.reduce((a, h) => a + h[1], 0) === 122, '首次与最佳适应：最佳适应再申请 80 KB 的结果不对');
        picks('首次与最佳适应', '只有首次适应算法能够满足');
    }

    // 一串作业，哪种算法装得下。
    {
        const holes: Hole[] = [[100, 32], [150, 10], [200, 5], [220, 218], [530, 96]];
        const walk = (way: Way) => {
            const m = new Memory(holes, way);
            return [96, 20, 200].map(n => m.ask(String(n), n));
        };
        const [ff, bf] = [walk('FF'), walk('BF')];
        must(ff[2] === -1 && bf.every(x => x >= 0), '分配算法的选择：结论不对');
        counts('分配算法的选择', bf);
        picks('分配算法的选择', '只有最佳适应算法');
        rows('分配算法的选择', 0, holes.map(([at, n], i) => [i + 1, `${n} KB`, `${at}K`]));
        must(ff[0] === 220 && ff[1] === 100, '分配算法的选择：首次适应放的位置不对');
    }

    // 存储层次放大到秒。
    {
        const times = 1 / 0.5e-9;
        counts('存储层次的访问时间', [2e-9 * times, 100e-9 * times, (10e-3 * times) / 86400]);
        must(Math.round(10e-3 / 100e-9) === 100000, '存储层次的访问时间：内存和磁盘差的倍数不对');
    }

    // 对换：换出谁、花多久。
    {
        const all = [
            { id: 'P1', state: '运行', rank: 5, size: 80, shared: 0 },
            { id: 'P2', state: '阻塞', rank: 4, size: 140, shared: 20 },
            { id: 'P3', state: '阻塞', rank: 2, size: 120, shared: 20 },
            { id: 'P4', state: '就绪', rank: 1, size: 150, shared: 0 },
        ];
        rows('对换的代价和策略', 0, all.map(p => [p.id, p.state, p.rank, `${p.size} MB`]));
        const out = all.filter(p => p.state === '阻塞').sort((a, b) => a.rank - b.rank)[0];
        const write = out.size - out.shared;
        const ms = (mb: number) => (mb / 200) * 1000 + 10;
        picks('对换的代价和策略', out.id);
        counts('对换的代价和策略', [write, ms(write), ms(90)]);
        must(write >= 90 && ms(write) + ms(90) === 970, '对换的代价和策略：总时间不对');
    }

    // 覆盖区要多大。
    {
        const size: Record<string, number> = { A: 25, B: 50, C: 35, D: 30, E: 45, F: 20 };
        const kids: Record<string, string[]> = { A: ['B', 'C'], B: ['D'], C: ['E', 'F'] };
        const driver = 10;
        const path = (m: string): number => size[m] + Math.max(0, ...(kids[m] ?? []).map(path));
        const all = Object.values(size).reduce((a, b) => a + b, 0);
        const [one, two] = [Math.max(size.B, size.C), Math.max(size.D, size.E, size.F)];
        counts('覆盖区的大小', [all, one, two, size.A + driver + one + two], [path('A') + driver]);
    }

    // 四串请求，四个赢家。
    {
        const holes: Hole[] = [[0, 100], [1000, 50], [2000, 120]];
        const ways: Way[] = ['FF', 'NF', 'BF', 'WF'];
        const name: Record<Way, string> = { FF: '首次适应', NF: '循环首次适应', BF: '最佳适应', WF: '最坏适应' };
        const pairs = of('四种分配算法').ask.flatMap(a => ('match' in a ? a.match.pairs : []));
        const table: (string | number)[][] = [];
        for (const [head, tail] of pairs) {
            const [who, list] = head.split('：');
            const stuck = ways.map(way => {
                const m = new Memory(holes, way);
                return list.split('、').findIndex(n => m.ask(n + Math.random(), Number(n)) < 0) + 1;
            });
            const wins = ways.filter((_, i) => !stuck[i]);
            must(wins.length === 1 && name[wins[0]] === tail, `四种分配算法：${who} 的赢家是 ${wins.map(w => name[w]).join('、')}`);
            table.push([who, ...stuck.map(n => n || '**满足**')]);
        }
        rows('四种分配算法', 0, table);
        const bf = new Memory(holes, 'BF');
        [10, 20, 100, 100].forEach((n, i) => bf.ask(`${i}`, n));
        const left = (at: number) => bf.holes.filter(h => Math.floor(h[0] / 1000) === at / 1000 && h[0] - at < 200).reduce((a, h) => a + h[1], 0);
        counts('四种分配算法', holes.map(h => left(h[0])));
    }

    // 伙伴系统。
    {
        const b = new Buddy(1024);
        const wants: [string, number][] = [['A', 100], ['B', 50], ['C', 200], ['D', 60]];
        const image: [string, [number, number, string][]][] = [];
        const at = wants.map(([who, n]) => {
            const r = b.ask(who, n);
            image.push([`+${who}`, b.bars()]);
            return r;
        });
        const waste = wants.map(([who, n]) => b.used.get(who)![1] - n);
        rows('伙伴系统', 0, wants.map(([who, n], i) => [who, `${n} KB`, `${n + waste[i]} KB`, `${waste[i]} KB`]));
        const merged = ['B', 'A'].map(who => {
            const r = b.give(who);
            image.push([`−${who}`, b.bars()]);
            return r;
        });
        must(same(merged, [0, 0]), '伙伴系统：B 和 A 释放时不该合并');
        must(same([...b.free].sort((x, y) => x[0] - y[0]), [[0, 128], [128, 64], [512, 512]]), '伙伴系统：释放 B 和 A 以后的空闲块不对');
        const last = b.give('D');
        image.push(['−D', b.bars()]);
        counts('伙伴系统', at, [waste.reduce((x, y) => x + y, 0)], [last, b.free.size]);
        lanes('伙伴系统', 0, image);
        const again = new Buddy(1024);
        wants.forEach(([who, n]) => again.ask(who, n));
        again.give('B');
        again.give('A');
        must(again.ask('new', 150) === 512, '伙伴系统：150 KB 的请求应从 512K 开始');
        picks('伙伴系统', '系统从 512K 处划出 256 KB 分配给它');
    }

    // 紧凑：全挪和只挪一个。
    {
        const jobs: [string, number, number][] = [['P1', 100, 80], ['P2', 230, 60], ['P3', 360, 140], ['P4', 580, 60]];
        const [low, end, want] = [100, 640, 150];
        const os: [number, number, string] = [0, 100, 'OS'];
        const holesOf = (list: [string, number, number][]): Hole[] => {
            const sorted = [...list].sort((a, b) => a[1] - b[1]);
            const holes: Hole[] = [];
            let at = low;
            for (const [, from, n] of sorted) {
                if (from > at) holes.push([at, from - at]);
                at = from + n;
            }
            if (end > at) holes.push([at, end - at]);
            return holes;
        };
        const barsOf = (list: [string, number, number][]) => [os, ...[...list].sort((a, b) => a[1] - b[1]).map(([p, from, n]) => [from, from + n, p] as [number, number, string])];
        let at = low;
        let moved = 0;
        const packed = jobs.map(([p, from, n]) => {
            const to = at;
            at += n;
            if (to !== from) moved += n;
            return [p, to, n] as [string, number, number];
        });
        // 只搬一个作业，搬到哪里都试一遍，看能不能凑出一块够大的。
        const one = jobs.flatMap(([p, , n], i) => {
            const rest = jobs.filter((_, j) => j !== i);
            const best = holesOf(rest).flatMap(([a, room]) => {
                const spots: [string, number, number][][] = [];
                for (let to = a; to + n <= a + room; to += 10) spots.push([...rest, [p, to, n]]);
                return spots.map(s => Math.max(...holesOf(s).map(h => h[1])));
            });
            return [[p, n, Math.max(...best)] as [string, number, number]];
        });
        const ok = one.filter(x => x[2] >= want).sort((a, b) => a[1] - b[1]);
        must(ok[0][0] === 'P2' && ok[1][1] > ok[0][1], '移动量最小的紧凑：该搬的不是 P2');
        must(same(one.map(x => x[2]), [130, 180, 150, 140]), `移动量最小的紧凑：各能凑出 ${one.map(x => x[2]).join('、')}`);
        picks('移动量最小的紧凑', ok[0][0]);
        const after = jobs.map(j => (j[0] === 'P2' ? (['P2', 500, 60] as [string, number, number]) : j));
        const m = new Memory(holesOf(after), 'FF');
        m.ask('new', want);
        counts('移动量最小的紧凑', [moved, holesOf(packed)[0][1], packed[2][1]], [500, 500 * K + 2500, Math.max(...m.holes.map(h => h[1]))]);
        lanes('移动量最小的紧凑', 0, [['内存', barsOf(jobs)]]);
        lanes('移动量最小的紧凑', 1, [['移动前', barsOf(jobs)], ['方案一', barsOf(packed)], ['方案二', barsOf(after)]]);
    }

    // 页面多大合适。
    {
        const cost = (s: number, p: number) => ((s / p) * 8) / K + p / 2 / K;
        const sizes = [1, 2, 4, 8, 16];
        const best = (s: number) => [...sizes, 32, 64].sort((a, b) => cost(s, a * K) - cost(s, b * K))[0];
        counts('页面大小的选择', sizes.map(p => cost(K * K, p * K)), [best(4 * K * K)]);
        must(best(K * K) === 4, '页面大小的选择：最合适的不是 4 KB');
        rows('页面大小的选择', 0, sizes.map(p => [`${p} KB`, K / p, `${(K / p) * 8 / K} KB`, `${p / 2} KB`, `${cost(K * K, p * K)} KB`]));
    }

    // 两种循环次序。
    {
        const pages = function* (byRow: boolean) {
            for (let x = 0; x < (byRow ? 64 : 1024); x++)
                for (let y = 0; y < (byRow ? 1024 : 64); y++) yield Math.floor(((byRow ? x : y) * 1024 * 4 + (byRow ? y : x) * 4) / 4096);
        };
        const all = 65536;
        const time = (miss: number) => 10 + 100 + (100 * miss) / all;
        const [one, two] = [misses(pages(true), 16), misses(pages(false), 16)];
        counts('快表与循环次序', [one, two], [time(one), time(two)], [64], [((210 - 120) / 100) * 100]);
        must(misses(pages(false), 63) === all && misses(pages(false), 64) === 64, '快表与循环次序：63 项和 64 项的结果不对');
    }

    // 三种页表。
    {
        const page = 4 * K;
        const single = 2 ** (32 - 12) * 4;
        const per = page / 4;
        const leaves = 12 / 4 + 4 / 4;
        const two = (leaves + 1) * page;
        const inverted = ((512 * K * K) / page) * 8;
        counts('三种页表的开销', [single / K / K, two / K, inverted / K / K], [((2 ** 20 / per + 1) * page) / K]);
        must((single * 200) / K / K === 800 && (two * 200) / K === 4000, '三种页表的开销：200 个进程的合计不对');
    }

    // 快表加两级页表。
    {
        const outer = [300, 512];
        const inner: Record<number, number[]> = { 300: [7, 12, 33], 512: [90, 45, 61] };
        rows('快表加两级页表', 0, outer.map(b => [`${b} 号块`, ...inner[b]]));
        const tlb = new Map([[1, 12], [1024, 90]]);
        const go = (a: number) => {
            const [p, d] = [Math.floor(a / 4096), a % 4096];
            const hit = tlb.has(p);
            const block = tlb.get(p) ?? inner[outer[p >> 10]][p & 1023];
            tlb.set(p, block);
            return { a, p, hit, block, to: block * 4096 + d, ns: 10 + 100 + (hit ? 0 : 200) };
        };
        const all = [5000, 4202596, 4204000].map(go);
        const a = 4202596;
        counts('快表加两级页表', [a >>> 22, (a >>> 12) & 1023, a & 4095], all.map(x => x.to), all.map(x => x.ns));
        rows('快表加两级页表', 1, all.map(x => [x.a, x.p, x.hit ? '命中' : '未命中', x.block, x.to, `${x.ns} ns`]));
    }

    // 越界检查少了等号。
    {
        const table = [[600, 4096], [1000, 8192], [300, 10000]];
        const good = (s: number, d: number) => s < table.length && d < table[s][0];
        const passed = (s: number, d: number) => !(s > table.length) && !(table[s] && d > table[s][0]);
        const p = of('越界检查改错').ask.flatMap(a => ('pick' in a ? [a.pick] : []))[0];
        const leak = p.options.filter(o => {
            const [s, d] = o.match(/\d+/g)!.map(Number);
            return passed(s, d) && !good(s, d);
        });
        must(same(leak, [p.answer].flat().map(i => p.options[i])), `越界检查改错：漏放的是 ${leak.join('、')}`);
        rows('越界检查改错', 0, table.map(([n, at], s) => [s, n, at]));
        must(table[2][1] + 299 === 10299, '越界检查改错：10299 算错了');
    }

    // 段页式。
    {
        const page = 4 * K;
        const segs = [
            { size: 22, blocks: [3, 8, 15, 16, 21, 30] },
            { size: 9, blocks: [5, 9, 12] },
            { size: 13, blocks: [40, 41, 17, 6] },
        ];
        const need = segs.map(s => Math.ceil(s.size / 4));
        must(segs.every((s, i) => s.blocks.length === need[i]), '段页式的地址变换：页表长度和段长对不上');
        const waste = segs.map((s, i) => need[i] * 4 - s.size);
        const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
        const [p, d] = [Math.floor(9000 / page), 9000 % page];
        counts('段页式的地址变换', [sum(need), sum(waste)], [p, d, segs[1].blocks[p] * page + d], [300, 0.9 * 110 + 0.1 * 310]);
        rows('段页式的地址变换', 0, segs.map((s, i) => [i, need[i], s.blocks.join('、')]));
        rows('段页式的地址变换', 1, [...segs.map((s, i) => [`段 ${i}`, `${s.size} KB`, need[i], `${waste[i]} KB`]), ['合计', `${sum(segs.map(s => s.size))} KB`, sum(need), `${sum(waste)} KB`]]);
        must(Math.floor(17000 / page) >= need[2] && 6 * page + (17000 % page) === 25192, '段页式的地址变换：越界的那个地址不对');
        picks('段页式的地址变换', '段内页号越界，系统产生中断');
    }

    // x86 的地址。
    {
        const a = 0x00403a10;
        const per = Math.log2(4096 / 8);
        counts('x86 的地址划分', [a >>> 22, (a >>> 12) & 1023, a & 4095], [22, a & (2 ** 22 - 1)], [per, (48 - 12) / per, 12 + per], [2 ** 36 / 2 ** 30]);
        must(a.toString(2).padStart(32, '0') === '00000000010000000011101000010000', 'x86 的地址划分：二进制写错了');
    }

    for (const e of exercises) {
        if (e.ask.some(a => 'count' in a)) must(got.has(e.topic), `${e.topic}：有要填的数，这里没有重算`);
    }
}
