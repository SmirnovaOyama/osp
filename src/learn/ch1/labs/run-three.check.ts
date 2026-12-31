import type { Must } from '../../../../scripts/learn.ts';
import keys from './run-three.key.ts';
import { alone, drawn, judge, lands, LEVELS, pack, pieces, put, target, unpack, type Laid, type Level } from './run-three.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    /** '20-50-40 / 50-40-30' as pieces laid. */
    const lay = (l: Level, text: string): Laid => {
        const all = pieces(l).map((p, i) => ({ ...p, i }));
        return text.split(/[-/]/).map((ms, place) => {
            const at = all.findIndex(p => p.ms === Number(ms) && p.io === (place % 3 === 1));
            return all.splice(at, 1)[0].i;
        });
    };
    const says = (level: number, text: string) => {
        const r = judge(LEVELS[level], lay(LEVELS[level], text))!;
        return [r.end, r.says];
    };

    /* the answers shown to whoever asks, and what they say would come of another arrangement */
    is('答案', keys.map((k, i) => judge(LEVELS[i], unpack(k.lay[String(i)], LEVELS[i]))?.won), [true, true, true]);
    is('解析：各段由短到长依次摆放', says(0, '20-40-30 / 40-50-50'), [160, 'CPU 从 90 ms 空闲到 110 ms。程序 B 正在等待 I/O，程序 A 已经结束。']);
    is('解析：40 ms 的计算对应 50 ms 的 I/O', says(0, '20-50-50 / 40-40-30'), [150, 'CPU 从 60 ms 空闲到 70 ms。程序 A、B 正在等待 I/O。']);
    is('解析：计算段保持上一关的位置，程序 A 使用磁盘 100 ms', says(2, '30-100-50 / 40-30-40 / 50-50-30'), [250, 'CPU 从 120 ms 空闲到 130 ms。程序 A 正在使用磁盘，程序 B、C 排队等待。']);
    is('解析：程序 B 的 I/O 取 50 ms', says(2, '30-100-40 / 50-50-40 / 50-30-30'), [250, 'CPU 从 170 ms 空闲到 180 ms。程序 B 正在使用磁盘，程序 C 排队等待，程序 A 已经结束。']);

    is('目标与单道的用时', LEVELS.map(l => [target(l), alone(l)]), [[140, 230], [240, 520], [240, 420]]);
    is('计算过短', says(0, '50-40-20 / 30-50-40'), [170, 'CPU 从 110 ms 空闲到 130 ms。程序 B 正在等待 I/O，程序 A 已经结束。']);
    is('三道程序同时等待', says(1, '50-100-50 / 40-90-40 / 30-90-30'), [270, 'CPU 从 120 ms 空闲到 150 ms。程序 A、B、C 正在等待 I/O。']);
    is('磁盘前的队列', says(2, '50-100-50 / 40-50-40 / 30-30-30'), [270, 'CPU 从 120 ms 空闲到 150 ms。程序 A 正在使用磁盘，程序 B、C 排队等待。']);
    is('末尾的空隙', says(2, '30-30-50 / 40-100-40 / 50-50-30'), [250, 'CPU 从 210 ms 空闲到 220 ms。程序 C 正在使用磁盘，程序 A、B 已经结束。']);
    const kept = [[30, 50, 100], [30, 100, 50], [50, 30, 100], [50, 100, 30], [100, 30, 50], [100, 50, 30]].map(([a, b, c]) => judge(LEVELS[2], lay(LEVELS[2], `30-${a}-50 / 40-${b}-40 / 50-${c}-30`))!.won);
    is('第二关的计算段进入第三关', kept.includes(true), false);

    /* every way there is of putting them together, against another way of working out the time */
    const ways = (a: readonly number[]): number[][] => {
        const out: number[][] = [];
        const left = new Map<number, number>();
        a.forEach(x => left.set(x, (left.get(x) ?? 0) + 1));
        const row: number[] = [];
        const go = () => {
            if (row.length === a.length) return void out.push([...row]);
            for (const [x, n] of left) {
                if (!n) continue;
                left.set(x, n - 1);
                row.push(x);
                go();
                row.pop();
                left.set(x, n);
            }
        };
        go();
        return out;
    };
    /** Time by time, STEP after STEP, with nothing worked out beforehand. */
    const slowly = (l: Level, c: readonly number[], io: readonly number[]) => {
        const p = io.map((ms, i) => ({ at: 0, left: c[2 * i], io: ms, last: c[2 * i + 1] }));
        const line: number[] = [];
        let on: number | undefined;
        for (let t = 0; ; t += 10) {
            if (p.every(x => x.at === 3)) return t;
            if (on === undefined) on = p.findIndex(x => x.at === 0 || (x.at === 2 && x.left > 0));
            if (on < 0) on = undefined;
            const busy = l.shared ? line.slice(0, 1) : [...line];
            if (on !== undefined && (p[on].left -= 10) === 0) {
                const x = p[on];
                if (x.at === 0) line.push(on);
                x.at++;
                if (x.at === 1) x.left = x.io;
                on = undefined;
            }
            for (const i of busy) {
                if ((p[i].left -= 10) > 0) continue;
                line.splice(line.indexOf(i), 1);
                p[i].at = 2;
                p[i].left = p[i].last;
            }
        }
    };
    const solved = LEVELS.map(l => {
        const found: string[] = [];
        let n = 0;
        let longest = 0;
        let words = 0;
        for (const c of ways(l.compute))
            for (const io of ways(l.io)) {
                const text = io.map((ms, i) => `${c[2 * i]}-${ms}-${c[2 * i + 1]}`).join(' / ');
                const laid = lay(l, text);
                const r = judge(l, laid)!;
                n++;
                longest = Math.max(longest, r.end);
                words = Math.max(words, r.says.length);
                if (r.won) found.push(text);
                if (r.end !== slowly(l, c, io)) is(`${text} 的用时`, r.end, slowly(l, c, io));
                if (r.won !== (r.end === target(l))) is(`${text} 的空闲`, r.gaps, []);
                for (let now = 0; now <= r.end; now += 10) {
                    const d = drawn(l, laid, r, now);
                    if (d.some((s, i) => s.to > r.end || (i % 3 && s.from < d[i - 1].to) || s.from > r.spans[i].from)) is(`${text} 在 ${now} ms 的位置`, d, 0);
                }
                if (JSON.stringify(drawn(l, laid, r, r.end)) !== JSON.stringify(r.spans)) is(`${text} 的结尾`, drawn(l, laid, r, r.end), r.spans);
            }
        is('时间轴与说明', [longest <= l.axis, words <= 57, [l.learnt, ...l.hints].every(x => x.length <= 57)], [true, true, true]);
        return [n, found];
    });
    is('每一关的全部解法', solved, [
        [48, ['20-50-40 / 50-40-30', '20-40-50 / 40-50-30', '30-50-40 / 50-40-20', '30-40-50 / 40-50-20']],
        [270, ['30-90-50 / 40-100-40 / 50-90-30']],
        [540, ['30-100-40 / 50-30-40 / 50-50-30', '30-50-50 / 40-30-50 / 40-100-30']],
    ]);

    /* pieces taken up and put down */
    const l = LEVELS[0];
    const none = unpack('', l);
    is('空的轨道', [none.length, judge(l, none)], [6, undefined]);
    is('读回', pack(unpack('0,5,1,2,4,3', l)), '0,5,1,2,4,3');
    is('错误的存档', pack(unpack('4,0,1,1,9,x', l)), ',,1,,,');
    is('交换', pack(put(unpack('0,5,1,2,4,3', l), 0, 3)), '2,5,1,0,4,3');
    is('放入有木条的位置', pack(put(unpack('0,5,1,2,4,', l), 3, 0)), '3,5,1,2,4,');
    is('落点', [lands(l, none, 4, 3), lands(l, none, 0, 1), lands(l, unpack('1', l), 0, 1), lands(l, unpack('1,,2', l), 0, 1)], [4, 0, 2, undefined]);
}
