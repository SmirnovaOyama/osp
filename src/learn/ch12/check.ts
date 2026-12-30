import type { Must } from '../../../scripts/learn.ts';
import type { Choice, Cloze, Count, Sort } from '../types.ts';
import { flat } from '../../../scripts/flat.ts';
import { exercises as written } from './exercises.ts';
import { rush } from './rush.ts';

const exercises = flat(written);

interface Kinds {
    count: Count;
    pick: Choice;
    sort: Sort;
    cloze: Cloze;
}

const sorted = (w: string) => [...w].sort().join('');
/** 第几个字母和前面哪个相同：secure 是 0 1 2 3 4 1。 */
const shape = (w: string) => [...w].map(c => w.indexOf(c)).join(' ');
/** 能不能靠一对一换字母，把一个词变成另一个。 */
const swaps = (a: string, b: string) => a.length === b.length && shape(a) === shape(b);
const power = (x: number, n: number, m: number) => Number(BigInt(x) ** BigInt(n) % BigInt(m));
/** 从里面依次取 n 个，所有的取法。 */
const choose = (list: string[], n: number): string[][] => (n ? list.flatMap((x, i) => choose(list.filter((_, k) => k !== i), n - 1).map(rest => [x, ...rest])) : [[]]);
const gapsOf = (q: Cloze) => [...q.code.matchAll(/\{\{(.*?)\}\}/g)].map(m => m[1]);

/** 用算法重算每道计算题，和题里写的答案比。 */
export default function check(must: Must) {
    const seen = new Set<Count>();
    const of = (topic: string) => {
        const x = exercises.find(e => e.topic === topic);
        if (!x) throw new Error(`没有“${topic}”这道题`);
        return x;
    };
    /** 一道题里第 n 个这种问法，从 0 数。 */
    const get = <K extends keyof Kinds>(topic: string, kind: K, n = 0): Kinds[K] => {
        const all = of(topic).ask.flatMap(a => (kind in a ? [(a as unknown as Kinds)[kind]] : []));
        if (!all[n]) throw new Error(`“${topic}”没有第 ${n + 1} 个 ${kind}`);
        return all[n];
    };
    /** 每个空都算出来，精确到写出来的那一位。 */
    const numbers = (topic: string, n: number, values: Record<string, number>) => {
        const q = get(topic, 'count', n);
        seen.add(q);
        must(q.fields.length === Object.keys(values).length, `${topic}：第 ${n + 1} 次算数的空没有算全`);
        for (const f of q.fields) {
            const v = values[f.name];
            const places = String(f.answer).split('.')[1]?.length ?? 0;
            must(v !== undefined && Math.abs(v - f.answer) <= 0.5 * 10 ** -places + 1e-9, `${topic}“${f.name}”写的是 ${f.answer}，算出来是 ${v}`);
        }
    };
    /** 说得通的选项正好是答案，一个不多，一个不少。 */
    const only = (topic: string, n: number, holds: (option: string, i: number) => boolean) => {
        const q = get(topic, 'pick', n);
        const found = q.options.flatMap((o, i) => (holds(o, i) ? [i] : []));
        must(found.join() === [q.answer].flat().sort((a, b) => a - b).join(), `${topic}：第 ${n + 1} 道选择，算出来该选 ${found}，写的是 ${q.answer}`);
    };
    const table = (topic: string, where: 'stem' | 'why', n = 0) => {
        const all = of(topic)[where].flatMap(b => (typeof b === 'object' && 'table' in b ? [b.table] : []));
        if (!all[n]) throw new Error(`“${topic}”没有第 ${n + 1} 张表`);
        return all[n];
    };
    /** 讲解里写到了这些算出来的东西。 */
    const tells = (topic: string, ...words: (string | number)[]) => {
        const text = JSON.stringify(of(topic));
        for (const w of words) must(text.includes(String(w)), `${topic}：没有写到算出来的 ${w}`);
    };

    /* ── 易位和置换 ── */

    for (const [thing, bin] of get('易位法与置换法', 'sort').items) {
        const [from, to] = thing.toLowerCase().split(' → ');
        const moved = sorted(from) === sorted(to) && from !== to;
        must(bin === 0 ? moved && !swaps(from, to) : swaps(from, to) && !moved, `易位法与置换法：“${thing}”分错了，或者两种都说得通`);
    }

    const ABC = 'abcdefghijklmnopqrstuvwxyz';
    const maps = ['易位法与置换法', '单字母置换'].map(t => JSON.stringify(of(t)).match(/明文 ([a-z]{26})\\n密文 ([A-Z]{26})/)!);
    must(maps.every(m => m[1] === ABC && sorted(m[2].toLowerCase()) === ABC) && maps[0][2] === maps[1][2], '字母对应表不是 26 个各不相同的字母');
    const swap = (w: string) => w.replace(/[a-z]/g, c => maps[0][2][ABC.indexOf(c)]);
    const back = [...ABC.toUpperCase()].map(c => ABC[maps[0][2].indexOf(c)].toUpperCase()).join('');
    const shift = (w: string, k: number) => w.replace(/[a-z]/g, c => ABC[(ABC.indexOf(c) + k) % 26]);
    tells('易位法与置换法', swap('attack'), shift('attack', 3), back);

    only('单字母置换', 0, o => o === swap('meet me'));
    const told = get('单字母置换', 'pick', 0).options;
    must(told.includes(back.replace(/./g, c => c) && [...'meet me'].map(c => (c === ' ' ? c : back[ABC.indexOf(c)])).join('')), '单字母置换：没有查反表的那个干扰项');
    must(told.includes(shift('meet me', 3).toUpperCase()), '单字母置换：没有右移 3 位的那个干扰项');
    only('单字母置换', 1, o => swaps(o, 'LTEXKT'.toLowerCase()));
    only('单字母置换', 1, o => swap(o) === 'LTEXKT');
    for (const [word, , coded] of table('单字母置换', 'why').rows) must(swap(String(word)) === coded, `单字母置换：${word} 加密后不是 ${coded}`);
    let ways = 1n;
    for (let i = 2n; i <= 26n; i++) ways *= i;
    must(Math.round(Number(ways) / 1e26) === 4, `26 的阶乘是 ${ways}`);
    numbers('单字母置换', 0, { 平均要试: 4e26 / 2 / 1e9 / 3.15e7 / 1e8 });

    {
        const { head, rows } = table('按列易位手算', 'stem');
        const key = head.join('');
        const rank = (k: number) => [...key].filter((c, i) => c < key[k] || (c === key[k] && i < k)).length + 1;
        const columns = (text: string) => {
            const w = text.replace(/ /g, '');
            return [...key].map((_, k) => k).sort((a, b) => rank(a) - rank(b)).map(k => [...w].filter((_, i) => i % key.length === k).join('').toUpperCase());
        };
        const plain = rows.flat().join('');
        must(plain === 'the cat sat on the server'.replace(/ /g, ''), '按列易位手算：表里的字母和明文不一样');
        numbers('按列易位手算', 0, Object.fromEntries([...key].map((c, k) => [`${c} 列`, rank(k)])));
        must(gapsOf(get('按列易位手算', 'cloze')).join() === columns(plain).join(), `按列易位手算：密文应当是 ${columns(plain)}`);
        tells('按列易位手算', columns(plain).join(''));
        only('按列易位手算', 0, o => columns(o).join('') === 'EMDOHWENFI');
        const sheet = table('按列易位手算', 'why', 1).rows.flat().join('');
        must(columns(sheet).join('') === 'EMDOHWENFI', '按列易位手算：解密的那张表不对');
    }

    /* ── 密钥和签名 ── */

    {
        const pairs = Array.from({ length: 20 }, (_, a) => Array.from({ length: 20 }, (_, b) => a < b)).flat().filter(Boolean).length;
        numbers('对称与非对称加密', 0, { 用对称加密: pairs, 用非对称加密: 20 * 2 });

        // D 用私用密钥，E 用公开密钥；别人的私用密钥没有；B 先剥外层，再剥里层。
        const other = (k: string) => (k[1] === 'e' ? `Kd${k[2]}` : `Ke${k[2]}`);
        const right = gapsOf(get('保密数字签名', 'cloze'));
        const works = choose(['Kea', 'Kda', 'Keb', 'Kdb'], 4).filter(([sign, seal, open, read]) => sign === 'Kda' && seal[1] === 'e' && open === 'Kdb' && read[1] === 'e' && open === other(seal) && read === other(sign));
        must(works.length === 1 && works[0].join() === right.join(), `保密数字签名：说得通的填法有 ${works.length} 种`);
    }
    {
        const E = (x: number) => power(x, 3, 33);
        const D = (x: number) => power(x, 7, 33);
        const all = Array.from({ length: 33 }, (_, x) => x);
        must(all.every(x => E(D(x)) === x && D(E(x)) === x), '公钥签名小算例：两把密钥解不开对方');
        numbers('公钥签名小算例', 0, { 'A 算出签名 S': D(5), 'B 算出 E(S)': E(D(5)) });
        numbers('公钥签名小算例', 1, { 'B 算出 E(S)': E(D(5)), '配得上 8 的签名': D(8) });
        must(all.filter(s => E(s) === 8).join() === String(D(8)), '公钥签名小算例：配得上 8 的签名不止一个');
        numbers('公钥签名小算例', 2, { 发出去的数: power(D(5), 3, 55) });
        must(Array.from({ length: 55 }, (_, x) => x).every(x => power(power(x, 3, 55), 27, 55) === x), '公钥签名小算例：B 的公开密钥没有配对的私用密钥');
        must(D(5) < 55, '公钥签名小算例：签名比 B 的模还大，加密后还原不了');
        tells('公钥签名小算例', 5 ** 7, 14 ** 3, 8 ** 7, `${Math.floor(14 ** 3 / 55)} × 55 + ${14 ** 3 % 55}`);
        for (const [, way, end] of table('公钥签名小算例', 'why').rows) {
            const steps = [...String(way).matchAll(/(\d+)\^\{(\d+)\}(?: = (\d+))? → (?:(\d+) × (\d+) = (\d+) → )?(\d+)/g)];
            must(steps.length > 1, `公钥签名小算例：看不懂的过程 ${way}`);
            for (const [step, x, n, whole, a, b, ab, r] of steps) {
                must(power(+x, +n, 33) === +r, `公钥签名小算例：${step} 不对`);
                must(!whole || (+x) ** +n === +whole, `公钥签名小算例：${step} 不对`);
                must(!ab || (+a * +b === +ab && +ab % 33 === +r), `公钥签名小算例：${step} 不对`);
            }
            must(+steps.at(-1)![7] === end, `公钥签名小算例：${way} 的结果不是 ${end}`);
        }
    }

    /* ── 口令 ── */

    const TRY = 0.0001;
    const YEAR = 365 * 24 * 3600;
    const half = (kinds: number, long: number) => (kinds ** long / 2) * TRY;
    numbers('口令机制的要求', 0, { 搜索空间: 10 ** 4, 平均要猜: 10 ** 4 / 2, 平均用时: half(10, 4), '换成 6 位数字，平均用时': half(10, 6) });
    numbers('猜口令要多久', 0, { '只用 10 个数字，平均用时': half(10, 7), '用 95 种可打印字符，平均用时': half(95, 7) / YEAR });
    tells('猜口令要多久', `${(95 ** 7 / 1e13).toFixed(2)} × 10^{13}`, YEAR);
    {
        let cuts = 0;
        for (let at = 1, wrong = 0; at < 5000; at++) if (++wrong === 3) (cuts++, (wrong = 0));
        numbers('猜口令要多久', 1, { 猜中之前断开了: cuts, 一共要等: (cuts * 30) / 3600 });
        tells('猜口令要多久', cuts * 30);
        const kinds: Record<string, number> = { 只用数字: 10, 小写字母和数字: 36, 大写和小写字母: 52, '95 种可打印字符': 95 };
        const sizes = get('猜口令要多久', 'pick').options.map(o => {
            const [long, of] = o.split(' 位，');
            return kinds[of] ** Number(long);
        });
        only('猜口令要多久', 0, (_, i) => sizes[i] === Math.max(...sizes));
    }
    {
        // 五个空的每一种填法都跑一遍：猜中就进，最多试 3 次，偷来的密文当口令输不进去。
        const q = get('加密口令的验证', 'cloze');
        const right = gapsOf(q);
        const f = (x: string) => `<${x}>`;
        const cases: [typed: string[], says: string][] = [
            [['right'], 'ok'],
            [['a', 'b', 'right'], 'ok'],
            [['a', 'b', 'c', 'right'], 'no'],
            [['<right>', '<right>', '<right>'], 'no'],
        ];
        const works = choose([...right, ...(q.also ?? [])], 5).filter(([until, y, kept, yes, no]) => {
            if (!/\bx\b/.test(y)) return false;
            const run = new Function(
                'file', 'name', 'MAX', 'f', 'typed',
                `const OK = 'ok', REJECT = 'no'; let tries = 0, turns = 0, x, y;
                while (${until}) { if (turns === typed.length) return 'waits'; x = typed[turns++]; y = ${y}; if (y == ${kept}) return ${yes}; tries++; }
                return ${no};`,
            );
            return cases.every(([typed, says]) => run({ ann: f('right') }, 'ann', 3, f, typed) === says);
        });
        must(works.length === 1 && works[0].join() === right.join(), `加密口令的验证：说得通的填法有 ${works.length} 种`);
    }
    {
        const K = 3207;
        const reply = (r: number) => Number(String((K + r) ** 2).padStart(8, '0').slice(2, 6));
        must(JSON.stringify(of('挑战—响应手算').stem).includes(`用户密码 ${K}`) && (K + 6000) ** 2 < 1e8, '挑战—响应手算：随机数取到 6000 时平方超过 8 位');
        numbers('挑战—响应手算', 0, { 两数之和: K + 1850, 和的平方: (K + 1850) ** 2, 发回的口令: reply(1850) });
        numbers('挑战—响应手算', 1, { 发回的口令: reply(4096) });
        must(reply(1850) !== reply(4096), '挑战—响应手算：旧口令碰巧还能用');
        numbers('挑战—响应手算', 2, { 窃听的人会答: 15 ** 2 });
        for (const [, r, sum, square, mid] of table('挑战—响应手算', 'why').rows) {
            must(sum === K + Number(r) && String(square).replace(/ /g, '') === String(Number(sum) ** 2) && mid === reply(Number(r)) && String(square).split(' ')[1] === String(mid), `挑战—响应手算：随机数 ${r} 那一行不对`);
        }
        const card = rush.items.find(i => i[0].startsWith('服务器发来'))![0].match(/\d+/g)!.map(Number);
        must(card[0] ** 2 === card[1], '快速分类：挑战—响应那张卡片算错了');
    }

    /* ── 陷阱门 ── */

    // 四行判断都跑一遍：陷阱门只放过 zzzzz，别人照旧要口令。
    only('陷阱门与木马', 0, o => {
        const lets = new Function('v', 'name', 'strcmp', `${o.replace(/`/g, '').replace('break;', 'return true;')} return false;`);
        const strcmp = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1);
        return lets(true, 'ann', strcmp) && !lets(false, 'ann', strcmp) && lets(false, 'zzzzz', strcmp);
    });

    /* ── 溢出 ── */

    {
        const sizes = table('溢出的边界', 'stem').rows.slice(0, 3).map(r => parseInt(String(r[1])));
        const [B, others, back] = sizes;
        numbers('溢出的边界', 0, { 改写了几个字节: 1, 写到末尾之后多远: 12000 - 1024 });
        numbers('溢出的边界', 1, { '返回地址开始被盖，第': B + others + 1, '返回地址全被换掉，第': B + others + back });
        const q = get('溢出的边界', 'cloze');
        const right = gapsOf(q);
        const pieces = [...right, ...(q.also ?? [])];
        const works = choose(pieces, 2).filter(([op, most]) => {
            if (!/^[<>]/.test(op) || !/^\d+$/.test(most)) return false;
            const stop = (i: number) => (op === '>=' ? i >= +most : i > +most);
            // 每种长度都试：写到的最大下标不越界，放得下的都收。
            for (let long = 0; long <= 1100; long++) {
                let i = 0;
                let far = -1;
                let refused = false;
                while (i < long && !refused) {
                    if (stop(i)) refused = true;
                    else far = i++;
                }
                if (!refused) far = i;
                if (far >= B || refused !== long >= B) return false;
            }
            return true;
        });
        must(works.length === 1 && works[0].join() === right.join(), `溢出的边界：安全的填法有 ${works.length} 种`);
        const marks = table('溢出的边界', 'why').rows.map(r => String(r[0]));
        must(marks.join('、') === `1～${B}、${B + 1}～${B + others}、${B + others + 1}～${B + others + back}、${B + others + back + 1} 以后`, `溢出的边界：讲解里的分段不对 ${marks}`);
    }

    /* ── 病毒和沙盒 ── */

    {
        const file = [...Array(512).fill('头'), ...Array(20000).fill('程序'), ...Array(1500).fill('病毒')];
        numbers('文件型病毒', 0, { 感染后文件长: file.length, 起始地址改成: file.indexOf('病毒') });
    }
    {
        const w = Math.log2(4 * 2 ** 20);
        numbers('沙盒的地址检查', 0, { 'w 占': w, 'b 占': 32 - w, 沙盒: 2 ** 32 / (4 * 2 ** 20) });
        numbers('沙盒的地址检查', 1, { 每个沙盒: 2 ** 32 / 512 / 2 ** 20 });
        const high = (address: string) => Math.floor(Number(address.replace(/`/g, '')) / 2 ** w);
        only('沙盒的地址检查', 0, o => high(o) !== 75);
        for (const [address, b, says] of table('沙盒的地址检查', 'why').rows) must(high(String(address)) === b && String(says).startsWith(b === 75 ? '有效' : '终止'), `沙盒的地址检查：${address} 那一行不对`);
        const hex = (n: number) => `0x${n.toString(16).toUpperCase().padStart(8, '0')}`;
        tells('沙盒的地址检查', hex(75 * 2 ** w), hex(76 * 2 ** w - 1), (75).toString(2).padStart(32 - w, '0'));
    }
    {
        const topic = '两种查毒办法';
        const [sample, ...files] = table(topic, 'stem', 0).rows.map(r => ({ name: String(r[0]), bytes: String(r[1]).split(' '), virus: String(r[2]).includes('病毒') }));
        const off = files.map(f => f.bytes.flatMap((b, i) => (b === sample.bytes[i] ? [] : [i])));
        numbers(topic, 0, Object.fromEntries(files.map((f, i) => [f.name, off[i].length])));
        only(topic, 0, o => off[files.findIndex(f => f.name === o)].length <= 3);
        const core = sample.bytes.flatMap((_, i) => (files.some((f, k) => f.virus && off[k].includes(i)) ? [] : [i]));
        const clean = files.findIndex(f => !f.virus);
        numbers(topic, 1, { 核心代码有: core.length, 丁对得上其中: core.filter(i => !off[clean].includes(i)).length });
        tells(topic, `第 ${core.slice(0, -1).map(i => i + 1).join('、第 ')}、第 ${core.at(-1)! + 1} 个字节`, core.map(i => sample.bytes[i]).join('、'));
        table(topic, 'why', 0).rows.forEach(([name, which, n, blur, exact], k) => {
            must(name === files[k].name && n === off[k].length && (String(which).match(/\d+/g) ?? []).join() === off[k].map(i => i + 1).join(), `${topic}：${name} 不同的字节写错了`);
            must((blur === '报警' || blur === '误报') === off[k].length <= 3 && (blur === '误报' || blur === '没报') === !files[k].virus, `${topic}：${name} 模糊查询的结果写错了`);
            must((exact === '全对上') === core.every(i => !off[k].includes(i)), `${topic}：${name} 核心代码的结果写错了`);
        });

        const sums = table(topic, 'stem', 1).rows.map(r => ({ name: String(r[0]), whole: String(r[1]).split(' ').reduce((s, b) => s + Number(b), 0), kept: Number(r[2]) }));
        numbers(topic, 2, Object.fromEntries(sums.map(s => [s.name, s.whole % 256])));
        must(sums.filter(s => s.whole % 256 !== s.kept).map(s => s.name).join() === 'd.exe', `${topic}：检查和对不上的不是 d.exe 一个`);
        table(topic, 'why', 1).rows.forEach((r, k) => {
            const s = sums[k];
            must(r.join() === [s.name, s.whole, s.whole % 256, s.kept, s.whole % 256 === s.kept ? '没变' : '被动过'].join(), `${topic}：${s.name} 检查和那一行写错了`);
        });
    }

    /* ── 访问矩阵和信息流 ── */

    {
        const topic = '矩阵与信息流';
        const levels = table(topic, 'stem', 0).rows.map(r => r.map(String));
        const level = (x: string) => levels.length - levels.findIndex(r => r.includes(x));
        const { head, rows } = table(topic, 'stem', 1);
        const files = head.slice(1);
        const people = rows.map(r => String(r[0]));
        must(levels.every(r => people.includes(r[1]) && files.includes(r[2])), `${topic}：密级表和矩阵里的名字对不上`);
        const has = (who: string, how: 'R' | 'W', file: string) => String(rows[people.indexOf(who)][files.indexOf(file) + 1]).split(' ').includes(how);
        const breaks = (who: string, how: 'R' | 'W', file: string) => (how === 'R' ? level(who) < level(file) : level(who) > level(file));
        /** 一份文件的内容能到哪些别的文件里。 */
        const reach = (from: string, safe: boolean) => {
            const can = (who: string, how: 'R' | 'W', file: string) => has(who, how, file) && !(safe && breaks(who, how, file));
            const got = new Set([from]);
            for (const f of got) for (const p of people) if (can(p, 'R', f)) for (const g of files) if (can(p, 'W', g)) got.add(g);
            return files.filter(f => f !== from && got.has(f));
        };
        const parse = (says: string) => {
            const who = people.find(p => says.startsWith(p)) ?? '';
            const file = files.find(f => says.endsWith(f)) ?? '';
            return { who, file, how: says.slice(who.length, says.length - file.length).startsWith('读') ? ('R' as const) : ('W' as const) };
        };
        only(topic, 0, o => {
            const steps = o.replace('自己去', '').split('，');
            let who = '';
            return steps.every(s => {
                const step = parse(people.some(p => s.startsWith(p)) ? s : who + s);
                who = step.who;
                return has(step.who, step.how, step.file);
            });
        });
        for (const [thing, bin] of get(topic, 'sort').items) {
            const { who, how, file } = parse(thing);
            must(!!who && !!file && bin === (breaks(who, how, file) ? (how === 'R' ? 1 : 2) : 0), `${topic}：“${thing}”分错了`);
        }
        const bad = people.flatMap(p => files.flatMap(f => (['R', 'W'] as const).filter(h => has(p, h, f) && breaks(p, h, f)).map(h => p + h + f)));
        must(bad.join() === '会计W公告栏,访客R排班表', `${topic}：违反规则的权限是 ${bad}`);
        must(reach('工资表', false).includes('公告栏'), `${topic}：工资表本来就到不了公告栏`);
        numbers(topic, 0, { 去掉的权限: bad.length, 配方还能流到别的文件: reach('配方', true).length, 公告栏能流到别的文件: reach('公告栏', true).length });
        for (const [from, to] of table(topic, 'why').rows) {
            const file = String(from).split('（')[0];
            const told = files.filter(f => String(to).includes(f));
            must(sorted(told.join('')) === sorted(reach(file, true).join('')), `${topic}：${file} 能流到的是 ${reach(file, true)}`);
        }
        must(files.every(f => reach(f, true).every(g => level(g) >= level(f))), `${topic}：去掉两项以后，信息还能往下流`);
    }

    const left = exercises.flatMap(x => x.ask.flatMap(a => ('count' in a && !seen.has(a.count) ? [x.topic] : [])));
    must(!left.length, `还没有重算：${left}`);
}
